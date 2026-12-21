import { ApiError } from "../utils/apiError.js";

export function asyncHandler(fn) {
  return function wrappedAsyncHandler(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`
  });
}

export function errorHandler(err, _req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || "Internal server error.";
  let errors = err.errors;

  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    statusCode = 400;
    message = "Invalid JSON payload in request body.";
  } else if (err.name === "CastError") {
    statusCode = 400;
    message = `Invalid identifier for field '${err.path}'.`;
  } else if (err.name === "ValidationError") {
    statusCode = 400;
    message = "Validation failed.";
    errors = Object.values(err.errors).map((item) => ({
      field: item.path,
      message: item.message
    }));
  } else if (err.code === 11000) {
    statusCode = 409;
    const duplicateFields = Object.keys(err.keyPattern || {});
    message = duplicateFields.length
      ? `Duplicate value for: ${duplicateFields.join(", ")}.`
      : "Resource already exists.";
  } else if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
    statusCode = 401;
    message = err.name === "TokenExpiredError"
      ? "Authentication token has expired."
      : "Invalid authentication token.";
  }

  if (statusCode >= 500 && process.env.NODE_ENV === "production") {
    message = "Internal server error.";
  }

  const payload = {
    success: false,
    message
  };
  if (err instanceof ApiError && typeof err.code === "string" && err.code) {
    payload.code = err.code;
  }
  if (errors) {
    payload.errors = errors;
  }

  res.status(statusCode).json(payload);
}
