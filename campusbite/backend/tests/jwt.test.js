import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { signAuthToken, verifyAuthToken } from "../src/utils/jwt.js";

const ORIGINAL_JWT_SECRET = process.env.JWT_SECRET;
const ORIGINAL_NODE_ENV = process.env.NODE_ENV;

function restoreEnv() {
  if (ORIGINAL_JWT_SECRET === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = ORIGINAL_JWT_SECRET;
  }

  if (ORIGINAL_NODE_ENV === undefined) {
    delete process.env.NODE_ENV;
  } else {
    process.env.NODE_ENV = ORIGINAL_NODE_ENV;
  }
}

describe("JWT secret enforcement", () => {
  afterEach(() => {
    restoreEnv();
  });

  it("throws when JWT_SECRET is missing in development and production", () => {
    for (const envName of ["development", "production", undefined]) {
      if (envName === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = envName;
      }

      delete process.env.JWT_SECRET;
      assert.throws(
        () => signAuthToken({ _id: "65f000000000000000000001", email: "a@sru.edu.in", role: "student" }),
        /JWT_SECRET environment variable is required\./
      );
      assert.throws(
        () => verifyAuthToken("invalid.token.value"),
        /JWT_SECRET environment variable is required\./
      );

      process.env.JWT_SECRET = "   ";
      assert.throws(
        () => signAuthToken({ _id: "65f000000000000000000001", email: "a@sru.edu.in", role: "student" }),
        /JWT_SECRET environment variable is required\./
      );
    }
  });

  it("signs and verifies student tokens when a valid JWT_SECRET is configured", () => {
    process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
    process.env.NODE_ENV = "development";

    const token = signAuthToken({
      _id: "65f000000000000000000001",
      email: "student@sru.edu.in",
      role: "student"
    });
    assert.equal(typeof token, "string");

    const decoded = verifyAuthToken(token);
    assert.equal(decoded.sub, "65f000000000000000000001");
    assert.equal(decoded.email, "student@sru.edu.in");
    assert.equal(decoded.role, "student");
  });
});
