import { Router } from "express";
import {
  createRestaurant,
  getRestaurantById,
  listRestaurants
} from "../controllers/restaurantController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

router.get("/", listRestaurants);
router.get("/:id", getRestaurantById);
router.post("/", requireAuth, createRestaurant);

export default router;
