import { Router } from "express";
import { getDemandAnalytics } from "../controllers/demandController.js";

const router = Router();

// Mounted at /api/demand in server.js -> GET /api/demand/analytics
router.get("/analytics", getDemandAnalytics);

export default router;

