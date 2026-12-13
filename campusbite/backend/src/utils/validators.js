import mongoose from "mongoose";
import { ApiError } from "./apiError.js";

export function assertValidObjectId(value, fieldName = "id") {
  if (!mongoose.isValidObjectId(value)) {
    throw new ApiError(400, `Invalid ${fieldName}.`);
  }
}

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function parsePagination(query, defaultLimit = 20, maxLimit = 100) {
  let page = 1;
  let limit = defaultLimit;

  if (query.page !== undefined) {
    const parsedPage = Number(query.page);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      throw new ApiError(400, "Query parameter 'page' must be a positive integer.");
    }
    page = parsedPage;
  }

  if (query.limit !== undefined) {
    const parsedLimit = Number(query.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > maxLimit) {
      throw new ApiError(
        400,
        `Query parameter 'limit' must be an integer between 1 and ${maxLimit}.`
      );
    }
    limit = parsedLimit;
  }

  return {
    page,
    limit,
    skip: (page - 1) * limit
  };
}

export function parseBooleanQuery(value, paramName) {
  if (value === undefined) return undefined;
  const normalized = String(value).trim().toLowerCase();
  if (normalized === "true" || normalized === "1") return true;
  if (normalized === "false" || normalized === "0") return false;
  throw new ApiError(400, `Query parameter '${paramName}' must be 'true' or 'false'.`);
}

export function parseNonNegativeNumber(value, fieldName) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new ApiError(400, `${fieldName} must be a valid non-negative number.`);
  }
  return num;
}

export function sanitizeStringArray(value, fieldName = "items") {
  if (value === undefined) return undefined;
  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean);
  }
  throw new ApiError(400, `${fieldName} must be an array of strings.`);
}
