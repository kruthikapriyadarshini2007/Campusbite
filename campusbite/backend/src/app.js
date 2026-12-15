import express from "express";
import cors from "cors";
import { isDatabaseConnected } from "./config/db.js";
import { errorHandler, notFoundHandler } from "./middleware/errorMiddleware.js";
import authRoutes from "./routes/authRoutes.js";
import studentRoutes from "./routes/studentRoutes.js";
import restaurantRoutes from "./routes/restaurantRoutes.js";
import foodRoutes from "./routes/foodRoutes.js";
import groupRoutes from "./routes/groupRoutes.js";
import cuisineRoutes from "./routes/cuisineRoutes.js";
import demandRoutes from "./routes/demandRoutes.js";
import swiggyRoutes from "./routes/swiggyRoutes.js";

function buildCorsOptions() {
  const rawOrigin = process.env.CLIENT_URL || "http://localhost:5173";
  const allowedOrigins = rawOrigin
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true
  };
}

export function createApp() {
  const app = express();

  app.use(cors(buildCorsOptions()));
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      success: true,
      status: "ok",
      service: "campusbite-api",
      database: isDatabaseConnected() ? "connected" : "disconnected",
      timestamp: new Date().toISOString()
    });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/students", studentRoutes);
  app.use("/api/restaurants", restaurantRoutes);
  app.use("/api/food", foodRoutes);
  app.use("/api/groups", groupRoutes);
  app.use("/api/cuisines", cuisineRoutes);
  app.use("/api/demand", demandRoutes);
  app.use("/api/integrations/swiggy", swiggyRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;
