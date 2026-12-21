import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  clearStoredSession,
  getStoredSession,
  saveStoredSession
} from "../src/services/api.js";
import {
  beginSwiggyOAuth,
  checkSwiggyMcpStatus,
  disconnectSwiggySession,
  fetchSwiggyAddresses,
  fetchSwiggyPartnerInsights,
  searchLiveSwiggyRestaurants
} from "../src/services/foodService.js";
import {
  classifySwiggyError,
  deriveSwiggyConnectionState,
  formatSwiggyAddressLabel,
  isSafeAuthorizeRedirectUrl,
  parseSwiggyOAuthCallbackParams,
  parseValidCoordinates,
  resolveDefaultSwiggyAddressId,
  validateLiveSwiggySearchPayload
} from "../src/utils/swiggyHelpers.js";

function installBrowserMocks() {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear()
  };

  const dispatchedEvents = [];
  globalThis.window = {
    dispatchEvent: (event) => dispatchedEvents.push(event?.type || "event")
  };
  return { store, dispatchedEvents };
}

function mockFetchResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
  };
}

describe("Swiggy MCP Frontend Integration, OAuth, Addresses & Search", () => {
  let browser;

  beforeEach(() => {
    browser = installBrowserMocks();
  });

  it("checks Swiggy MCP status and derives loading, connecting, connected, expired, error, and disconnected states", async () => {
    saveStoredSession({
      token: "campusbite-jwt",
      student: { _id: "stu-1", name: "Ananya", campus: "SR University" }
    });

    globalThis.fetch = async (url, init) => {
      assert.equal(url, "http://localhost:5000/api/integrations/swiggy/status");
      assert.equal(init.headers.get("Authorization"), "Bearer campusbite-jwt");
      return mockFetchResponse(200, {
        success: true,
        integration: {
          mcpEndpoint: "https://mcp.swiggy.com/food",
          liveAvailable: true,
          connectedForUser: true,
          mode: "connected_live_mcp"
        }
      });
    };

    const connectedStatus = await checkSwiggyMcpStatus();
    assert.equal(connectedStatus.available, true);
    assert.equal(connectedStatus.details.connectedForUser, true);
    assert.equal(
      deriveSwiggyConnectionState({
        isAuthenticated: true,
        isLoadingStatus: false,
        isConnecting: false,
        statusError: "",
        swiggyAuthExpired: false,
        mcpStatus: connectedStatus
      }),
      "connected"
    );

    assert.equal(
      deriveSwiggyConnectionState({
        isAuthenticated: true,
        isLoadingStatus: true,
        isConnecting: false,
        statusError: "",
        swiggyAuthExpired: false,
        mcpStatus: connectedStatus
      }),
      "loading"
    );
    assert.equal(
      deriveSwiggyConnectionState({
        isAuthenticated: true,
        isLoadingStatus: false,
        isConnecting: true,
        statusError: "",
        swiggyAuthExpired: false,
        mcpStatus: connectedStatus
      }),
      "connecting"
    );
    assert.equal(
      deriveSwiggyConnectionState({
        isAuthenticated: true,
        isLoadingStatus: false,
        isConnecting: false,
        statusError: "",
        swiggyAuthExpired: true,
        mcpStatus: connectedStatus
      }),
      "expired"
    );
    assert.equal(
      deriveSwiggyConnectionState({
        isAuthenticated: false,
        isLoadingStatus: false,
        isConnecting: false,
        statusError: "",
        swiggyAuthExpired: false,
        mcpStatus: connectedStatus
      }),
      "disconnected"
    );

    // Network/status error state
    globalThis.fetch = async () => {
      throw new TypeError("Failed to fetch");
    };
    const errorStatus = await checkSwiggyMcpStatus();
    assert.equal(errorStatus.available, false);
    assert.equal(errorStatus.source, "error");
    assert.ok(errorStatus.error);
    assert.equal(
      deriveSwiggyConnectionState({
        isAuthenticated: true,
        isLoadingStatus: false,
        isConnecting: false,
        statusError: errorStatus.error,
        swiggyAuthExpired: false,
        mcpStatus: errorStatus
      }),
      "error"
    );
  });

  it("initiates Swiggy OAuth via GET /auth/start and disconnects via POST /auth/disconnect", async () => {
    saveStoredSession({
      token: "campusbite-jwt",
      student: { _id: "stu-1", name: "Ananya" }
    });

    globalThis.fetch = async (url, init) => {
      assert.equal(url, "http://localhost:5000/api/integrations/swiggy/auth/start");
      assert.equal(init.headers.get("Authorization"), "Bearer campusbite-jwt");
      return mockFetchResponse(200, {
        success: true,
        authorizeUrl: "https://mcp.swiggy.com/oauth/authorize?client_id=c1&state=s1",
        redirectUri: "http://localhost:5000/api/integrations/swiggy/callback",
        expiresInSeconds: 600
      });
    };

    const startRes = await beginSwiggyOAuth();
    assert.equal(isSafeAuthorizeRedirectUrl(startRes.authorizeUrl), true);
    assert.equal(isSafeAuthorizeRedirectUrl("javascript:alert(1)"), false);

    globalThis.fetch = async (url, init) => {
      assert.equal(url, "http://localhost:5000/api/integrations/swiggy/auth/disconnect");
      assert.equal(init.method, "POST");
      assert.equal(init.headers.get("Authorization"), "Bearer campusbite-jwt");
      return mockFetchResponse(200, {
        success: true,
        message: "Swiggy account disconnected.",
        connected: false
      });
    };

    const disconnectRes = await disconnectSwiggySession();
    assert.equal(disconnectRes.connected, false);
    assert.match(disconnectRes.message, /disconnected/i);
  });

  it("loads saved Swiggy addresses, resolves default addressId, and formats labels cleanly", async () => {
    saveStoredSession({
      token: "campusbite-jwt",
      student: { _id: "stu-1", name: "Ananya" }
    });

    globalThis.fetch = async (url, init) => {
      const parsed = new URL(url);
      assert.equal(parsed.pathname, "/api/integrations/swiggy/addresses");
      assert.equal(parsed.searchParams.get("page"), "1");
      assert.equal(parsed.searchParams.get("pageSize"), "10");
      assert.equal(init.headers.get("Authorization"), "Bearer campusbite-jwt");

      return mockFetchResponse(200, {
        success: true,
        source: "swiggy-mcp",
        liveSwiggyData: true,
        addresses: [
          {
            id: "addr-hostel-1",
            label: "Campus Hostel",
            addressLine: "SR University Hostel Block A, Warangal"
          },
          {
            id: "addr-gate-2",
            label: "Main Gate",
            addressLine: "SRU Main Entrance"
          }
        ],
        resolution: { defaultAddressId: "addr-hostel-1" }
      });
    };

    const addrRes = await fetchSwiggyAddresses({ page: 1, pageSize: 10 });
    assert.equal(addrRes.addresses.length, 2);
    assert.equal(resolveDefaultSwiggyAddressId(addrRes), "addr-hostel-1");
    assert.equal(
      formatSwiggyAddressLabel(addrRes.addresses[0]),
      "Campus Hostel — SR University Hostel Block A, Warangal"
    );
  });

  it("sends exact restaurant search parameters for addressId or valid coordinates and validates coordinates", async () => {
    saveStoredSession({
      token: "campusbite-jwt",
      student: { _id: "stu-1", name: "Ananya" }
    });

    const requestedUrls = [];
    globalThis.fetch = async (url) => {
      requestedUrls.push(url);
      return mockFetchResponse(200, {
        success: true,
        source: "swiggy-mcp",
        liveSwiggyData: true,
        query: "biryani",
        addressId: "addr-hostel-1",
        restaurants: [
          {
            id: "rest-swiggy-101",
            name: "Royal Hyderabadi Biryani",
            cuisines: ["Biryani", "North Indian"],
            avgRating: 4.3,
            deliveryTime: "30 mins"
          }
        ]
      });
    };

    const byAddress = await searchLiveSwiggyRestaurants({
      query: " biryani ",
      addressId: "addr-hostel-1",
      latitude: 17.385,
      longitude: 78.4867
    });

    const addrUrl = new URL(requestedUrls[0]);
    assert.equal(addrUrl.pathname, "/api/integrations/swiggy/restaurants/search");
    assert.equal(addrUrl.searchParams.get("query"), "biryani");
    assert.equal(addrUrl.searchParams.get("addressId"), "addr-hostel-1");
    assert.equal(addrUrl.searchParams.has("latitude"), false);
    assert.equal(addrUrl.searchParams.has("longitude"), false);
    assert.equal(byAddress.restaurants[0].isLiveSwiggy, true);
    assert.equal(byAddress.restaurants[0].rating, 4.3);
    assert.equal(byAddress.restaurants[0].priceInfo, "30 mins");

    await searchLiveSwiggyRestaurants({
      query: "dosa",
      latitude: "17.385",
      longitude: "78.4867"
    });

    const coordUrl = new URL(requestedUrls[1]);
    assert.equal(coordUrl.searchParams.get("query"), "dosa");
    assert.equal(coordUrl.searchParams.has("addressId"), false);
    assert.equal(coordUrl.searchParams.get("latitude"), "17.385");
    assert.equal(coordUrl.searchParams.get("longitude"), "78.4867");

    // Partial or out-of-range coordinates are rejected cleanly without inventing values
    assert.equal(parseValidCoordinates("17.385", "").valid, false);
    assert.equal(parseValidCoordinates("95", "78").valid, false);
    assert.equal(parseValidCoordinates("", "").empty, true);
  });

  it("accepts live results only when source is swiggy-mcp and liveSwiggyData is true, and handles empty results & errors", async () => {
    saveStoredSession({
      token: "campusbite-jwt",
      student: { _id: "stu-1", name: "Ananya" }
    });

    const invalidFallback = validateLiveSwiggySearchPayload({
      source: "local-database-fallback",
      liveSwiggyData: false,
      restaurants: [{ _id: "mongo-1", name: "Local Mongo Restaurant" }]
    });
    assert.equal(invalidFallback.isLive, false);
    assert.deepEqual(invalidFallback.restaurants, []);

    globalThis.fetch = async () =>
      mockFetchResponse(200, {
        source: "local-database-fallback",
        liveSwiggyData: false,
        restaurants: [{ _id: "mongo-1", name: "Fake Swiggy" }]
      });

    await assert.rejects(
      () => searchLiveSwiggyRestaurants({ query: "biryani", addressId: "addr-1" }),
      /verification failed/i
    );

    // Valid empty live result
    globalThis.fetch = async () =>
      mockFetchResponse(200, {
        success: true,
        source: "swiggy-mcp",
        liveSwiggyData: true,
        query: "ramen",
        addressId: "addr-1",
        restaurants: []
      });

    const emptyLive = await searchLiveSwiggyRestaurants({ query: "ramen", addressId: "addr-1" });
    assert.equal(emptyLive.isLive, true);
    assert.deepEqual(emptyLive.restaurants, []);

    // Upstream MCP 502 failure propagates message cleanly
    globalThis.fetch = async () =>
      mockFetchResponse(502, { success: false, message: "Swiggy upstream search timeout" });

    await assert.rejects(
      () => searchLiveSwiggyRestaurants({ query: "biryani", addressId: "addr-1" }),
      (err) => err.status === 502 && /timeout/i.test(err.message)
    );
  });

  it("distinguishes CampusBite JWT 401 from SWIGGY_AUTH_REQUIRED and keeps CampusBite session during Swiggy reconnect", async () => {
    saveStoredSession({
      token: "valid-campusbite-jwt",
      student: { _id: "stu-1", name: "Ananya", campus: "SR University" }
    });

    // 1. SWIGGY_AUTH_REQUIRED must NOT log the student out of CampusBite
    globalThis.fetch = async () =>
      mockFetchResponse(401, {
        success: false,
        code: "SWIGGY_AUTH_REQUIRED",
        message: "Swiggy authorization expired or was rejected. Please reconnect your Swiggy account."
      });

    let capturedSwiggyErr;
    try {
      await searchLiveSwiggyRestaurants({ query: "biryani", addressId: "addr-1" });
    } catch (err) {
      capturedSwiggyErr = err;
    }

    assert.equal(capturedSwiggyErr.status, 401);
    assert.equal(capturedSwiggyErr.code, "SWIGGY_AUTH_REQUIRED");
    assert.equal(classifySwiggyError(capturedSwiggyErr).kind, "swiggy_auth_required");
    // CampusBite session MUST still be intact and no logout event emitted
    assert.equal(getStoredSession()?.token, "valid-campusbite-jwt");
    assert.equal(browser.dispatchedEvents.includes("campusbite-auth-change"), false);

    // Reconnect still works immediately with the preserved CampusBite JWT
    globalThis.fetch = async (url, init) => {
      assert.equal(url, "http://localhost:5000/api/integrations/swiggy/auth/start");
      assert.equal(init.headers.get("Authorization"), "Bearer valid-campusbite-jwt");
      return mockFetchResponse(200, {
        success: true,
        authorizeUrl: "https://mcp.swiggy.com/oauth/authorize?client_id=c1&state=s2"
      });
    };
    const reconnectRes = await beginSwiggyOAuth();
    assert.ok(reconnectRes.authorizeUrl);

    // 2. Normal CampusBite JWT 401 (no SWIGGY_AUTH_REQUIRED) MUST clear CampusBite session
    globalThis.fetch = async () =>
      mockFetchResponse(401, {
        success: false,
        message: "Authentication token has expired."
      });

    let capturedJwtErr;
    try {
      await fetchSwiggyAddresses();
    } catch (err) {
      capturedJwtErr = err;
    }

    assert.equal(capturedJwtErr.status, 401);
    assert.equal(classifySwiggyError(capturedJwtErr).kind, "campusbite_auth_required");
    assert.equal(getStoredSession(), null);
    assert.equal(browser.dispatchedEvents.includes("campusbite-auth-change"), true);

    clearStoredSession();
  });

  it("parses OAuth callback query feedback and fetches partner insights separately", async () => {
    const connected = parseSwiggyOAuthCallbackParams(
      new URLSearchParams("q=dosa&swiggy=connected")
    );
    assert.equal(connected.status, "connected");
    assert.equal(connected.type, "success");

    const denied = parseSwiggyOAuthCallbackParams(
      new URLSearchParams("swiggy=error&code=SWIGGY_OAUTH_DENIED")
    );
    assert.equal(denied.status, "error");
    assert.equal(denied.type, "error");
    assert.match(denied.message, /cancelled/i);

    const expired = parseSwiggyOAuthCallbackParams(
      new URLSearchParams("swiggy=error&code=SWIGGY_OAUTH_STATE_EXPIRED")
    );
    assert.match(expired.message, /timed out/i);

    assert.equal(parseSwiggyOAuthCallbackParams(new URLSearchParams("q=dosa")), null);

    globalThis.fetch = async (url) => {
      assert.equal(
        url,
        "http://localhost:5000/api/integrations/swiggy/partner-insights?campus=SR+University"
      );
      return mockFetchResponse(200, {
        success: true,
        campus: "SR University",
        source: "campusbite-demand-database",
        liveSwiggyData: false,
        partnerOpportunities: [
          {
            cuisine: "Korean",
            requestCount: 3,
            totalVotes: 21,
            avgPreferredBudget: 165,
            localRestaurantCount: 0,
            opportunityStatus: "high_unmet_demand"
          }
        ]
      });
    };

    const insights = await fetchSwiggyPartnerInsights({ campus: "SR University" });
    assert.equal(insights.liveSwiggyData, false);
    assert.equal(insights.source, "campusbite-demand-database");
    assert.equal(insights.partnerOpportunities[0].cuisine, "Korean");
  });
});
