import { Router } from "express";
import { createFood, getFoodById, listFoods } from "../controllers/foodController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

router.get("/", listFoods);
router.get("/:id", getFoodById);
router.post("/", requireAuth, createFood);

export default router;
