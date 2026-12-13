import { Router } from "express";
import { createFood, getFoodById, listFoods } from "../controllers/foodController.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";

const router = Router();

router.get("/", listFoods);
router.get("/:id", getFoodById);
router.post("/", requireAuth, requireRole("restaurant_owner", "admin"), createFood);

export default router;
