import { Router } from "express";
import { optionalAuth, requireAuth } from "../middleware/authMiddleware.js";
import {
  swiggyAddresses,
  swiggyAuthCallback,
  swiggyAuthDisconnect,
  swiggyAuthStart,
  swiggyFallbackDiscovery,
  swiggyPartnerInsights,
  swiggySearchRestaurants,
  swiggyStatus
} from "../controllers/swiggyController.js";

const router = Router();

router.get("/status", optionalAuth, swiggyStatus);
router.get("/fallback", optionalAuth, swiggyFallbackDiscovery);
router.get("/partner-insights", swiggyPartnerInsights);

// OAuth 2.1 + PKCE and live Swiggy Food MCP discovery routes
router.get("/auth/start", requireAuth, swiggyAuthStart);
router.get("/callback", swiggyAuthCallback);
router.post("/auth/disconnect", requireAuth, swiggyAuthDisconnect);
router.get("/addresses", requireAuth, swiggyAddresses);
router.get("/restaurants/search", requireAuth, swiggySearchRestaurants);

export default router;
