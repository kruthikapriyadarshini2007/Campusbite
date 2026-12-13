import { Router } from "express";
import {
  createCuisineRequest,
  listCuisineRequests,
  voteForCuisineRequest
} from "../controllers/cuisineController.js";
import { getDemandAnalytics } from "../controllers/demandController.js";

const router = Router();

router.get("/", listCuisineRequests);
router.post("/", createCuisineRequest);
router.post("/:id/vote", voteForCuisineRequest);
router.get("/analytics/summary", getDemandAnalytics);

export default router;
