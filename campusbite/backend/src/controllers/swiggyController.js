import { asyncHandler } from "../middleware/errorMiddleware.js";
import { ApiError } from "../utils/apiError.js";
import {
  disconnectSwiggyAccount,
  getCampusPartnerInsights,
  getLocalSwiggyFallback,
  getSwiggyAddressesForStudent,
  getSwiggyIntegrationStatus,
  handleSwiggyOAuthCallback,
  searchSwiggyRestaurantsForStudent,
  startSwiggyOAuth
} from "../services/swiggyService.js";

function parseOptionalPositiveInt(value, fieldName, max) {
  if (value === undefined || value === "") return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || (max && parsed > max)) {
    throw new ApiError(
      400,
      max
        ? `Query parameter '${fieldName}' must be an integer between 1 and ${max}.`
        : `Query parameter '${fieldName}' must be a positive integer.`
    );
  }
  return parsed;
}

export const swiggyStatus = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    integration: getSwiggyIntegrationStatus(req.user?.id || null)
  });
});

export const swiggyAuthStart = asyncHandler(async (req, res) => {
  const oauthStart = await startSwiggyOAuth(req.user?.id);
  res.json({
    success: true,
    ...oauthStart
  });
});

export const swiggyAuthCallback = asyncHandler(async (req, res) => {
  const wantsJson =
    req.query.format === "json" ||
    (req.headers.accept && !req.headers.accept.includes("text/html"));

  const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").split(",")[0].trim();

  let result;
  try {
    result = await handleSwiggyOAuthCallback({
      code: req.query.code,
      state: req.query.state,
      error: req.query.error,
      errorDescription: req.query.error_description
    });
  } catch (error) {
    if (wantsJson) {
      throw error;
    }

    const safeErrorCode =
      typeof error?.code === "string" && /^[A-Z0-9_]+$/.test(error.code)
        ? error.code
        : "SWIGGY_OAUTH_CALLBACK_FAILED";

    const redirectTarget = new URL("/discover", clientUrl);
    redirectTarget.searchParams.set("swiggy", "error");
    redirectTarget.searchParams.set("code", safeErrorCode);
    return res.redirect(302, redirectTarget.toString());
  }

  if (wantsJson) {
    return res.json({
      success: true,
      message: "Swiggy account connected for live MCP restaurant search.",
      ...result
    });
  }

  const redirectTarget = new URL("/discover", clientUrl);
  redirectTarget.searchParams.set("swiggy", "connected");
  return res.redirect(302, redirectTarget.toString());
});

export const swiggyAuthDisconnect = asyncHandler(async (req, res) => {
  const result = disconnectSwiggyAccount(req.user?.id);
  res.json({
    success: true,
    message: "Swiggy account disconnected.",
    ...result
  });
});

export const swiggyAddresses = asyncHandler(async (req, res) => {
  const page = parseOptionalPositiveInt(req.query.page, "page");
  const pageSize = parseOptionalPositiveInt(req.query.pageSize, "pageSize", 10);

  const result = await getSwiggyAddressesForStudent(req.user?.id, {
    page,
    pageSize
  });

  res.json({
    success: true,
    source: "swiggy-mcp",
    liveSwiggyData: true,
    ...result
  });
});

export const swiggySearchRestaurants = asyncHandler(async (req, res) => {
  const result = await searchSwiggyRestaurantsForStudent(req.user?.id, {
    query: req.query.query,
    addressId: req.query.addressId,
    latitude: req.query.latitude,
    longitude: req.query.longitude
  });

  res.json({
    success: true,
    count: result.restaurants.length,
    ...result
  });
});

export const swiggyFallbackDiscovery = asyncHandler(async (req, res) => {
  const campus = req.query.campus ? String(req.query.campus).trim() : "SR University";
  const cuisine = req.query.cuisine ? String(req.query.cuisine).trim() : undefined;

  let maxPrice;
  if (req.query.maxPrice !== undefined && String(req.query.maxPrice).trim() !== "") {
    maxPrice = Number(req.query.maxPrice);
    if (!Number.isFinite(maxPrice) || maxPrice < 0) {
      throw new ApiError(400, "Query parameter 'maxPrice' must be a non-negative number.");
    }
  }

  const status = getSwiggyIntegrationStatus(req.user?.id || null);
  const fallback = await getLocalSwiggyFallback({ campus, cuisine, maxPrice });

  res.json({
    success: true,
    integrationStatus: status.mode,
    ...fallback
  });
});

export const swiggyPartnerInsights = asyncHandler(async (req, res) => {
  const campus = req.query.campus ? String(req.query.campus).trim() : "SR University";
  const insights = await getCampusPartnerInsights({ campus });

  res.json({
    success: true,
    ...insights
  });
});
