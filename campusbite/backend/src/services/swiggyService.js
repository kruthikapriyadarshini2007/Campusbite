import crypto from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import CuisineRequest from "../models/CuisineRequest.js";
import Food from "../models/Food.js";
import Restaurant from "../models/Restaurant.js";
import { ApiError } from "../utils/apiError.js";
import { escapeRegex } from "../utils/validators.js";

const DEFAULT_SWIGGY_FOOD_MCP_URL = "https://mcp.swiggy.com/food";
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const MCP_REQUEST_TIMEOUT_MS = 15000;
const SWIGGY_SCOPE = "mcp:tools";

// Prototype in-memory stores: backend restarts clear active OAuth states, DCR client cache, and
// per-student tokens, and refreshToken values are stored without automatic refresh-token exchange.
const registeredClientsByRedirectUri = new Map();
const pendingOAuthStates = new Map();
const studentSwiggyTokens = new Map();

let testTransportFactory = null;
let testFetchImpl = null;

function getFetchImpl(overrideFetch) {
  return overrideFetch || testFetchImpl || globalThis.fetch;
}

function getMcpUrl() {
  return (process.env.SWIGGY_MCP_URL || DEFAULT_SWIGGY_FOOD_MCP_URL).trim();
}

function getSwiggyResourceOrigin(mcpUrl = getMcpUrl()) {
  return new URL(mcpUrl).origin;
}

export function getSwiggyRedirectUri() {
  if (process.env.SWIGGY_REDIRECT_URI && process.env.SWIGGY_REDIRECT_URI.trim()) {
    return process.env.SWIGGY_REDIRECT_URI.trim();
  }
  const port = process.env.PORT || 5000;
  return `http://localhost:${port}/api/integrations/swiggy/callback`;
}

function purgeExpiredOAuthStates(now = Date.now()) {
  for (const [state, entry] of pendingOAuthStates.entries()) {
    if (entry.expiresAt <= now) {
      pendingOAuthStates.delete(state);
    }
  }
}

function base64UrlSha256(input) {
  return crypto.createHash("sha256").update(input).digest("base64url");
}

function toSafeStudentKey(studentId) {
  return String(studentId || "").trim();
}

function getValidStoredTokenRecord(studentId, now = Date.now()) {
  const key = toSafeStudentKey(studentId);
  if (!key) return null;

  const record = studentSwiggyTokens.get(key);
  if (!record) return null;

  if (record.expiresAt && record.expiresAt <= now) {
    studentSwiggyTokens.delete(key);
    return null;
  }

  return record;
}

function getActiveAccessToken(studentId) {
  const userRecord = getValidStoredTokenRecord(studentId);
  if (userRecord?.accessToken) {
    return { accessToken: userRecord.accessToken, source: "oauth_user_session" };
  }

  const envToken = process.env.SWIGGY_ACCESS_TOKEN?.trim();
  if (envToken) {
    return { accessToken: envToken, source: "env_access_token" };
  }

  return null;
}

export function setSwiggyTestHooks({ transportFactory = null, fetchImpl = null } = {}) {
  testTransportFactory = transportFactory;
  testFetchImpl = fetchImpl;
}

export function clearSwiggyMcpState() {
  registeredClientsByRedirectUri.clear();
  pendingOAuthStates.clear();
  studentSwiggyTokens.clear();
  testTransportFactory = null;
  testFetchImpl = null;
}

export function getSwiggyIntegrationStatus(studentId = null) {
  const mcpUrl = getMcpUrl();
  const redirectUri = getSwiggyRedirectUri();
  const hasEnvToken = Boolean(process.env.SWIGGY_ACCESS_TOKEN?.trim());
  const userTokenRecord = getValidStoredTokenRecord(studentId);
  const connectedForUser = Boolean(userTokenRecord?.accessToken);
  const liveAvailable = hasEnvToken || connectedForUser;

  return {
    provider: "Swiggy Builders Club MCP (Official Food Server)",
    mcpEndpoint: mcpUrl,
    redirectUri,
    transport: "Streamable HTTP (MCP SDK Client)",
    authenticationRequired: "OAuth 2.1 with PKCE (user-scoped Bearer token)",
    oauthSupported: true,
    configured: liveAvailable,
    liveAvailable,
    connectedForUser,
    mode: liveAvailable ? "connected_live_mcp" : "unavailable_using_local_fallback",
    capabilities: {
      restaurantDiscovery: liveAvailable ? "supported_via_mcp" : "unavailable_without_oauth",
      foodMenuLookup: liveAvailable ? "supported_via_mcp" : "unavailable_without_oauth",
      orderingAndCheckout: "disabled_in_campusbite_scope"
    },
    limitations: [
      "Swiggy Food MCP requires user-scoped OAuth 2.1 + PKCE authorization.",
      "Localhost OAuth works for local development; production HTTPS redirect URIs require Swiggy Builders Club approval.",
      "CampusBite only demonstrates restaurant discovery (get_addresses and search_restaurants) and never fakes live Swiggy data."
    ]
  };
}

async function fetchOAuthServerMetadata(fetchFn) {
  const origin = getSwiggyResourceOrigin();
  const metadataUrl = `${origin}/.well-known/oauth-authorization-server`;
  const response = await fetchFn(metadataUrl, {
    headers: { Accept: "application/json" }
  });

  if (!response.ok) {
    throw new ApiError(502, `Failed to load Swiggy OAuth metadata (HTTP ${response.status}).`);
  }

  const metadata = await response.json();
  if (
    !metadata?.authorization_endpoint ||
    !metadata?.token_endpoint ||
    !metadata?.registration_endpoint
  ) {
    throw new ApiError(502, "Swiggy OAuth authorization server metadata is incomplete.");
  }

  if (
    Array.isArray(metadata.code_challenge_methods_supported) &&
    !metadata.code_challenge_methods_supported.includes("S256")
  ) {
    throw new ApiError(502, "Swiggy OAuth server does not advertise PKCE S256 support.");
  }

  return metadata;
}

/**
 * Dynamically register an OAuth 2.1 public PKCE client via RFC 7591 for the active redirect URI.
 */
async function ensureRegisteredOAuthClient(redirectUri, fetchFn) {
  const cached = registeredClientsByRedirectUri.get(redirectUri);
  if (cached) {
    return cached;
  }

  const metadata = await fetchOAuthServerMetadata(fetchFn);
  const regResponse = await fetchFn(metadata.registration_endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify({
      client_name: "CampusBite Swiggy MCP Client",
      redirect_uris: [redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: SWIGGY_SCOPE
    })
  });

  const regPayload = await regResponse.json().catch(() => ({}));
  if (!regResponse.ok || !regPayload?.client_id) {
    throw new ApiError(
      502,
      regPayload?.error_description ||
        regPayload?.error ||
        `Swiggy OAuth client registration failed (HTTP ${regResponse.status}).`
    );
  }

  const clientInfo = {
    clientId: regPayload.client_id,
    clientSecret: regPayload.client_secret || null,
    authorizationEndpoint: metadata.authorization_endpoint,
    tokenEndpoint: metadata.token_endpoint,
    redirectUri
  };

  registeredClientsByRedirectUri.set(redirectUri, clientInfo);
  return clientInfo;
}

/**
 * Create a single-use, expiring OAuth 2.1 + PKCE authorization request bound to the authenticated student.
 */
export async function startSwiggyOAuth(studentId, { fetchImpl } = {}) {
  const studentKey = toSafeStudentKey(studentId);
  if (!studentKey) {
    throw new ApiError(401, "Authentication required to start Swiggy OAuth.");
  }

  purgeExpiredOAuthStates();
  const fetchFn = getFetchImpl(fetchImpl);
  const redirectUri = getSwiggyRedirectUri();
  const clientInfo = await ensureRegisteredOAuthClient(redirectUri, fetchFn);

  const state = crypto.randomBytes(32).toString("base64url");
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = base64UrlSha256(codeVerifier);
  const now = Date.now();
  const expiresAt = now + OAUTH_STATE_TTL_MS;

  pendingOAuthStates.set(state, {
    studentId: studentKey,
    codeVerifier,
    redirectUri,
    clientId: clientInfo.clientId,
    clientSecret: clientInfo.clientSecret,
    tokenEndpoint: clientInfo.tokenEndpoint,
    createdAt: now,
    expiresAt
  });

  const authUrl = new URL(clientInfo.authorizationEndpoint);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("client_id", clientInfo.clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("scope", SWIGGY_SCOPE);
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("resource", getMcpUrl());

  return {
    authorizeUrl: authUrl.toString(),
    redirectUri,
    expiresInSeconds: Math.floor(OAUTH_STATE_TTL_MS / 1000)
  };
}

/**
 * Validate single-use OAuth state, exchange authorization code + PKCE verifier, and store tokens server-side.
 */
export async function handleSwiggyOAuthCallback(
  { code, state, error, errorDescription } = {},
  { fetchImpl } = {}
) {
  if (error) {
    const oauthErrorCode =
      error === "access_denied" ? "SWIGGY_OAUTH_DENIED" : "SWIGGY_OAUTH_PROVIDER_ERROR";
    throw new ApiError(
      400,
      `Swiggy authorization failed: ${errorDescription || error}`,
      undefined,
      oauthErrorCode
    );
  }

  if (typeof state !== "string" || !state.trim()) {
    throw new ApiError(
      400,
      "OAuth state parameter is required.",
      undefined,
      "SWIGGY_OAUTH_MISSING_PARAMS"
    );
  }

  if (typeof code !== "string" || !code.trim()) {
    throw new ApiError(
      400,
      "OAuth authorization code is required.",
      undefined,
      "SWIGGY_OAUTH_MISSING_PARAMS"
    );
  }

  const trimmedState = state.trim();
  const entry = pendingOAuthStates.get(trimmedState);
  // Delete immediately so each OAuth state can only be validated once.
  pendingOAuthStates.delete(trimmedState);

  if (!entry) {
    throw new ApiError(
      400,
      "Invalid or already used Swiggy OAuth state.",
      undefined,
      "SWIGGY_OAUTH_STATE_INVALID"
    );
  }

  if (Date.now() > entry.expiresAt) {
    throw new ApiError(
      400,
      "Swiggy OAuth state has expired. Please restart login.",
      undefined,
      "SWIGGY_OAUTH_STATE_EXPIRED"
    );
  }

  const formParams = new URLSearchParams({
    grant_type: "authorization_code",
    code: code.trim(),
    redirect_uri: entry.redirectUri,
    client_id: entry.clientId,
    code_verifier: entry.codeVerifier,
    resource: getMcpUrl()
  });
  if (entry.clientSecret) {
    formParams.set("client_secret", entry.clientSecret);
  }

  const fetchFn = getFetchImpl(fetchImpl);
  const tokenResponse = await fetchFn(entry.tokenEndpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json"
    },
    body: formParams.toString()
  });

  const tokenPayload = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || !tokenPayload?.access_token) {
    throw new ApiError(
      502,
      tokenPayload?.error_description ||
        tokenPayload?.error ||
        `Swiggy OAuth token exchange failed (HTTP ${tokenResponse.status}).`,
      undefined,
      "SWIGGY_OAUTH_TOKEN_EXCHANGE_FAILED"
    );
  }

  const expiresInSec = Number(tokenPayload.expires_in);
  const expiresAt =
    Number.isFinite(expiresInSec) && expiresInSec > 0
      ? Date.now() + expiresInSec * 1000
      : null;

  studentSwiggyTokens.set(entry.studentId, {
    accessToken: tokenPayload.access_token,
    refreshToken: tokenPayload.refresh_token || null,
    tokenType: tokenPayload.token_type || "Bearer",
    scope: tokenPayload.scope || SWIGGY_SCOPE,
    expiresAt,
    connectedAt: new Date().toISOString()
  });

  return {
    connected: true,
    scope: tokenPayload.scope || SWIGGY_SCOPE
  };
}

export function disconnectSwiggyAccount(studentId) {
  const key = toSafeStudentKey(studentId);
  if (!key) {
    throw new ApiError(401, "Authentication required.");
  }
  studentSwiggyTokens.delete(key);
  return { connected: false };
}

function parseMcpToolResult(result) {
  if (!result || typeof result !== "object") {
    throw new ApiError(502, "Swiggy MCP returned an empty response.");
  }

  if (result.structuredContent && typeof result.structuredContent === "object") {
    if (result.isError) {
      throw new ApiError(
        502,
        result.structuredContent.message || "Swiggy MCP tool returned an error."
      );
    }
    return result.structuredContent;
  }

  const textBlocks = Array.isArray(result.content)
    ? result.content.filter((item) => item?.type === "text" && typeof item.text === "string")
    : [];

  const combinedText = textBlocks.map((item) => item.text).join("\n").trim();

  if (result.isError) {
    throw new ApiError(502, combinedText || "Swiggy MCP tool returned an error.");
  }

  if (!combinedText) {
    return {};
  }

  try {
    return JSON.parse(combinedText);
  } catch {
    return { rawText: combinedText };
  }
}

/**
 * Invoke a Swiggy Food MCP tool using the official @modelcontextprotocol/sdk Client and StreamableHTTP transport.
 */
export async function invokeSwiggyMcpTool(
  toolName,
  args = {},
  { accessToken, studentId, transportFactory } = {}
) {
  const resolvedToken = accessToken || getActiveAccessToken(studentId)?.accessToken;
  if (!resolvedToken) {
    throw new ApiError(
      401,
      "Swiggy account is not connected. Authorize via /api/integrations/swiggy/auth/start first.",
      undefined,
      "SWIGGY_AUTH_REQUIRED"
    );
  }

  const mcpUrl = getMcpUrl();
  const factory = transportFactory || testTransportFactory;
  const transport = factory
    ? factory(mcpUrl, resolvedToken)
    : new StreamableHTTPClientTransport(new URL(mcpUrl), {
        requestInit: {
          headers: {
            Authorization: `Bearer ${resolvedToken}`
          }
        }
      });

  const client = new Client(
    { name: "campusbite-backend", version: "1.0.0" },
    { capabilities: {} }
  );

  try {
    await client.connect(transport);
    const result = await client.callTool(
      { name: toolName, arguments: args },
      undefined,
      { timeout: MCP_REQUEST_TIMEOUT_MS }
    );
    return parseMcpToolResult(result);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    const statusCode =
      error?.code === 401 ||
      error?.code === -32001 ||
      /401|unauthorized|invalid_token|-32001/i.test(error?.message || "")
        ? 401
        : 502;
    if (statusCode === 401 && studentId) {
      studentSwiggyTokens.delete(toSafeStudentKey(studentId));
    }

    throw new ApiError(
      statusCode,
      statusCode === 401
        ? "Swiggy authorization expired or was rejected. Please reconnect your Swiggy account."
        : `Swiggy MCP call '${toolName}' failed: ${error?.message || "Unknown error"}`,
      undefined,
      statusCode === 401 ? "SWIGGY_AUTH_REQUIRED" : undefined
    );
  } finally {
    await client.close().catch(() => {});
    await transport.close?.().catch?.(() => {});
  }
}

export async function getSwiggyAddressesForStudent(
  studentId,
  { page, pageSize, explicitAddressId, selectedAddressId } = {}
) {
  const args = {};
  if (page !== undefined) args.page = page;
  if (pageSize !== undefined) args.pageSize = pageSize;
  if (explicitAddressId) args.explicitAddressId = explicitAddressId;
  if (selectedAddressId) args.selectedAddressId = selectedAddressId;

  const data = await invokeSwiggyMcpTool("get_addresses", args, { studentId });
  return {
    addresses: Array.isArray(data?.addresses) ? data.addresses : [],
    pagination: data?.pagination || null,
    resolution: data?.resolution || null
  };
}

export async function searchSwiggyRestaurantsForStudent(
  studentId,
  { query, addressId, latitude, longitude } = {}
) {
  const trimmedQuery = typeof query === "string" ? query.trim() : "";
  if (!trimmedQuery) {
    throw new ApiError(400, "Query parameter 'query' is required.");
  }

  let resolvedAddressId = typeof addressId === "string" && addressId.trim()
    ? addressId.trim()
    : undefined;
  let coords;

  const hasRawLat =
    latitude !== undefined && latitude !== null && String(latitude).trim() !== "";
  const hasRawLng =
    longitude !== undefined && longitude !== null && String(longitude).trim() !== "";

  if (!resolvedAddressId) {
    if (hasRawLat !== hasRawLng) {
      throw new ApiError(
        400,
        "Both latitude and longitude are required when searching by coordinates."
      );
    }

    if (hasRawLat && hasRawLng) {
      const lat = Number(String(latitude).trim());
      const lng = Number(String(longitude).trim());
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        throw new ApiError(400, "latitude and longitude must be valid numbers.");
      }
      coords = { latitude: lat, longitude: lng };
    }
  }

  if (!resolvedAddressId && !coords) {
    const addressData = await getSwiggyAddressesForStudent(studentId, { page: 1, pageSize: 10 });
    resolvedAddressId =
      addressData.resolution?.defaultAddressId || addressData.addresses[0]?.id;

    if (!resolvedAddressId) {
      throw new ApiError(
        400,
        "No saved Swiggy delivery address found. Pass addressId or latitude/longitude."
      );
    }
  }

  const toolArgs = resolvedAddressId
    ? { addressId: resolvedAddressId, query: trimmedQuery }
    : { ...coords, query: trimmedQuery };

  const data = await invokeSwiggyMcpTool("search_restaurants", toolArgs, { studentId });
  const restaurants = Array.isArray(data?.restaurants) ? data.restaurants : [];

  return {
    source: "swiggy-mcp",
    liveSwiggyData: true,
    query: trimmedQuery,
    addressId: resolvedAddressId || null,
    restaurants
  };
}

export async function getLocalSwiggyFallback({ campus = "SR University", cuisine, maxPrice } = {}) {
  const restaurantFilter = {
    isAvailable: true,
    campus: new RegExp(`^${escapeRegex(campus)}$`, "i")
  };
  const foodFilter = {
    isAvailable: true,
    campus: new RegExp(`^${escapeRegex(campus)}$`, "i")
  };

  if (cuisine && String(cuisine).trim()) {
    const cuisineRegex = new RegExp(`^${escapeRegex(String(cuisine).trim())}$`, "i");
    restaurantFilter.cuisines = cuisineRegex;
    foodFilter.cuisine = cuisineRegex;
  }

  if (maxPrice !== undefined && Number.isFinite(Number(maxPrice)) && Number(maxPrice) >= 0) {
    foodFilter.price = { $lte: Number(maxPrice) };
  }

  const [restaurants, foods] = await Promise.all([
    Restaurant.find(restaurantFilter).limit(20).lean(),
    Food.find(foodFilter)
      .populate("restaurant", "name campus address rating isAvailable isDemoData")
      .sort({ price: 1 })
      .limit(30)
      .lean()
  ]);

  return {
    source: "local-database-fallback",
    liveSwiggyData: false,
    note: "Live Swiggy MCP is not connected. Returning CampusBite local database records instead.",
    restaurants,
    foods
  };
}

export async function getCampusPartnerInsights({ campus = "SR University" } = {}) {
  const campusRegex = new RegExp(`^${escapeRegex(campus)}$`, "i");

  const [demandByCuisine, localRestaurants] = await Promise.all([
    CuisineRequest.aggregate([
      { $match: { campus: campusRegex } },
      {
        $group: {
          _id: { $toLower: "$cuisine" },
          cuisineLabel: { $first: "$cuisine" },
          requestCount: { $sum: 1 },
          totalVotes: { $sum: "$voteCount" },
          avgPreferredBudget: { $avg: "$preferredBudget" }
        }
      },
      { $sort: { totalVotes: -1, requestCount: -1 } },
      { $limit: 15 }
    ]),
    Restaurant.find({ campus: campusRegex, isAvailable: true })
      .select("name cuisines")
      .lean()
  ]);

  const localCuisineSupplyCount = new Map();
  for (const restaurant of localRestaurants) {
    for (const cuisine of restaurant.cuisines || []) {
      const key = cuisine.trim().toLowerCase();
      if (key) {
        localCuisineSupplyCount.set(key, (localCuisineSupplyCount.get(key) || 0) + 1);
      }
    }
  }

  const partnerOpportunities = demandByCuisine.map((item) => {
    const supplyRestaurants = localCuisineSupplyCount.get(item._id) || 0;
    const demandScore = item.totalVotes * 2 + item.requestCount;
    const gapLevel = supplyRestaurants === 0
      ? "high_unmet_demand"
      : supplyRestaurants <= 1 && demandScore >= 5
        ? "moderate_opportunity"
        : "covered";

    return {
      cuisine: item.cuisineLabel,
      requestCount: item.requestCount,
      totalVotes: item.totalVotes,
      avgPreferredBudget: Math.round((item.avgPreferredBudget || 0) * 100) / 100,
      localRestaurantCount: supplyRestaurants,
      opportunityStatus: gapLevel
    };
  });

  return {
    campus,
    source: "campusbite-demand-database",
    liveSwiggyData: false,
    note: "Partner insights are derived from CampusBite CampusCravings requests and local Restaurant records, not live Swiggy merchant feeds.",
    totalLocalRestaurants: localRestaurants.length,
    partnerOpportunities
  };
}
