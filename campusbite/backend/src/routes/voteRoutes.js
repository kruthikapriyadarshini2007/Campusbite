import { Router } from "express";
import { addVote, removeVote } from "../controllers/voteController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

// mergeParams preserves :id from the parent /api/cuisines/:id/vote mount path.
const router = Router({ mergeParams: true });

// Protected voting routes (requireAuth populates req.user and req.student).
router.post("/", requireAuth, addVote);
router.delete("/", requireAuth, removeVote);

export default router;

