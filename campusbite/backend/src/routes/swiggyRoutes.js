import { Router } from "express";
import {
  swiggyFallbackDiscovery,
  swiggyPartnerInsights,
  swiggyStatus
} from "../controllers/swiggyController.js";

const router = Router();

router.get("/status", swiggyStatus);
router.get("/fallback", swiggyFallbackDiscovery);
router.get("/partner-insights", swiggyPartnerInsights);

export default router;
