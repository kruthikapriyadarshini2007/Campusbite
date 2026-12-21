import idliSambarImg from "../assets/idli-sambar.jpg";
import masalaDosaImg from "../assets/masala-dosa.jpg";
import paneerBowlImg from "../assets/paneer-bowl.jpg";
import quinoaChickpeaBowlImg from "../assets/quinoa-chickpea-bowl.jpg";
import vegBurgerFriesImg from "../assets/veg-burger-fries.jpg";
import vegHakkaNoodlesImg from "../assets/veg-hakka-noodles.jpg";
import {
  DEMO_FOODS,
  DEMO_RESTAURANTS,
  DEMO_TIMETABLE
} from "../data/demoCampusData.js";
import { CUISINE_OPTIONS } from "./profileService.js";
import {
  apiRequest,
  disconnectSwiggyAccount,
  getSwiggyAddresses,
  getSwiggyPartnerInsights,
  getSwiggyStatus,
  searchSwiggyRestaurants,
  startSwiggyOAuth
} from "./api.js";
import { validateLiveSwiggySearchPayload } from "../utils/swiggyHelpers.js";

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

const VERIFIED_FOOD_PHOTOS = {
  "masala dosa": masalaDosaImg,
  "idli sambar plate": idliSambarImg,
  "veg hakka noodles": vegHakkaNoodlesImg
};

function matchFoodPhoto(food) {
  const explicitImage =
    typeof food?.image === "string" ? food.image.trim() : food?.image || "";
  if (explicitImage) return explicitImage;

  const explicitUrl =
    typeof food?.imageUrl === "string" ? food.imageUrl.trim() : "";
  if (explicitUrl) return explicitUrl;

  const normalizedName = String(food?.name || "").trim().toLowerCase();
  return VERIFIED_FOOD_PHOTOS[normalizedName] || null;
}

export function parseValidRating(value) {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    (typeof value === "string" && value.trim() === "")
  ) {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || num > 5) {
    return null;
  }
  return num;
}

/**
 * Resolve rating metadata for a food item without inventing dish ratings:
 * - Uses food.rating only when an explicit valid food rating exists (e.g., demo items).
 * - Otherwise uses restaurant.rating only when populated on food.restaurant (or normalized restaurantRating).
 */
export function getFoodRatingInfo(food) {
  const dishRating = parseValidRating(food?.rating);
  if (dishRating !== null) {
    return { value: dishRating, isRestaurantRating: false };
  }

  const populatedRestaurantRating =
    food?.restaurant && typeof food.restaurant === "object"
      ? parseValidRating(food.restaurant.rating)
      : null;
  const restaurantRating = populatedRestaurantRating ?? parseValidRating(food?.restaurantRating);

  if (restaurantRating !== null) {
    return { value: restaurantRating, isRestaurantRating: true };
  }

  return null;
}

export function compareFoodsByRatingDesc(a, b) {
  const aRating = getFoodRatingInfo(a)?.value ?? null;
  const bRating = getFoodRatingInfo(b)?.value ?? null;

  if (aRating === null && bRating === null) return 0;
  if (aRating === null) return 1;
  if (bRating === null) return -1;
  return bRating - aRating;
}

function normalizeFoodItem(food) {
  const dishRating = parseValidRating(food?.rating);
  const restaurantRating =
    food?.restaurant && typeof food.restaurant === "object"
      ? parseValidRating(food.restaurant.rating)
      : null;

  return {
    ...food,
    rating: dishRating,
    restaurantRating,
    image: matchFoodPhoto(food),
    prepTimeMinutes: food.prepTimeMinutes ?? food.preparationTimeMins ?? null
  };
}

function normalizeRestaurantItem(restaurant) {
  let fallbackImage = restaurant.image || restaurant.imageUrl || null;
  if (!fallbackImage) {
    const cuisines = (restaurant.cuisines || []).join(" ").toLowerCase();
    if (cuisines.includes("south indian")) fallbackImage = masalaDosaImg;
    else if (cuisines.includes("chinese")) fallbackImage = vegHakkaNoodlesImg;
    else if (cuisines.includes("north indian") || cuisines.includes("biryani")) fallbackImage = paneerBowlImg;
    else if (cuisines.includes("fast food")) fallbackImage = vegBurgerFriesImg;
    else fallbackImage = quinoaChickpeaBowlImg;
  }

  return {
    ...restaurant,
    rating: parseValidRating(restaurant?.rating),
    image: fallbackImage,
    priceInfo: restaurant.priceInfo || restaurant.location || restaurant.address || null
  };
}

/**
 * Derive available cuisine list dynamically from live foods/restaurants plus core defaults.
 */
export function buildAvailableCuisines(foods = [], restaurants = []) {
  const seen = new Set(CUISINE_OPTIONS);
  const combined = [...CUISINE_OPTIONS];

  foods.forEach((food) => {
    const c = food?.cuisine?.trim();
    if (c && !seen.has(c)) {
      seen.add(c);
      combined.push(c);
    }
  });

  restaurants.forEach((rest) => {
    (rest?.cuisines || []).forEach((raw) => {
      const c = raw?.trim();
      if (c && !seen.has(c)) {
        seen.add(c);
        combined.push(c);
      }
    });
  });

  return combined;
}

function buildPaginationMeta(data, itemsCount, fallbackPage = 1, fallbackLimit = 100) {
  const page = Number.isInteger(Number(data?.page)) && Number(data.page) >= 1
    ? Number(data.page)
    : fallbackPage;
  const limit = Number.isInteger(Number(data?.limit)) && Number(data.limit) >= 1
    ? Number(data.limit)
    : fallbackLimit;
  const total = Number.isFinite(Number(data?.total))
    ? Number(data.total)
    : itemsCount;
  const totalPages = Number.isInteger(Number(data?.totalPages)) && Number(data.totalPages) >= 1
    ? Number(data.totalPages)
    : 1;

  return {
    total,
    page,
    totalPages,
    limit,
    hasMore: page < totalPages
  };
}

/**
 * Fetch food items from Developer 2's GET /api/food endpoint.
 * Falls back to clearly marked demonstration data only when backend is unreachable or 404.
 */
export async function getFoods(filters = {}, requestOptions = {}) {
  const limit = filters.limit ?? 100;
  const page = filters.page ?? 1;
  const { signal } = requestOptions;

  try {
    const data = await apiRequest(
      `/food${buildQuery({ limit, page, ...filters })}`,
      signal ? { signal } : {}
    );
    const items = extractItems(data, ["foods", "items", "data"]).map(normalizeFoodItem);
    return {
      items,
      source: "api",
      pagination: buildPaginationMeta(data, items.length, page, limit)
    };
  } catch (error) {
    if (error?.name === "AbortError") {
      throw error;
    }
    if (!error.status || error.status === 404) {
      return {
        items: DEMO_FOODS,
        source: "demo",
        pagination: {
          total: DEMO_FOODS.length,
          page: 1,
          totalPages: 1,
          limit,
          hasMore: false
        }
      };
    }
    throw error;
  }
}

/**
 * Fetch budget-filtered food items via Developer 2's GET /api/food endpoint.
 * Maps vegetarian filter to backend `veg=true` so both vegetarian and vegan items match.
 */
export async function getFoodsByBudget({
  minPrice,
  maxPrice,
  cuisine,
  dietaryType,
  page = 1,
  signal
} = {}) {
  const limit = 100;
  const params = { limit, page };
  if (minPrice !== undefined && minPrice !== null && minPrice !== "") params.minPrice = minPrice;
  if (maxPrice !== undefined && maxPrice !== null && maxPrice !== "") params.maxPrice = maxPrice;
  if (cuisine && cuisine !== "All") params.cuisine = cuisine;
  if (dietaryType === "vegetarian") {
    params.veg = "true";
  } else if (dietaryType && dietaryType !== "all") {
    params.dietaryType = dietaryType;
  }

  try {
    const data = await apiRequest(
      `/food${buildQuery(params)}`,
      signal ? { signal } : {}
    );
    const items = extractItems(data, ["foods", "items", "data"]).map(normalizeFoodItem);
    return {
      items,
      source: "api",
      pagination: buildPaginationMeta(data, items.length, page, limit)
    };
  } catch (error) {
    if (error?.name === "AbortError") {
      throw error;
    }
    if (!error.status || error.status === 404) {
      const floor = minPrice !== undefined && minPrice !== "" ? Number(minPrice) : -Infinity;
      const cap = maxPrice !== undefined && maxPrice !== "" ? Number(maxPrice) : Infinity;
      const items = DEMO_FOODS.filter((food) => {
        const price = Number(food.price);
        const withinFloor = Number.isFinite(floor) ? price >= floor : true;
        const withinCap = Number.isFinite(cap) ? price <= cap : true;
        const matchesCuisine = !cuisine || cuisine === "All" || food.cuisine === cuisine;
        const matchesDiet =
          !dietaryType ||
          dietaryType === "all" ||
          (dietaryType === "vegetarian"
            ? food.dietaryType === "vegetarian" || food.dietaryType === "vegan"
            : food.dietaryType === dietaryType);
        return withinFloor && withinCap && matchesCuisine && matchesDiet;
      });
      return {
        items,
        source: "demo",
        pagination: {
          total: items.length,
          page: 1,
          totalPages: 1,
          limit,
          hasMore: false
        }
      };
    }
    throw error;
  }
}

/**
 * Fetch restaurants from Developer 2's GET /api/restaurants endpoint.
 * Falls back to clearly marked demonstration data only when backend is unreachable or 404.
 */
export async function getRestaurants(filters = {}, requestOptions = {}) {
  const limit = filters.limit ?? 100;
  const page = filters.page ?? 1;
  const { signal } = requestOptions;

  try {
    const data = await apiRequest(
      `/restaurants${buildQuery({ limit, page, ...filters })}`,
      signal ? { signal } : {}
    );
    const items = extractItems(data, ["restaurants", "items", "data"]).map(normalizeRestaurantItem);
    return {
      items,
      source: "api",
      pagination: buildPaginationMeta(data, items.length, page, limit)
    };
  } catch (error) {
    if (error?.name === "AbortError") {
      throw error;
    }
    if (!error.status || error.status === 404) {
      return {
        items: DEMO_RESTAURANTS,
        source: "demo",
        pagination: {
          total: DEMO_RESTAURANTS.length,
          page: 1,
          totalPages: 1,
          limit,
          hasMore: false
        }
      };
    }
    throw error;
  }
}

/**
 * Load local CampusBite food and restaurant sections independently via Promise.allSettled
 * so one endpoint failing does not discard the other or block Swiggy MCP status.
 */
export async function loadDiscoveryCatalog({
  page = 1,
  signal,
  foodsFetcher = getFoods,
  restaurantsFetcher = getRestaurants
} = {}) {
  const requestOpts = signal ? { signal } : {};
  const [foodsResult, restResult] = await Promise.allSettled([
    foodsFetcher({ page }, requestOpts),
    restaurantsFetcher({ page }, requestOpts)
  ]);

  const foodsAborted =
    foodsResult.status === "rejected" && foodsResult.reason?.name === "AbortError";
  const restAborted =
    restResult.status === "rejected" && restResult.reason?.name === "AbortError";

  if (foodsAborted || restAborted) {
    throw foodsAborted ? foodsResult.reason : restResult.reason;
  }

  const foodsRes = foodsResult.status === "fulfilled" ? foodsResult.value : null;
  const restRes = restResult.status === "fulfilled" ? restResult.value : null;
  const foodsError =
    foodsResult.status === "rejected"
      ? foodsResult.reason?.message || "Unable to load campus dishes."
      : "";
  const restaurantsError =
    restResult.status === "rejected"
      ? restResult.reason?.message || "Unable to load campus restaurants."
      : "";

  const errorMessage =
    foodsError && restaurantsError
      ? foodsError === restaurantsError
        ? foodsError
        : `${foodsError} ${restaurantsError}`
      : foodsError || restaurantsError;

  const sources = [foodsRes?.source, restRes?.source].filter(Boolean);
  const dataSource =
    sources.length === 0
      ? "error"
      : sources.every((source) => source === "api")
        ? "api"
        : "demo";

  return {
    foodsRes,
    restRes,
    foodsError,
    restaurantsError,
    errorMessage,
    dataSource
  };
}

/**
 * Return the demonstration timetable break preview directly while the backend
 * timetable recommendations endpoint is not implemented.
 */
export async function getTimetableRecommendations() {
  return { timetable: DEMO_TIMETABLE, source: "demo" };
}

/**
 * Check Swiggy MCP availability via GET /api/integrations/swiggy/status.
 */
export async function checkSwiggyMcpStatus(options = {}) {
  try {
    const data = await getSwiggyStatus(options);
    const integration = data?.integration || data;
    return {
      available: Boolean(integration?.liveAvailable),
      details: integration,
      source: "api",
      error: ""
    };
  } catch (error) {
    if (error?.name === "AbortError") {
      throw error;
    }
    return {
      available: false,
      details: null,
      source: "error",
      error: error?.message || "Unable to check Swiggy MCP connection status."
    };
  }
}

export async function beginSwiggyOAuth() {
  return startSwiggyOAuth();
}

export async function disconnectSwiggySession() {
  return disconnectSwiggyAccount();
}

export async function fetchSwiggyAddresses(options = {}) {
  return getSwiggyAddresses(options);
}

export async function searchLiveSwiggyRestaurants(params = {}) {
  const response = await searchSwiggyRestaurants(params);
  const validated = validateLiveSwiggySearchPayload(response);
  if (!validated.isLive) {
    throw new Error(
      "Live Swiggy restaurant verification failed: response did not confirm source 'swiggy-mcp' and liveSwiggyData: true."
    );
  }
  return validated;
}

export async function fetchSwiggyPartnerInsights(options = {}) {
  return getSwiggyPartnerInsights(options);
}
