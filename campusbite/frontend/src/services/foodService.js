import { apiRequest } from "./api.js";
import {
  DEMO_FOODS,
  DEMO_RESTAURANTS,
  DEMO_TIMETABLE
} from "../data/demoCampusData.js";

function buildQuery(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  });
  const queryString = search.toString();
  return queryString ? `?${queryString}` : "";
}

function extractItems(data, keys) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== "object") {
    throw new Error("Invalid API response format received from server.");
  }
  for (const key of keys) {
    if (Array.isArray(data[key])) return data[key];
  }
  return [];
}

/**
 * Fetch food items from Developer 2's GET /api/food endpoint.
 * Falls back to clearly marked demonstration data when backend endpoint is unavailable.
 */
export async function getFoods(filters = {}) {
  try {
    const data = await apiRequest(`/food${buildQuery(filters)}`);
    const items = extractItems(data, ["foods", "items", "data"]);
    return { items, source: "api" };
  } catch (error) {
    if (!error.status || error.status === 404) {
      return { items: DEMO_FOODS, source: "demo" };
    }
    throw error;
  }
}

/**
 * Fetch budget-filtered food items via GET /api/food/budget (or GET /api/food?maxPrice=...).
 * Enforces strict maxPrice filtering on fallback demo data so meals above budget never appear.
 */
export async function getFoodsByBudget({ maxPrice, cuisine, dietaryType } = {}) {
  const query = buildQuery({ maxPrice, cuisine, dietaryType });
  try {
    const data = await apiRequest(`/food/budget${query}`);
    const items = extractItems(data, ["foods", "items", "data"]);
    return { items, source: "api" };
  } catch (error) {
    if (!error.status || error.status === 404) {
      try {
        const fallbackData = await apiRequest(`/food${query}`);
        const items = extractItems(fallbackData, ["foods", "items", "data"]);
        return { items, source: "api" };
      } catch (innerError) {
        if (!innerError.status || innerError.status === 404) {
          const cap = maxPrice !== undefined && maxPrice !== "" ? Number(maxPrice) : Infinity;
          const items = DEMO_FOODS.filter((food) => {
            const withinPrice = Number.isFinite(cap) ? Number(food.price) <= cap : true;
            const matchesCuisine = !cuisine || cuisine === "All" || food.cuisine === cuisine;
            const matchesDiet = !dietaryType || dietaryType === "all" || food.dietaryType === dietaryType;
            return withinPrice && matchesCuisine && matchesDiet;
          });
          return { items, source: "demo" };
        }
        throw innerError;
      }
    }
    throw error;
  }
}

/**
 * Fetch restaurants from Developer 2's GET /api/restaurants endpoint.
 * Falls back to clearly marked demonstration data when backend endpoint is unavailable.
 */
export async function getRestaurants(filters = {}) {
  try {
    const data = await apiRequest(`/restaurants${buildQuery(filters)}`);
    const items = extractItems(data, ["restaurants", "items", "data"]);
    return { items, source: "api" };
  } catch (error) {
    if (!error.status || error.status === 404) {
      return { items: DEMO_RESTAURANTS, source: "demo" };
    }
    throw error;
  }
}

/**
 * Fetch timetable break recommendations from Developer 2 + 3's GET /api/timetable/recommendations endpoint.
 * Does not fabricate timetable backend logic; uses clearly marked demo data when unavailable.
 */
export async function getTimetableRecommendations() {
  try {
    const data = await apiRequest("/timetable/recommendations");
    return { timetable: data, source: "api" };
  } catch (error) {
    if (!error.status || error.status === 404 || error.status === 401) {
      return { timetable: DEMO_TIMETABLE, source: "demo" };
    }
    throw error;
  }
}

/**
 * Check whether the backend exposes an agreed Swiggy MCP proxy endpoint.
 * Never invents MCP tool names, credentials, or fabricated MCP responses.
 */
export async function checkSwiggyMcpStatus() {
  try {
    const data = await apiRequest("/mcp/status");
    return {
      available: Boolean(data?.available ?? data?.connected ?? true),
      details: data,
      source: "api"
    };
  } catch {
    return {
      available: false,
      details: null,
      source: "fallback"
    };
  }
}
