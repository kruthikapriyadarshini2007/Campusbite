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
  const body = req.body || {};
  if (Object.keys(body).length === 0) {
    throw new ApiError(400, "Provide at least one profile field to update.");
  }

  const allowedUpdates = {};

  if (body.name !== undefined) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      throw new ApiError(400, "name must be a non-empty string.");
    }
    allowedUpdates.name = body.name.trim();
  }

  if (body.college !== undefined) {
    if (typeof body.college !== "string" || !body.college.trim()) {
      throw new ApiError(400, "college must be a non-empty string.");
    }
    allowedUpdates.college = body.college.trim();
  }

  if (body.campus !== undefined) {
    if (typeof body.campus !== "string" || !body.campus.trim()) {
      throw new ApiError(400, "campus must be a non-empty string.");
    }
    allowedUpdates.campus = body.campus.trim();
  }

  if (body.preferredCuisines !== undefined) {
    allowedUpdates.preferredCuisines = sanitizeStringArray(
      body.preferredCuisines,
      "preferredCuisines"
    );
  }

  if (body.dietaryPreference !== undefined) {
    if (!DIETARY_ENUM.includes(body.dietaryPreference)) {
      throw new ApiError(
        400,
        `dietaryPreference must be one of: ${DIETARY_ENUM.join(", ")}.`
      );
    }
    allowedUpdates.dietaryPreference = body.dietaryPreference;
  }

  if (body.usualBudget !== undefined) {
    allowedUpdates.usualBudget = parseNonNegativeNumber(body.usualBudget, "usualBudget");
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
