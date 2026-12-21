const OAUTH_ERROR_MESSAGES = {
  SWIGGY_OAUTH_DENIED: "Swiggy authorization was cancelled. Connect again anytime to search live Swiggy restaurants.",
  SWIGGY_OAUTH_STATE_INVALID: "Swiggy sign-in could not be verified (invalid state). Please try connecting again.",
  SWIGGY_OAUTH_STATE_EXPIRED: "Your Swiggy sign-in session timed out. Please restart connecting your Swiggy account.",
  SWIGGY_OAUTH_MISSING_PARAMS: "Swiggy OAuth callback did not return all required parameters. Please retry connecting.",
  SWIGGY_OAUTH_TOKEN_EXCHANGE_FAILED: "Could not complete Swiggy OAuth token exchange. Please try reconnecting.",
  SWIGGY_OAUTH_PROVIDER_ERROR: "Swiggy OAuth returned an authorization error. Please try again.",
  SWIGGY_OAUTH_CALLBACK_FAILED: "Swiggy account connection failed during callback. Please try again."
};

function normalizeSwiggyRating(value) {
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
 * Distinguish expired/missing Swiggy OAuth sessions (SWIGGY_AUTH_REQUIRED) from
 * CampusBite JWT 401 errors and general API/network failures.
 */
export function classifySwiggyError(error) {
  const code = error?.code || error?.data?.code;
  const status = error?.status;
  const message =
    error?.message || "Could not communicate with the Swiggy integration endpoint.";

  if (code === "SWIGGY_AUTH_REQUIRED") {
    return {
      kind: "swiggy_auth_required",
      message:
        error?.message ||
        "Your Swiggy authorization is missing or expired. Reconnect your Swiggy account to continue."
    };
  }

  if (status === 401) {
    return {
      kind: "campusbite_auth_required",
      message:
        error?.message ||
        "Your CampusBite session has expired. Please log in again."
    };
  }

  return {
    kind: "api_error",
    message
  };
}

/**
 * Parse OAuth callback feedback parameters (?swiggy=connected or ?swiggy=error&code=...)
 * placed on /discover by GET /api/integrations/swiggy/callback.
 */
export function parseSwiggyOAuthCallbackParams(searchParams) {
  if (!searchParams || typeof searchParams.get !== "function") {
    return null;
  }

  const swiggyParam = (searchParams.get("swiggy") || "").trim().toLowerCase();
  if (!swiggyParam) {
    return null;
  }

  if (swiggyParam === "connected") {
    return {
      status: "connected",
      type: "success",
      message: "Swiggy account connected for live MCP restaurant search."
    };
  }

  if (swiggyParam === "error") {
    const code = (searchParams.get("code") || "SWIGGY_OAUTH_CALLBACK_FAILED").trim();
    return {
      status: "error",
      code,
      type: "error",
      message:
        OAUTH_ERROR_MESSAGES[code] ||
        `Swiggy connection failed (${code}). Please try reconnecting.`
    };
  }

  return null;
}

/**
 * Validate an OAuth authorizeUrl returned by GET /api/integrations/swiggy/auth/start
 * before redirecting the browser.
 */
export function isSafeAuthorizeRedirectUrl(url) {
  if (typeof url !== "string" || !url.trim()) {
    return false;
  }
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Validate user-supplied latitude/longitude pairs without inventing coordinates.
 */
export function parseValidCoordinates(latRaw, lngRaw) {
  const latStr = latRaw !== undefined && latRaw !== null ? String(latRaw).trim() : "";
  const lngStr = lngRaw !== undefined && lngRaw !== null ? String(lngRaw).trim() : "";

  if (!latStr && !lngStr) {
    return { empty: true, valid: false, coordinates: null, error: "" };
  }
  if (!latStr || !lngStr) {
    return {
      empty: false,
      valid: false,
      coordinates: null,
      error: "Both latitude and longitude are required when searching by coordinates."
    };
  }

  const latitude = Number(latStr);
  const longitude = Number(lngStr);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return {
      empty: false,
      valid: false,
      coordinates: null,
      error: "Latitude and longitude must be valid finite numbers."
    };
  }
  if (
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return {
      empty: false,
      valid: false,
      coordinates: null,
      error: "Latitude must be between -90 and 90, and longitude between -180 and 180."
    };
  }

  return {
    empty: false,
    valid: true,
    coordinates: { latitude, longitude },
    error: ""
  };
}

/**
 * Resolve default saved Swiggy address ID from GET /api/integrations/swiggy/addresses.
 */
export function resolveDefaultSwiggyAddressId(addressData) {
  const defaultId = addressData?.resolution?.defaultAddressId;
  if (typeof defaultId === "string" && defaultId.trim()) {
    return defaultId.trim();
  }
  const firstId = addressData?.addresses?.[0]?.id;
  return typeof firstId === "string" && firstId.trim() ? firstId.trim() : "";
}

/**
 * Format a saved Swiggy address cleanly for dropdown options and hints.
 */
export function formatSwiggyAddressLabel(address) {
  if (!address || typeof address !== "object") {
    return "Saved Swiggy Address";
  }
  const label = typeof address.label === "string" ? address.label.trim() : "";
  const line =
    (typeof address.addressLine === "string" && address.addressLine.trim()) ||
    (typeof address.address === "string" && address.address.trim()) ||
    (typeof address.formattedAddress === "string" && address.formattedAddress.trim()) ||
    "";

  if (label && line) return `${label} — ${line}`;
  return label || line || String(address.id || "Saved Swiggy Address");
}

/**
 * Return the first trimmed non-empty string among candidate values.
 */
function pickNonEmptyString(...candidates) {
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }
  return null;
}

/**
 * Normalize a genuine live Swiggy restaurant object for RestaurantCard / DetailModal.
 * Keeps delivery time strictly separate from actual price range metadata.
 */
export function normalizeLiveSwiggyRestaurant(restaurant = {}) {
  const cuisines = Array.isArray(restaurant.cuisines)
    ? restaurant.cuisines
    : restaurant.cuisine
      ? [restaurant.cuisine]
      : [];

  const deliveryTime = pickNonEmptyString(
    restaurant.deliveryTime,
    restaurant.slaString,
    restaurant.sla?.slaString
  );

  const avgPriceFallback =
    Number.isFinite(Number(restaurant.avgPrice)) && Number(restaurant.avgPrice) > 0
      ? `Avg ₹${Number(restaurant.avgPrice)} per meal`
      : null;

  const priceInfo =
    pickNonEmptyString(
      restaurant.costForTwo,
      restaurant.costForTwoMessage,
      restaurant.priceInfo
    ) || avgPriceFallback;

  return {
    ...restaurant,
    _id: restaurant._id || restaurant.id,
    cuisines,
    rating: normalizeSwiggyRating(restaurant.avgRating ?? restaurant.rating),
    deliveryTime,
    priceInfo,
    address:
      restaurant.address ||
      restaurant.areaName ||
      restaurant.locality ||
      undefined,
    isLiveSwiggy: true,
    isDemoData: false
  };
}

/**
 * Resolve related menu dishes for a restaurant detail modal without leaking
 * unrelated local CampusBite database/demo dishes onto live Swiggy restaurants.
 */
export function getRelatedFoodsForRestaurantModal(restaurant, candidateFoods = []) {
  if (!restaurant || typeof restaurant !== "object") {
    return [];
  }

  const targetId = restaurant._id || restaurant.id || null;

  if (restaurant.isLiveSwiggy) {
    const embeddedMenu =
      (Array.isArray(restaurant.menuItems) && restaurant.menuItems) ||
      (Array.isArray(restaurant.dishes) && restaurant.dishes) ||
      (Array.isArray(restaurant.foods) && restaurant.foods) ||
      [];
    if (embeddedMenu.length > 0) {
      return embeddedMenu;
    }

    if (!targetId || !Array.isArray(candidateFoods)) {
      return [];
    }

    return candidateFoods.filter((food) => {
      if (!food?.isLiveSwiggy) return false;
      const restId =
        food.restaurantId ||
        (typeof food.restaurant === "object"
          ? food.restaurant?._id || food.restaurant?.id
          : null);
      return Boolean(restId && String(restId) === String(targetId));
    });
  }

  if (!Array.isArray(candidateFoods)) {
    return [];
  }

  const targetName = String(restaurant.name || "").trim().toLowerCase();
  return candidateFoods.filter((food) => {
    if (food?.isLiveSwiggy) return false;
    const restId =
      typeof food?.restaurant === "object" ? food.restaurant?._id : null;
    const restName = String(
      (typeof food?.restaurant === "object" ? food.restaurant?.name : food?.restaurant) ||
        food?.restaurantName ||
        ""
    )
      .trim()
      .toLowerCase();
    return Boolean(
      (targetId && restId && String(restId) === String(targetId)) ||
        (targetName && restName && restName === targetName)
    );
  });
}

/**
 * Accept live Swiggy restaurant results ONLY when the backend explicitly confirms
 * source: "swiggy-mcp" and liveSwiggyData: true.
 */
export function validateLiveSwiggySearchPayload(response) {
  const isVerifiedLive =
    response?.source === "swiggy-mcp" &&
    response?.liveSwiggyData === true &&
    Array.isArray(response?.restaurants);

  if (!isVerifiedLive) {
    return {
      isLive: false,
      restaurants: [],
      addressId: null,
      query: ""
    };
  }

  return {
    isLive: true,
    restaurants: response.restaurants.map(normalizeLiveSwiggyRestaurant),
    addressId: response.addressId || null,
    query: response.query || ""
  };
}

/**
 * Derive an explicit connection state for the Live Swiggy Restaurants section.
 */
export function deriveSwiggyConnectionState({
  isAuthenticated,
  isLoadingStatus,
  isConnecting,
  statusError,
  swiggyAuthExpired,
  mcpStatus
}) {
  if (isConnecting) {
    return "connecting";
  }
  if (!isAuthenticated) {
    return "disconnected";
  }
  if (isLoadingStatus) {
    return "loading";
  }
  if (swiggyAuthExpired) {
    return "expired";
  }
  if (statusError) {
    return "error";
  }
  if (mcpStatus?.details?.connectedForUser || mcpStatus?.available) {
    return "connected";
  }
  return "disconnected";
}
