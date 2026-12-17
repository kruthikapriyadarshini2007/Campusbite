import mongoose from "mongoose";

export function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

export default async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is missing. Create backend/.env from .env.example.");
  }

  if (isDatabaseConnected()) {
    return mongoose.connection;
  }

  await mongoose.connect(uri);
  console.log("MongoDB connected");
  return mongoose.connection;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
