import { Router } from "express";
import {
  createGroup,
  getGroupById,
  getGroupSuggestions,
  joinGroup,
  joinGroupById,
  listMyGroups,
  updateGroupPreferences
} from "../controllers/groupController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

router.use(requireAuth);

router.get("/", listMyGroups);
router.post("/", createGroup);
router.post("/join", joinGroup);
router.get("/:id", getGroupById);
router.post("/:id/join", joinGroupById);
router.put("/:id/preferences", updateGroupPreferences);
router.get("/:id/suggestions", getGroupSuggestions);

export default router;
