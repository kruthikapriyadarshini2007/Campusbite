import { Router } from "express";
import { addVote, removeVote } from "../controllers/voteController.js";

// mergeParams preserves :id from the parent /api/cuisines/:id/vote mount path.
const router = Router({ mergeParams: true });

// Protected voting routes (Member 2 will attach JWT authMiddleware to populate req.user).
router.post("/", addVote);
router.delete("/", removeVote);

export default router;

