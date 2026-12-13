import jwt from "jsonwebtoken";

let warnedFallbackSecret = false;

function getJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length > 0) {
    return process.env.JWT_SECRET;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET environment variable is required in production.");
  }

  if (!warnedFallbackSecret) {
    warnedFallbackSecret = true;
    console.warn(
      "Warning: JWT_SECRET is not set in .env. Using development-only fallback secret."
    );
  }

  return "campusbite-dev-only-jwt-secret";
}

export function signAuthToken(student) {
  const payload = {
    sub: student._id.toString(),
    email: student.email,
    role: student.role || "student"
  };

  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d"
  });
}

export function verifyAuthToken(token) {
  return jwt.verify(token, getJwtSecret());
}
