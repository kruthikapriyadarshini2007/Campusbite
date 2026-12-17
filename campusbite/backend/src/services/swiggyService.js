import CuisineRequest from "../models/CuisineRequest.js";
import Food from "../models/Food.js";
import Restaurant from "../models/Restaurant.js";
import { escapeRegex } from "../utils/validators.js";

const DEFAULT_SWIGGY_FOOD_MCP_URL = "https://mcp.swiggy.com/food";

export function getSwiggyIntegrationStatus() {
  const mcpUrl = process.env.SWIGGY_MCP_URL || DEFAULT_SWIGGY_FOOD_MCP_URL;
  const hasAccessToken = Boolean(
    process.env.SWIGGY_ACCESS_TOKEN && process.env.SWIGGY_ACCESS_TOKEN.trim()
  );

  return {
    provider: "Swiggy Builders Club MCP (Official Food Server)",
    mcpEndpoint: mcpUrl,
    transport: "Streamable HTTP (JSON-RPC over HTTPS)",
    authenticationRequired: "OAuth 2.1 with PKCE (user-scoped Bearer token)",
    configured: hasAccessToken,
    liveAvailable: hasAccessToken,
    mode: hasAccessToken ? "configured" : "unavailable_using_local_fallback",
    capabilities: {
      restaurantDiscovery: hasAccessToken ? "supported_via_mcp" : "unavailable_without_oauth",
      foodMenuLookup: hasAccessToken ? "supported_via_mcp" : "unavailable_without_oauth",
      orderingAndCheckout: hasAccessToken ? "user_scoped_mcp_session" : "unavailable_without_oauth"
    },
    limitations: [
      "No Swiggy MCP tools or OAuth 2.1 tokens are connected in this workspace.",
      "Swiggy Food MCP requires user-scoped OAuth 2.1 + PKCE authorization.",
      "Production Swiggy MCP usage requires Swiggy Builders Club review and approval.",
      "CampusBite does not invent live Swiggy restaurant data or promise live checkout when unconfigured."
    ]
  };
}

export async function invokeSwiggyMcpTool(toolName, args = {}) {
  const token = process.env.SWIGGY_ACCESS_TOKEN?.trim();
  const mcpUrl = process.env.SWIGGY_MCP_URL || DEFAULT_SWIGGY_FOOD_MCP_URL;

  if (!token) {
    return {
      ok: false,
      reason: "SWIGGY_ACCESS_TOKEN is not configured. Live Swiggy MCP is unavailable."
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(mcpUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: Date.now(),
        method: "tools/call",
        params: {
          name: toolName,
          arguments: args
        }
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      return {
        ok: false,
        reason: `Swiggy MCP HTTP ${response.status}`
      };
    }

    const payload = await response.json();
    if (payload.error) {
      return {
        ok: false,
        reason: payload.error.message || "Swiggy MCP returned an error."
      };
    }

    return {
      ok: true,
      data: payload.result
    };
  } catch (error) {
    return {
      ok: false,
      reason: error.name === "AbortError"
        ? "Swiggy MCP request timed out."
        : error.message
    };
  } finally {
    clearTimeout(timeout);
  }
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
