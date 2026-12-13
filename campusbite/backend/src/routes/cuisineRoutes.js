import { Router } from "express";
import {
  createCuisineRequest,
  getCuisineRequestById,
  listCuisineRequests
} from "../controllers/cuisineController.js";
import { getDemandAnalytics } from "../controllers/demandController.js";
import voteRoutes from "./voteRoutes.js";

const router = Router();

// Public read routes
router.get("/", listCuisineRequests);
// Keep static route before parameterized /:id route.
router.get("/analytics/summary", getDemandAnalytics);
router.get("/:id", getCuisineRequestById);

// Protected create routes (Member 2 will attach JWT authMiddleware to populate req.user).
router.post("/", createCuisineRequest);
router.post("/request", createCuisineRequest);

// Voting routes: POST and DELETE /api/cuisines/:id/vote
router.use("/:id/vote", voteRoutes);

export default router;
