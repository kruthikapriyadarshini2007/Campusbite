import bcrypt from "bcryptjs";
import Student from "../models/Student.js";
import { ApiError } from "../utils/apiError.js";
import { signAuthToken } from "../utils/jwt.js";
import { asyncHandler } from "../middleware/errorMiddleware.js";
import { parseNonNegativeNumber, sanitizeStringArray } from "../utils/validators.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DIETARY_ENUM = ["vegetarian", "non-vegetarian", "vegan", "no-preference"];

export const signup = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    password,
    college,
    campus,
    preferredCuisines,
    dietaryPreference,
    usualBudget
  } = req.body || {};

  if (!name || typeof name !== "string" || !name.trim()) {
    throw new ApiError(400, "Student name is required.");
  }
  if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
    throw new ApiError(400, "A valid email address is required.");
  }
  if (!password || typeof password !== "string" || password.length < 6) {
    throw new ApiError(400, "Password must be at least 6 characters long.");
  }

  if (dietaryPreference !== undefined && !DIETARY_ENUM.includes(dietaryPreference)) {
    throw new ApiError(
      400,
      `dietaryPreference must be one of: ${DIETARY_ENUM.join(", ")}.`
    );
  }

  const parsedBudget =
    usualBudget !== undefined ? parseNonNegativeNumber(usualBudget, "usualBudget") : undefined;
  const cuisines = sanitizeStringArray(preferredCuisines, "preferredCuisines");

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await Student.findOne({ email: normalizedEmail });
  if (existing) {
    throw new ApiError(409, "An account with this email already exists.");
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const student = await Student.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: "student",
    college: college?.trim() || "SR University",
    campus: campus?.trim() || "SR University",
    preferredCuisines: cuisines || [],
    dietaryPreference: dietaryPreference || "no-preference",
    usualBudget: parsedBudget
  });

  const token = signAuthToken(student);

  res.status(201).json({
    success: true,
    message: "Student registered successfully.",
    token,
    student: student.toJSON()
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};

  if (!email || typeof email !== "string" || !password || typeof password !== "string") {
    throw new ApiError(400, "Email and password are required.");
  }

  const normalizedEmail = email.trim().toLowerCase();
  const student = await Student.findOne({ email: normalizedEmail }).select("+passwordHash");
  if (!student || !student.passwordHash) {
    throw new ApiError(401, "Invalid email or password.");
  }

  const isPasswordValid = await bcrypt.compare(password, student.passwordHash);
  if (!isPasswordValid) {
    throw new ApiError(401, "Invalid email or password.");
  }

  const token = signAuthToken(student);

  res.json({
    success: true,
    message: "Login successful.",
    token,
    student: student.toJSON()
  });
});

export const getMe = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    student: req.student.toJSON()
  });
});
