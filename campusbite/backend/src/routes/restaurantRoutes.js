import { Router } from "express";
import {
  createRestaurant,
  getRestaurantById,
  listRestaurants
} from "../controllers/restaurantController.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";

const router = Router();

router.get("/", listRestaurants);
router.get("/:id", getRestaurantById);
router.post("/", requireAuth, requireRole("restaurant_owner", "admin"), createRestaurant);

export default router;
