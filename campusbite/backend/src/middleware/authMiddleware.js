import mongoose from "mongoose";
import Student from "../models/Student.js";
import { ApiError } from "../utils/apiError.js";
import { verifyAuthToken } from "../utils/jwt.js";
import { asyncHandler } from "./errorMiddleware.js";

function extractBearerToken(authHeader) {
  if (!authHeader || typeof authHeader !== "string") return null;
  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer") {
    return null;
  }
  return parts[1];
}

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    throw new ApiError(401, "Authentication required. Provide a Bearer token.");
  }

  const decoded = verifyAuthToken(token);
  if (!decoded?.sub || !mongoose.isValidObjectId(decoded.sub)) {
    throw new ApiError(401, "Invalid authentication token.");
  }

  const student = await Student.findById(decoded.sub).select("-passwordHash");
  if (!student) {
    throw new ApiError(401, "Authenticated student account no longer exists.");
  }

  req.student = student;
  req.user = {
    id: student._id.toString(),
    role: student.role || "student"
  };

  next();
});

export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    return next();
  }

  try {
    const decoded = verifyAuthToken(token);
    if (decoded?.sub && mongoose.isValidObjectId(decoded.sub)) {
      const student = await Student.findById(decoded.sub).select("-passwordHash");
      if (student) {
        req.student = student;
        req.user = {
          id: student._id.toString(),
          role: student.role || "student"
        };
      }
    }
  } catch {
    // Ignore invalid optional tokens so public endpoints remain accessible.
  }

  next();
});

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.student) {
      return next(new ApiError(401, "Authentication required."));
    }
    if (!allowedRoles.includes(req.student.role || "student")) {
      return next(new ApiError(403, "You do not have permission to perform this action."));
    }
    return next();
  };
}
