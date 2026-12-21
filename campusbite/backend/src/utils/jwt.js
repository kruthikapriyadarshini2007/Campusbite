import jwt from "jsonwebtoken";

function getJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length > 0) {
    return process.env.JWT_SECRET;
  }

  throw new Error("JWT_SECRET environment variable is required.");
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
