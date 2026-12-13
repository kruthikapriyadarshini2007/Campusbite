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

/**
 * Fetch food items from Developer 2's GET /api/food endpoint.
 * Falls back to clearly marked demonstration data when backend endpoint is unavailable.
 */
export async function getFoods(filters = {}) {
  try {
    const data = await apiRequest(`/food${buildQuery(filters)}`);
    const items = Array.isArray(data) ? data : data.foods || data.items || [];
    return { items, source: "api" };
  } catch (error) {
    if (!error.status || error.status === 404) {
      return { items: DEMO_FOODS, source: "demo" };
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
    const items = Array.isArray(data) ? data : data.restaurants || data.items || [];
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
