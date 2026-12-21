import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  clearStoredSession,
  getStoredSession,
  saveStoredSession,
  searchSwiggyRestaurants
} from "../src/services/api.js";
import {
  beginSwiggyOAuth,
  checkSwiggyMcpStatus,
  disconnectSwiggySession,
  fetchSwiggyAddresses,
  fetchSwiggyPartnerInsights,
  loadDiscoveryCatalog,
  searchLiveSwiggyRestaurants
} from "../src/services/foodService.js";
import {
  classifySwiggyError,
  deriveSwiggyConnectionState,
  formatSwiggyAddressLabel,
  getRelatedFoodsForRestaurantModal,
  isSafeAuthorizeRedirectUrl,
  normalizeLiveSwiggyRestaurant,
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
    assert.equal(byAddress.restaurants[0].deliveryTime, "30 mins");
    assert.equal(byAddress.restaurants[0].priceInfo, null);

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

  it("rejects partial, non-numeric, or out-of-range coordinates in searchSwiggyRestaurants without falling back", async () => {
    saveStoredSession({
      token: "campusbite-jwt",
      student: { _id: "stu-1", name: "Ananya" }
    });

    let fetchCalls = 0;
    const requestedUrls = [];
    globalThis.fetch = async (url) => {
      fetchCalls += 1;
      requestedUrls.push(url);
      return mockFetchResponse(200, {
        success: true,
        source: "swiggy-mcp",
        liveSwiggyData: true,
        restaurants: []
      });
    };

    const invalidInputs = [
      { query: "dosa", longitude: 78.4867 },
      { query: "dosa", latitude: 17.385 },
      { query: "dosa", latitude: "not-a-num", longitude: 78.4867 },
      { query: "dosa", latitude: 17.385, longitude: "not-a-num" },
      { query: "dosa", latitude: 95, longitude: 78.4867 },
      { query: "dosa", latitude: -91, longitude: 78.4867 },
      { query: "dosa", latitude: 17.385, longitude: 185 },
      { query: "dosa", latitude: 17.385, longitude: -181 },
      { query: "dosa", addressId: "addr-1", latitude: 17.385 }
    ];

    for (const payload of invalidInputs) {
      await assert.rejects(
        () => searchSwiggyRestaurants(payload),
        (err) => err.status === 400 && err.code === "INVALID_COORDINATES"
      );
    }
    assert.equal(fetchCalls, 0);

    await searchSwiggyRestaurants({ query: "dosa", latitude: 17.385, longitude: 78.4867 });
    const coordUrl = new URL(requestedUrls[0]);
    assert.equal(coordUrl.searchParams.get("latitude"), "17.385");
    assert.equal(coordUrl.searchParams.get("longitude"), "78.4867");
    assert.equal(coordUrl.searchParams.has("addressId"), false);

    await searchSwiggyRestaurants({ query: "biryani", addressId: "addr-hostel-1" });
    const addrUrl = new URL(requestedUrls[1]);
    assert.equal(addrUrl.searchParams.get("addressId"), "addr-hostel-1");
    assert.equal(addrUrl.searchParams.has("latitude"), false);
    assert.equal(addrUrl.searchParams.has("longitude"), false);
  });

  it("keeps Swiggy status independent when local catalog APIs fail and vice versa", async () => {
    function installMockApi({ foodStatus = 200, restStatus = 200, swiggyStatus = 200 } = {}) {
      globalThis.fetch = async (url) => {
        if (url.includes("/api/food")) {
          if (foodStatus !== 200) {
            return mockFetchResponse(foodStatus, { message: "Food service unavailable" });
          }
          return mockFetchResponse(200, {
            foods: [{ _id: "f-1", name: "Masala Dosa", cuisine: "South Indian", price: 60 }],
            page: 1,
            limit: 100,
            total: 1,
            totalPages: 1
          });
        }
        if (url.includes("/api/restaurants")) {
          if (restStatus !== 200) {
            return mockFetchResponse(restStatus, { message: "Restaurant service unavailable" });
          }
          return mockFetchResponse(200, {
            restaurants: [{ _id: "r-1", name: "SRU Canteen", cuisines: ["South Indian"], rating: 4.2 }],
            page: 1,
            limit: 100,
            total: 1,
            totalPages: 1
          });
        }
        if (url.includes("/api/integrations/swiggy/status")) {
          if (swiggyStatus !== 200) {
            return mockFetchResponse(swiggyStatus, { message: "Swiggy status failed" });
          }
          return mockFetchResponse(200, {
            success: true,
            integration: {
              mcpEndpoint: "https://mcp.swiggy.com/food",
              liveAvailable: false,
              connectedForUser: false,
              mode: "unavailable_using_local_fallback"
            }
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      };
    }

    // 1. Both local APIs fail while Swiggy status succeeds
    installMockApi({ foodStatus: 500, restStatus: 500, swiggyStatus: 200 });
    const [bothFailCatalog, bothFailSwiggy] = await Promise.all([
      loadDiscoveryCatalog(),
      checkSwiggyMcpStatus()
    ]);
    assert.equal(bothFailCatalog.foodsRes, null);
    assert.equal(bothFailCatalog.restRes, null);
    assert.equal(bothFailCatalog.dataSource, "error");
    assert.match(bothFailCatalog.errorMessage, /Food service unavailable/);
    assert.equal(bothFailSwiggy.source, "api");
    assert.equal(bothFailSwiggy.details.mode, "unavailable_using_local_fallback");

    // 2. Only /food fails while /restaurants and Swiggy status succeed
    installMockApi({ foodStatus: 500, restStatus: 200, swiggyStatus: 200 });
    const [foodFailCatalog, foodFailSwiggy] = await Promise.all([
      loadDiscoveryCatalog(),
      checkSwiggyMcpStatus()
    ]);
    assert.equal(foodFailCatalog.foodsRes, null);
    assert.equal(foodFailCatalog.restRes.items.length, 1);
    assert.equal(foodFailCatalog.restRes.source, "api");
    assert.match(foodFailCatalog.foodsError, /Food service unavailable/);
    assert.equal(foodFailCatalog.restaurantsError, "");
    assert.equal(foodFailSwiggy.source, "api");

    // 3. Only /restaurants fails while /food and Swiggy status succeed
    installMockApi({ foodStatus: 200, restStatus: 500, swiggyStatus: 200 });
    const [restFailCatalog, restFailSwiggy] = await Promise.all([
      loadDiscoveryCatalog(),
      checkSwiggyMcpStatus()
    ]);
    assert.equal(restFailCatalog.foodsRes.items.length, 1);
    assert.equal(restFailCatalog.foodsRes.source, "api");
    assert.equal(restFailCatalog.restRes, null);
    assert.equal(restFailCatalog.foodsError, "");
    assert.match(restFailCatalog.restaurantsError, /Restaurant service unavailable/);
    assert.equal(restFailSwiggy.source, "api");

    // 4. Swiggy status fails while local catalog APIs succeed
    installMockApi({ foodStatus: 200, restStatus: 200, swiggyStatus: 500 });
    const [okCatalog, failSwiggy] = await Promise.all([
      loadDiscoveryCatalog(),
      checkSwiggyMcpStatus()
    ]);
    assert.equal(okCatalog.foodsRes.items.length, 1);
    assert.equal(okCatalog.restRes.items.length, 1);
    assert.equal(okCatalog.dataSource, "api");
    assert.equal(okCatalog.errorMessage, "");
    assert.equal(failSwiggy.source, "error");
    assert.equal(failSwiggy.available, false);
    assert.match(failSwiggy.error, /Swiggy status failed/);
  });

  it("separates deliveryTime from priceInfo and omits unrelated local dishes for live Swiggy restaurants", () => {
    const timeOnlyRest = normalizeLiveSwiggyRestaurant({
      id: "swiggy-1",
      name: "SRU Campus Canteen",
      cuisines: ["South Indian"],
      avgRating: 4.4,
      deliveryTime: "28 mins"
    });
    assert.equal(timeOnlyRest.deliveryTime, "28 mins");
    assert.equal(timeOnlyRest.priceInfo, null);

    const priceAndTimeRest = normalizeLiveSwiggyRestaurant({
      id: "swiggy-2",
      name: "Royal Biryani",
      cuisines: ["Biryani"],
      slaString: "32 mins",
      costForTwo: "₹450 for two"
    });
    assert.equal(priceAndTimeRest.deliveryTime, "32 mins");
    assert.equal(priceAndTimeRest.priceInfo, "₹450 for two");

    const localFoods = [
      {
        _id: "local-food-1",
        name: "Masala Dosa",
        cuisine: "South Indian",
        price: 60,
        restaurant: { _id: "swiggy-1", name: "SRU Campus Canteen" }
      }
    ];
    // Even if local dish has matching name/id, non-live local dishes are excluded for live Swiggy restaurants
    assert.deepEqual(getRelatedFoodsForRestaurantModal(timeOnlyRest, localFoods), []);

    // Embedded or genuinely live-linked menu dishes are returned when available
    const swiggyWithMenu = {
      ...timeOnlyRest,
      menuItems: [{ _id: "sw-dish-1", name: "Ghee Roast Dosa", cuisine: "South Indian", price: 110 }]
    };
    assert.equal(getRelatedFoodsForRestaurantModal(swiggyWithMenu, localFoods).length, 1);

    // Local restaurants continue showing matching local dishes normally
    const localRestaurant = { _id: "swiggy-1", name: "SRU Campus Canteen", isLiveSwiggy: false };
    assert.equal(getRelatedFoodsForRestaurantModal(localRestaurant, localFoods).length, 1);
  });
});
