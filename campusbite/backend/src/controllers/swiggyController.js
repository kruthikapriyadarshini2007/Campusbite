import { asyncHandler } from "../middleware/errorMiddleware.js";
import { ApiError } from "../utils/apiError.js";
import {
  getCampusPartnerInsights,
  getLocalSwiggyFallback,
  getSwiggyIntegrationStatus
} from "../services/swiggyService.js";

export const swiggyStatus = asyncHandler(async (_req, res) => {
  res.json({
    success: true,
    integration: getSwiggyIntegrationStatus()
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

  const status = getSwiggyIntegrationStatus();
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
