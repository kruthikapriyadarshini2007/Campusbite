import crypto from "node:crypto";
import net from "node:net";
import { spawn } from "node:child_process";

const LOCAL_TEST_HOST = "127.0.0.1";
const LOCAL_TEST_PORT = 27017;
const LOCAL_TEST_DB_URI = `mongodb://${LOCAL_TEST_HOST}:${LOCAL_TEST_PORT}/campusbite_test`;

/**
 * Verify local MongoDB is reachable on 127.0.0.1:27017 before launching tests
 * so test runs fail fast and never fall back to a production Atlas URI.
 */
function checkLocalMongoAvailable(timeoutMs = 2000) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: LOCAL_TEST_HOST, port: LOCAL_TEST_PORT });
    let settled = false;

    const finish = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };

    socket.setTimeout(timeoutMs);
    socket.on("connect", () => finish(true));
    socket.on("timeout", () => finish(false));
    socket.on("error", () => finish(false));
  });
}

async function main() {
  const isAvailable = await checkLocalMongoAvailable();
  if (!isAvailable) {
    console.error(
      `[test-runner] Local MongoDB is not reachable at ${LOCAL_TEST_HOST}:${LOCAL_TEST_PORT}.`
    );
    console.error(
      `[test-runner] Start your local MongoDB instance on ${LOCAL_TEST_HOST}:${LOCAL_TEST_PORT} before running tests.`
    );
    process.exit(1);
  }

  const childEnv = {
    ...process.env,
    MONGODB_URI: LOCAL_TEST_DB_URI,
    TEST_MONGODB_URI: LOCAL_TEST_DB_URI,
    JWT_SECRET:
      process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length > 0
        ? process.env.JWT_SECRET
        : crypto.randomBytes(32).toString("hex")
  };

  const child = spawn(process.execPath, ["--test", "tests/*.test.js"], {
    stdio: "inherit",
    env: childEnv
  });

  child.on("exit", (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 1);
  });

  child.on("error", (error) => {
    console.error("[test-runner] Failed to start test process:", error.message);
    process.exit(1);
  });
}

main();
