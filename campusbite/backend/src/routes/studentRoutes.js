import { Router } from "express";
import { getMyProfile, updateMyProfile } from "../controllers/studentController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

router.get("/me", requireAuth, getMyProfile);
router.put("/me", requireAuth, updateMyProfile);
router.patch("/me", requireAuth, updateMyProfile);

export default router;
