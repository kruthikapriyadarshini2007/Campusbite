import { Router } from "express";
import {
  createCuisineRequest,
  getCuisineRequestById,
  listCuisineRequests
} from "../controllers/cuisineController.js";
import { getDemandAnalytics } from "../controllers/demandController.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import voteRoutes from "./voteRoutes.js";

const router = Router();

// Public read routes
router.get("/", listCuisineRequests);
// Keep static routes before parameterized /:id route.
router.get("/requests", listCuisineRequests);
router.get("/analytics/summary", getDemandAnalytics);
router.get("/:id", getCuisineRequestById);

// Protected create routes (requireAuth populates req.user and req.student).
router.post("/", requireAuth, createCuisineRequest);
router.post("/request", requireAuth, createCuisineRequest);

// Voting routes: POST and DELETE /api/cuisines/:id/vote (protected in voteRoutes.js)
router.use("/:id/vote", voteRoutes);

export default router;
