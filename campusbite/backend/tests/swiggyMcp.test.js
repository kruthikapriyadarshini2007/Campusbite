import "dotenv/config";
import test, { after, before, beforeEach, describe } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import app from "../src/app.js";
import connectDB, { disconnectDB } from "../src/config/db.js";
import Student from "../src/models/Student.js";
import Restaurant from "../src/models/Restaurant.js";
import Food from "../src/models/Food.js";
import {
  clearSwiggyMcpState,
  setSwiggyTestHooks
} from "../src/services/swiggyService.js";

let server;
let baseUrl;
let dbConnected = false;

const createdStudentIds = [];
const createdRestaurantIds = [];
const createdFoodIds = [];

function assertLocalTestDatabaseUri() {
  const uri = process.env.TEST_MONGODB_URI || process.env.MONGODB_URI || "";
  assert.ok(
    uri.includes("127.0.0.1") || uri.includes("localhost"),
    "Refusing to run Swiggy MCP tests against non-local MongoDB URI."
  );
  assert.ok(
    uri.includes("campusbite_test"),
    "Refusing to run Swiggy MCP tests outside dedicated campusbite_test database."
  );
}

async function apiRequest(path, { method = "GET", token, body, headers: extraHeaders = {} } = {}) {
  const headers = { ...extraHeaders };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: "manual"
  });

  const data = await response.json().catch(() => ({}));
  return {
    status: response.status,
    headers: response.headers,
    data
  };
}

async function createTestStudent(suffix) {
  const unique = `${Date.now()}-${suffix}-${Math.random().toString(36).slice(2, 7)}`;
  const email = `swiggy.mcp.${unique}@campusbite.test`;
  const password = "TestPassword123!";

  const signupRes = await apiRequest("/api/auth/signup", {
    method: "POST",
    body: {
      name: `Swiggy Tester ${suffix}`,
      email,
      password,
      campus: "SR University"
    }
  });
  assert.equal(signupRes.status, 201);
  assert.ok(signupRes.data?.student?._id);
  createdStudentIds.push(signupRes.data.student._id);

  return {
    id: signupRes.data.student._id,
    email,
    token: signupRes.data.token
  };
}

function createMockFetch({
  tokenExchangeResult = () => ({
    ok: true,
    status: 200,
    payload: {
      access_token: "mock-swiggy-access-token",
      refresh_token: "mock-swiggy-refresh-token",
      token_type: "Bearer",
      scope: "mcp:tools",
      expires_in: 3600
    }
  })
} = {}) {
  const recordedCalls = [];

  const fetchImpl = async (url, options = {}) => {
    const targetUrl = String(url);
    const method = (options.method || "GET").toUpperCase();
    recordedCalls.push({ url: targetUrl, method, body: options.body || null });

    if (targetUrl.endsWith("/.well-known/oauth-authorization-server")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          issuer: "https://mcp.swiggy.com",
          authorization_endpoint: "https://mcp.swiggy.com/oauth/authorize",
          token_endpoint: "https://mcp.swiggy.com/oauth/token",
          registration_endpoint: "https://mcp.swiggy.com/oauth/register",
          code_challenge_methods_supported: ["S256"]
        })
      };
    }

    if (targetUrl === "https://mcp.swiggy.com/oauth/register") {
      return {
        ok: true,
        status: 201,
        json: async () => ({
          client_id: "mock-dcr-client-id"
        })
      };
    }

    if (targetUrl === "https://mcp.swiggy.com/oauth/token") {
      const outcome = tokenExchangeResult(options.body);
      return {
        ok: outcome.ok,
        status: outcome.status,
        json: async () => outcome.payload
      };
    }

    throw new Error(`Unexpected external fetch in Swiggy MCP test: ${method} ${targetUrl}`);
  };

  return { fetchImpl, recordedCalls };
}

function createMockMcpTransportFactory(toolHandler, recordedCalls = []) {
  return (mcpUrl, accessToken) => {
    const transport = {
      onmessage: null,
      onerror: null,
      onclose: null,
      async start() {},
      async close() {},
      async send(message) {
        if (message.method === "initialize") {
          queueMicrotask(() => {
            transport.onmessage?.({
              jsonrpc: "2.0",
              id: message.id,
              result: {
                protocolVersion: message.params?.protocolVersion || "2025-03-26",
                capabilities: { tools: {} },
                serverInfo: { name: "mock-swiggy-food-mcp", version: "1.0.0" }
              }
            });
          });
          return;
        }

        if (message.method === "notifications/initialized") {
          return;
        }

        if (message.method === "tools/call") {
          recordedCalls.push({
            mcpUrl,
            accessToken,
            toolName: message.params?.name,
            args: message.params?.arguments || {}
          });

          try {
            const result = await toolHandler({
              mcpUrl,
              accessToken,
              toolName: message.params?.name,
              args: message.params?.arguments || {}
            });
            queueMicrotask(() => {
              transport.onmessage?.({
                jsonrpc: "2.0",
                id: message.id,
                result
              });
            });
          } catch (error) {
            if (error?.code === 401) {
              throw error;
            }
            queueMicrotask(() => {
              transport.onmessage?.({
                jsonrpc: "2.0",
                id: message.id,
                error: {
                  code: error?.code || -32000,
                  message: error?.message || "Mock MCP transport failure"
                }
              });
            });
          }
        }
      }
    };
    return transport;
  };
}

describe("Swiggy Food MCP OAuth 2.1 + PKCE & Restaurant Search API", () => {
  before(async () => {
    assertLocalTestDatabaseUri();
    await connectDB();
    dbConnected = true;

    server = http.createServer(app);
    await new Promise((resolve) => {
      server.listen(0, "127.0.0.1", resolve);
    });
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  beforeEach(() => {
    clearSwiggyMcpState();
    setSwiggyTestHooks({});
  });

  after(async () => {
    clearSwiggyMcpState();
    setSwiggyTestHooks({});

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }

    if (dbConnected) {
      try {
        if (createdFoodIds.length > 0) {
          await Food.deleteMany({ _id: { $in: createdFoodIds } });
        }
        if (createdRestaurantIds.length > 0) {
          await Restaurant.deleteMany({ _id: { $in: createdRestaurantIds } });
        }
        if (createdStudentIds.length > 0) {
          await Student.deleteMany({ _id: { $in: createdStudentIds } });
        }
      } finally {
        await disconnectDB();
      }
    }
  });

  test("protects student-specific Swiggy routes with requireAuth (401 without SWIGGY_AUTH_REQUIRED when unauthenticated)", async () => {
    const startRes = await apiRequest("/api/integrations/swiggy/auth/start");
    assert.equal(startRes.status, 401);
    assert.equal(startRes.data.code, undefined);

    const addrRes = await apiRequest("/api/integrations/swiggy/addresses");
    assert.equal(addrRes.status, 401);
    assert.equal(addrRes.data.code, undefined);

    const searchRes = await apiRequest("/api/integrations/swiggy/restaurants/search?query=biryani");
    assert.equal(searchRes.status, 401);
    assert.equal(searchRes.data.code, undefined);

    const invalidJwtRes = await apiRequest("/api/integrations/swiggy/restaurants/search?query=biryani", {
      token: "invalid.jwt.token"
    });
    assert.equal(invalidJwtRes.status, 401);
    assert.equal(invalidJwtRes.data.code, undefined);

    const disconnectRes = await apiRequest("/api/integrations/swiggy/auth/disconnect", {
      method: "POST"
    });
    assert.equal(disconnectRes.status, 401);

    const statusRes = await apiRequest("/api/integrations/swiggy/status");
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.data.integration.liveAvailable, false);
    assert.equal(statusRes.data.integration.connectedForUser, false);
  });

  test("OAuth start performs DCR + PKCE S256 without exposing secrets/verifiers and validates single-use state", async () => {
    const student = await createTestStudent("oauth-start");
    const mockFetch = createMockFetch();
    setSwiggyTestHooks({ fetchImpl: mockFetch.fetchImpl });

    const startRes = await apiRequest("/api/integrations/swiggy/auth/start", {
      token: student.token
    });
    assert.equal(startRes.status, 200);
    assert.equal(startRes.data.success, true);
    assert.equal(startRes.data.expiresInSeconds, 600);
    assert.ok(startRes.data.authorizeUrl.startsWith("https://mcp.swiggy.com/oauth/authorize?"));
    assert.equal(startRes.data.codeVerifier, undefined);
    assert.equal(startRes.data.clientSecret, undefined);
    assert.equal(startRes.data.accessToken, undefined);

    const parsedAuthUrl = new URL(startRes.data.authorizeUrl);
    const state = parsedAuthUrl.searchParams.get("state");
    const codeChallenge = parsedAuthUrl.searchParams.get("code_challenge");
    assert.ok(state && state.length >= 32);
    assert.ok(codeChallenge);
    assert.equal(parsedAuthUrl.searchParams.get("code_challenge_method"), "S256");
    assert.equal(parsedAuthUrl.searchParams.get("client_id"), "mock-dcr-client-id");

    const preCallbackStatus = await apiRequest("/api/integrations/swiggy/status", {
      token: student.token
    });
    assert.equal(preCallbackStatus.status, 200);
    assert.equal(preCallbackStatus.data.integration.liveAvailable, false);
    assert.equal(preCallbackStatus.data.integration.connectedForUser, false);

    // Valid callback exchanges authorization code + matching PKCE code_verifier
    const callbackRes = await apiRequest(
      `/api/integrations/swiggy/callback?code=auth-code-123&state=${encodeURIComponent(state)}&format=json`,
      { headers: { Accept: "application/json" } }
    );
    assert.equal(callbackRes.status, 200);
    assert.equal(callbackRes.data.success, true);
    assert.equal(callbackRes.data.connected, true);
    assert.equal(callbackRes.data.accessToken, undefined);
    assert.equal(callbackRes.data.refreshToken, undefined);

    const tokenCall = mockFetch.recordedCalls.find((call) => call.url.endsWith("/oauth/token"));
    assert.ok(tokenCall);
    const sentParams = new URLSearchParams(tokenCall.body);
    assert.equal(sentParams.get("code"), "auth-code-123");
    assert.equal(sentParams.get("grant_type"), "authorization_code");
    const sentVerifier = sentParams.get("code_verifier");
    assert.ok(sentVerifier);
    assert.equal(
      crypto.createHash("sha256").update(sentVerifier).digest("base64url"),
      codeChallenge
    );

    // Replaying the same state must fail (single-use validation)
    const replayRes = await apiRequest(
      `/api/integrations/swiggy/callback?code=auth-code-123&state=${encodeURIComponent(state)}&format=json`,
      { headers: { Accept: "application/json" } }
    );
    assert.equal(replayRes.status, 400);

    // Status now shows connected only for the authenticated student
    const studentStatus = await apiRequest("/api/integrations/swiggy/status", {
      token: student.token
    });
    assert.equal(studentStatus.status, 200);
    assert.equal(studentStatus.data.integration.liveAvailable, true);
    assert.equal(studentStatus.data.integration.connectedForUser, true);

    const anonStatus = await apiRequest("/api/integrations/swiggy/status");
    assert.equal(anonStatus.status, 200);
    assert.equal(anonStatus.data.integration.liveAvailable, false);
    assert.equal(anonStatus.data.integration.connectedForUser, false);
  });

  test("OAuth callback rejects errors, missing parameters, unknown state, expired state, and upstream token failure", async () => {
    const student = await createTestStudent("oauth-errors");
    const mockFetch = createMockFetch();
    setSwiggyTestHooks({ fetchImpl: mockFetch.fetchImpl });

    const errorRes = await apiRequest(
      "/api/integrations/swiggy/callback?error=access_denied&error_description=User%20cancelled"
    );
    assert.equal(errorRes.status, 400);
    assert.match(errorRes.data.message, /User cancelled/);

    const missingStateRes = await apiRequest("/api/integrations/swiggy/callback?code=abc");
    assert.equal(missingStateRes.status, 400);

    const missingCodeRes = await apiRequest("/api/integrations/swiggy/callback?state=nonexistent");
    assert.equal(missingCodeRes.status, 400);

    const unknownStateRes = await apiRequest(
      "/api/integrations/swiggy/callback?code=abc&state=unknown-state-xyz"
    );
    assert.equal(unknownStateRes.status, 400);

    // Expired state test (advance Date.now past 10-minute TTL during callback)
    const startExpiredRes = await apiRequest("/api/integrations/swiggy/auth/start", {
      token: student.token
    });
    assert.equal(startExpiredRes.status, 200);
    const expiredState = new URL(startExpiredRes.data.authorizeUrl).searchParams.get("state");

    const originalDateNow = Date.now;
    try {
      const futureTime = originalDateNow() + 11 * 60 * 1000;
      Date.now = () => futureTime;
      const expiredCallbackRes = await apiRequest(
        `/api/integrations/swiggy/callback?code=late-code&state=${encodeURIComponent(expiredState)}`
      );
      assert.equal(expiredCallbackRes.status, 400);
      assert.match(expiredCallbackRes.data.message, /expired/i);
    } finally {
      Date.now = originalDateNow;
    }

    // Upstream token exchange error returns 502 and leaves user disconnected
    const failingTokenFetch = createMockFetch({
      tokenExchangeResult: () => ({
        ok: false,
        status: 400,
        payload: {
          error: "invalid_grant",
          error_description: "Authorization code expired upstream"
        }
      })
    });
    setSwiggyTestHooks({ fetchImpl: failingTokenFetch.fetchImpl });

    const startUpstreamFail = await apiRequest("/api/integrations/swiggy/auth/start", {
      token: student.token
    });
    const failState = new URL(startUpstreamFail.data.authorizeUrl).searchParams.get("state");

    const upstreamFailRes = await apiRequest(
      `/api/integrations/swiggy/callback?code=bad-code&state=${encodeURIComponent(failState)}`
    );
    assert.equal(upstreamFailRes.status, 502);
    assert.equal(upstreamFailRes.data.code, "SWIGGY_OAUTH_TOKEN_EXCHANGE_FAILED");
    assert.match(upstreamFailRes.data.message, /expired upstream/i);

    const statusAfterFail = await apiRequest("/api/integrations/swiggy/status", {
      token: student.token
    });
    assert.equal(statusAfterFail.data.integration.connectedForUser, false);
  });

  test("OAuth callback redirects browser HTML requests to /discover on success and safe non-sensitive errors", async () => {
    const student = await createTestStudent("oauth-browser-redirects");
    const mockFetch = createMockFetch();
    setSwiggyTestHooks({ fetchImpl: mockFetch.fetchImpl });

    const htmlHeaders = { Accept: "text/html,application/xhtml+xml" };
    const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").split(",")[0].trim();

    // Browser OAuth denial redirects cleanly without reflecting raw error_description
    const deniedRedirect = await apiRequest(
      "/api/integrations/swiggy/callback?error=access_denied&error_description=Sensitive%20upstream%20detail",
      { headers: htmlHeaders }
    );
    assert.equal(deniedRedirect.status, 302);
    const deniedLocation = new URL(deniedRedirect.headers.get("location"));
    assert.equal(deniedLocation.origin, new URL(clientUrl).origin);
    assert.equal(deniedLocation.pathname, "/discover");
    assert.equal(deniedLocation.searchParams.get("swiggy"), "error");
    assert.equal(deniedLocation.searchParams.get("code"), "SWIGGY_OAUTH_DENIED");
    assert.equal(deniedLocation.searchParams.get("error_description"), null);

    // Unknown state in browser redirects with SWIGGY_OAUTH_STATE_INVALID
    const invalidStateRedirect = await apiRequest(
      "/api/integrations/swiggy/callback?code=abc&state=secret-state-should-not-leak",
      { headers: htmlHeaders }
    );
    assert.equal(invalidStateRedirect.status, 302);
    const invalidStateLocation = new URL(invalidStateRedirect.headers.get("location"));
    assert.equal(invalidStateLocation.searchParams.get("swiggy"), "error");
    assert.equal(invalidStateLocation.searchParams.get("code"), "SWIGGY_OAUTH_STATE_INVALID");
    assert.equal(invalidStateLocation.searchParams.get("state"), null);

    // Valid browser callback redirects to /discover?swiggy=connected
    const startRes = await apiRequest("/api/integrations/swiggy/auth/start", {
      token: student.token
    });
    const validState = new URL(startRes.data.authorizeUrl).searchParams.get("state");
    const successRedirect = await apiRequest(
      `/api/integrations/swiggy/callback?code=browser-code&state=${encodeURIComponent(validState)}`,
      { headers: htmlHeaders }
    );
    assert.equal(successRedirect.status, 302);
    const successLocation = new URL(successRedirect.headers.get("location"));
    assert.equal(successLocation.pathname, "/discover");
    assert.equal(successLocation.searchParams.get("swiggy"), "connected");

    // Browser upstream token exchange failure redirects with SWIGGY_OAUTH_TOKEN_EXCHANGE_FAILED
    const failingTokenFetch = createMockFetch({
      tokenExchangeResult: () => ({
        ok: false,
        status: 500,
        payload: { error_description: "Upstream token error" }
      })
    });
    setSwiggyTestHooks({ fetchImpl: failingTokenFetch.fetchImpl });
    const startFail = await apiRequest("/api/integrations/swiggy/auth/start", {
      token: student.token
    });
    const failState = new URL(startFail.data.authorizeUrl).searchParams.get("state");
    const failRedirect = await apiRequest(
      `/api/integrations/swiggy/callback?code=bad-code&state=${encodeURIComponent(failState)}`,
      { headers: htmlHeaders }
    );
    assert.equal(failRedirect.status, 302);
    const failLocation = new URL(failRedirect.headers.get("location"));
    assert.equal(failLocation.searchParams.get("swiggy"), "error");
    assert.equal(failLocation.searchParams.get("code"), "SWIGGY_OAUTH_TOKEN_EXCHANGE_FAILED");
  });

  test("executes mocked get_addresses and search_restaurants, validates inputs, handles MCP errors, and disconnects cleanly", async () => {
    const student = await createTestStudent("mcp-search");
    const otherStudent = await createTestStudent("mcp-other");

    // Unconnected user cannot access MCP endpoints and gets SWIGGY_AUTH_REQUIRED
    const unconnectedRes = await apiRequest(
      "/api/integrations/swiggy/restaurants/search?query=biryani",
      { token: student.token }
    );
    assert.equal(unconnectedRes.status, 401);
    assert.equal(unconnectedRes.data.code, "SWIGGY_AUTH_REQUIRED");

    const mcpCalls = [];
    const mockFetch = createMockFetch();
    let mode = "success";

    const transportFactory = createMockMcpTransportFactory(({ toolName, args }) => {
      if (mode === "empty_addresses" && toolName === "get_addresses") {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ addresses: [], resolution: {} })
            }
          ]
        };
      }

      if (mode === "tool_error" && toolName === "search_restaurants") {
        return {
          isError: true,
          content: [{ type: "text", text: "Swiggy upstream search timeout" }]
        };
      }

      if (mode === "unauthorized") {
        const err = new Error("HTTP 401 Unauthorized: invalid_token");
        err.code = 401;
        throw err;
      }

      if (toolName === "get_addresses") {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                addresses: [
                  {
                    id: "addr-hostel-1",
                    label: "Campus Hostel",
                    addressLine: "SR University Hostel Block A, Warangal"
                  }
                ],
                pagination: { page: args.page || 1, pageSize: args.pageSize || 10, total: 1 },
                resolution: { defaultAddressId: "addr-hostel-1" }
              })
            }
          ]
        };
      }

      if (toolName === "search_restaurants") {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                restaurants: [
                  {
                    id: "rest-swiggy-101",
                    name: "Royal Hyderabadi Biryani",
                    cuisines: ["Biryani", "North Indian"],
                    avgRating: 4.3,
                    deliveryTime: "30 mins"
                  }
                ]
              })
            }
          ]
        };
      }

      throw new Error(`Unexpected tool ${toolName}`);
    }, mcpCalls);

    setSwiggyTestHooks({
      fetchImpl: mockFetch.fetchImpl,
      transportFactory
    });

    // Connect student via OAuth
    const startRes = await apiRequest("/api/integrations/swiggy/auth/start", {
      token: student.token
    });
    const state = new URL(startRes.data.authorizeUrl).searchParams.get("state");
    const cbRes = await apiRequest(
      `/api/integrations/swiggy/callback?code=live-code&state=${encodeURIComponent(state)}&format=json`,
      { headers: { Accept: "application/json" } }
    );
    assert.equal(cbRes.status, 200);

    // Token isolation: otherStudent still cannot use student's Swiggy token
    const otherStudentRes = await apiRequest("/api/integrations/swiggy/addresses", {
      token: otherStudent.token
    });
    assert.equal(otherStudentRes.status, 401);
    assert.equal(otherStudentRes.data.code, "SWIGGY_AUTH_REQUIRED");

    // Validation errors on query, coordinates, and address pagination
    const missingQueryRes = await apiRequest("/api/integrations/swiggy/restaurants/search", {
      token: student.token
    });
    assert.equal(missingQueryRes.status, 400);

    const invalidCoordsRes = await apiRequest(
      "/api/integrations/swiggy/restaurants/search?query=dosa&latitude=abc&longitude=79.5",
      { token: student.token }
    );
    assert.equal(invalidCoordsRes.status, 400);

    const onlyLatRes = await apiRequest(
      "/api/integrations/swiggy/restaurants/search?query=dosa&latitude=17.385",
      { token: student.token }
    );
    assert.equal(onlyLatRes.status, 400);

    const onlyLngRes = await apiRequest(
      "/api/integrations/swiggy/restaurants/search?query=dosa&longitude=78.4867",
      { token: student.token }
    );
    assert.equal(onlyLngRes.status, 400);

    const emptyLatWithLngRes = await apiRequest(
      "/api/integrations/swiggy/restaurants/search?query=dosa&latitude=&longitude=78.4867",
      { token: student.token }
    );
    assert.equal(emptyLatWithLngRes.status, 400);

    const outOfRangeLatRes = await apiRequest(
      "/api/integrations/swiggy/restaurants/search?query=dosa&latitude=95&longitude=78.4867",
      { token: student.token }
    );
    assert.equal(outOfRangeLatRes.status, 400);

    const invalidPageSizeRes = await apiRequest(
      "/api/integrations/swiggy/addresses?page=1&pageSize=25",
      { token: student.token }
    );
    assert.equal(invalidPageSizeRes.status, 400);

    // Explicit get_addresses call succeeds
    const addrRes = await apiRequest("/api/integrations/swiggy/addresses?page=1&pageSize=5", {
      token: student.token
    });
    assert.equal(addrRes.status, 200);
    assert.equal(addrRes.data.source, "swiggy-mcp");
    assert.equal(addrRes.data.liveSwiggyData, true);
    assert.equal(addrRes.data.addresses.length, 1);
    assert.equal(addrRes.data.addresses[0].id, "addr-hostel-1");

    // search_restaurants without addressId auto-resolves default address from get_addresses
    const autoSearchRes = await apiRequest(
      "/api/integrations/swiggy/restaurants/search?query=biryani",
      { token: student.token }
    );
    assert.equal(autoSearchRes.status, 200);
    assert.equal(autoSearchRes.data.source, "swiggy-mcp");
    assert.equal(autoSearchRes.data.liveSwiggyData, true);
    assert.equal(autoSearchRes.data.addressId, "addr-hostel-1");
    assert.equal(autoSearchRes.data.count, 1);
    assert.equal(autoSearchRes.data.restaurants[0].name, "Royal Hyderabadi Biryani");

    const lastSearchCall = mcpCalls[mcpCalls.length - 1];
    assert.equal(lastSearchCall.toolName, "search_restaurants");
    assert.equal(lastSearchCall.accessToken, "mock-swiggy-access-token");
    assert.deepEqual(lastSearchCall.args, {
      addressId: "addr-hostel-1",
      query: "biryani"
    });

    // Empty latitude/longitude query params must NOT be coerced to (0, 0); falls back to get_addresses
    const emptyCoordsRes = await apiRequest(
      "/api/integrations/swiggy/restaurants/search?query=biryani&latitude=&longitude=",
      { token: student.token }
    );
    assert.equal(emptyCoordsRes.status, 200);
    assert.equal(emptyCoordsRes.data.addressId, "addr-hostel-1");
    assert.deepEqual(mcpCalls[mcpCalls.length - 1].args, {
      addressId: "addr-hostel-1",
      query: "biryani"
    });

    // Valid latitude & longitude pair invokes search_restaurants with numeric coordinates
    const validCoordsSearchRes = await apiRequest(
      "/api/integrations/swiggy/restaurants/search?query=dosa&latitude=17.385&longitude=78.4867",
      { token: student.token }
    );
    assert.equal(validCoordsSearchRes.status, 200);
    assert.equal(validCoordsSearchRes.data.addressId, null);
    assert.deepEqual(mcpCalls[mcpCalls.length - 1].args, {
      latitude: 17.385,
      longitude: 78.4867,
      query: "dosa"
    });

    // When no saved address exists and no coords/addressId are passed, returns 400
    mode = "empty_addresses";
    const noAddressRes = await apiRequest(
      "/api/integrations/swiggy/restaurants/search?query=biryani",
      { token: student.token }
    );
    assert.equal(noAddressRes.status, 400);

    // MCP tool error returns 502
    mode = "tool_error";
    const toolErrorRes = await apiRequest(
      "/api/integrations/swiggy/restaurants/search?query=biryani&addressId=addr-hostel-1",
      { token: student.token }
    );
    assert.equal(toolErrorRes.status, 502);
    assert.match(toolErrorRes.data.message, /timeout/i);

    // MCP 401 invalidates stored user token cleanly and sets SWIGGY_AUTH_REQUIRED
    mode = "unauthorized";
    const unauthMcpRes = await apiRequest(
      "/api/integrations/swiggy/restaurants/search?query=biryani&addressId=addr-hostel-1",
      { token: student.token }
    );
    assert.equal(unauthMcpRes.status, 401);
    assert.equal(unauthMcpRes.data.code, "SWIGGY_AUTH_REQUIRED");

    const statusAfterRevoke = await apiRequest("/api/integrations/swiggy/status", {
      token: student.token
    });
    assert.equal(statusAfterRevoke.data.integration.connectedForUser, false);

    // Reconnect and verify explicit disconnect clears session
    mode = "success";
    const restartRes = await apiRequest("/api/integrations/swiggy/auth/start", {
      token: student.token
    });
    const state2 = new URL(restartRes.data.authorizeUrl).searchParams.get("state");
    await apiRequest(
      `/api/integrations/swiggy/callback?code=live-code-2&state=${encodeURIComponent(state2)}&format=json`,
      { headers: { Accept: "application/json" } }
    );

    const disconnectRes = await apiRequest("/api/integrations/swiggy/auth/disconnect", {
      method: "POST",
      token: student.token
    });
    assert.equal(disconnectRes.status, 200);
    assert.equal(disconnectRes.data.connected, false);

    const afterDisconnectSearch = await apiRequest(
      "/api/integrations/swiggy/restaurants/search?query=biryani&addressId=addr-hostel-1",
      { token: student.token }
    );
    assert.equal(afterDisconnectSearch.status, 401);
    assert.equal(afterDisconnectSearch.data.code, "SWIGGY_AUTH_REQUIRED");
  });

  test("GET /api/integrations/swiggy/fallback preserves public access and optionalAuth user status", async () => {
    const connectedStudent = await createTestStudent("fallback-connected");
    const unconnectedStudent = await createTestStudent("fallback-unconnected");
    const uniqueCampus = `Fallback Campus ${Date.now()}`;

    const chineseRest = await Restaurant.create({
      name: `Fallback Wok ${Date.now()}`,
      campus: uniqueCampus,
      cuisines: ["Chinese"],
      isAvailable: true,
      isDemoData: false
    });
    createdRestaurantIds.push(chineseRest._id);

    const cheapNoodles = await Food.create({
      name: "Fallback Veg Noodles",
      restaurant: chineseRest._id,
      campus: uniqueCampus,
      cuisine: "Chinese",
      price: 120,
      isAvailable: true,
      isDemoData: false
    });
    createdFoodIds.push(cheapNoodles._id);

    const priceyPlatter = await Food.create({
      name: "Fallback Dragon Platter",
      restaurant: chineseRest._id,
      campus: uniqueCampus,
      cuisine: "Chinese",
      price: 260,
      isAvailable: true,
      isDemoData: false
    });
    createdFoodIds.push(priceyPlatter._id);

    // Connect Swiggy only for connectedStudent
    const mockFetch = createMockFetch();
    setSwiggyTestHooks({ fetchImpl: mockFetch.fetchImpl });
    const startRes = await apiRequest("/api/integrations/swiggy/auth/start", {
      token: connectedStudent.token
    });
    assert.equal(startRes.status, 200);
    const state = new URL(startRes.data.authorizeUrl).searchParams.get("state");
    const cbRes = await apiRequest(
      `/api/integrations/swiggy/callback?code=fb-code&state=${encodeURIComponent(state)}&format=json`,
      { headers: { Accept: "application/json" } }
    );
    assert.equal(cbRes.status, 200);

    // 1. Unauthenticated request still succeeds with public fallback payload
    const anonRes = await apiRequest(
      `/api/integrations/swiggy/fallback?campus=${encodeURIComponent(uniqueCampus)}&cuisine=Chinese&maxPrice=150`
    );
    assert.equal(anonRes.status, 200);
    assert.equal(anonRes.data.success, true);
    assert.equal(anonRes.data.integrationStatus, "unavailable_using_local_fallback");
    assert.equal(anonRes.data.source, "local-database-fallback");
    assert.equal(anonRes.data.liveSwiggyData, false);
    assert.equal(typeof anonRes.data.note, "string");
    assert.equal(anonRes.data.restaurants.length, 1);
    assert.equal(anonRes.data.foods.length, 1);
    assert.equal(anonRes.data.foods[0].name, "Fallback Veg Noodles");

    // 2. Authenticated connected user receives user-specific connected integrationStatus
    const connectedRes = await apiRequest(
      `/api/integrations/swiggy/fallback?campus=${encodeURIComponent(uniqueCampus)}`,
      { token: connectedStudent.token }
    );
    assert.equal(connectedRes.status, 200);
    assert.equal(connectedRes.data.integrationStatus, "connected_live_mcp");
    assert.equal(connectedRes.data.source, "local-database-fallback");
    assert.equal(connectedRes.data.liveSwiggyData, false);
    assert.equal(connectedRes.data.foods.length, 2);

    // 3. Authenticated unconnected user still sees unavailable_using_local_fallback (isolated per user)
    const unconnectedRes = await apiRequest(
      `/api/integrations/swiggy/fallback?campus=${encodeURIComponent(uniqueCampus)}`,
      { token: unconnectedStudent.token }
    );
    assert.equal(unconnectedRes.status, 200);
    assert.equal(unconnectedRes.data.integrationStatus, "unavailable_using_local_fallback");

    // 4. Invalid optional Bearer token does not break public fallback access
    const invalidTokenRes = await apiRequest(
      `/api/integrations/swiggy/fallback?campus=${encodeURIComponent(uniqueCampus)}&maxPrice=150`,
      { token: "malformed.invalid.jwt" }
    );
    assert.equal(invalidTokenRes.status, 200);
    assert.equal(invalidTokenRes.data.integrationStatus, "unavailable_using_local_fallback");
    assert.equal(invalidTokenRes.data.source, "local-database-fallback");
    assert.equal(invalidTokenRes.data.foods.length, 1);

    // 5. Existing maxPrice validation remains intact
    const badPriceRes = await apiRequest(
      `/api/integrations/swiggy/fallback?campus=${encodeURIComponent(uniqueCampus)}&maxPrice=-10`
    );
    assert.equal(badPriceRes.status, 400);
  });
});
