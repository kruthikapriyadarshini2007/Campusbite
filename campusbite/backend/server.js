import dotenv from "dotenv";
dotenv.config();

import app from "./src/app.js";
import connectDB, { disconnectDB } from "./src/config/db.js";

const PORT = process.env.PORT || 5000;
let httpServer = null;

async function startServer() {
  try {
    await connectDB();
    httpServer = app.listen(PORT, () => {
      console.log(`CampusBite API running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`Received ${signal}. Shutting down CampusBite API...`);
  try {
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    await disconnectDB();
    process.exit(0);
  } catch (error) {
    console.error("Error during shutdown:", error.message);
    process.exit(1);
  }
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

startServer();
