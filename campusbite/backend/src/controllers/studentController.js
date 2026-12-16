import Student from "../models/Student.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../middleware/errorMiddleware.js";
import { parseNonNegativeNumber, sanitizeStringArray } from "../utils/validators.js";

const DIETARY_ENUM = ["vegetarian", "non-vegetarian", "vegan", "no-preference"];

export const getMyProfile = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    student: req.student.toJSON()
  });
});

export const updateMyProfile = asyncHandler(async (req, res) => {
  const allowedUpdates = {};

  if (req.body.name !== undefined) {
    if (typeof req.body.name !== "string" || !req.body.name.trim()) {
      throw new ApiError(400, "name must be a non-empty string.");
    }
    allowedUpdates.name = req.body.name.trim();
  }

  if (req.body.college !== undefined) {
    if (typeof req.body.college !== "string" || !req.body.college.trim()) {
      throw new ApiError(400, "college must be a non-empty string.");
    }
    allowedUpdates.college = req.body.college.trim();
  }

  if (req.body.campus !== undefined) {
    if (typeof req.body.campus !== "string" || !req.body.campus.trim()) {
      throw new ApiError(400, "campus must be a non-empty string.");
    }
    allowedUpdates.campus = req.body.campus.trim();
  }

  if (req.body.preferredCuisines !== undefined) {
    allowedUpdates.preferredCuisines = sanitizeStringArray(
      req.body.preferredCuisines,
      "preferredCuisines"
    );
  }

  if (req.body.dietaryPreference !== undefined) {
    if (!DIETARY_ENUM.includes(req.body.dietaryPreference)) {
      throw new ApiError(
        400,
        `dietaryPreference must be one of: ${DIETARY_ENUM.join(", ")}.`
      );
    }
    allowedUpdates.dietaryPreference = req.body.dietaryPreference;
  }

  if (req.body.usualBudget !== undefined) {
    allowedUpdates.usualBudget = parseNonNegativeNumber(req.body.usualBudget, "usualBudget");
  }

  const updated = await Student.findByIdAndUpdate(
    req.student._id,
    { $set: allowedUpdates },
    { new: true, runValidators: true }
  ).select("-passwordHash");

  if (!updated) {
    throw new ApiError(404, "Student profile not found.");
  }

  res.json({
    success: true,
    message: "Profile updated successfully.",
    student: updated.toJSON()
  });
});
