import "dotenv/config";
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import app from "../src/app.js";
import connectDB, { disconnectDB } from "../src/config/db.js";
import Student from "../src/models/Student.js";
import Group from "../src/models/Group.js";
import CuisineRequest from "../src/models/CuisineRequest.js";

let server;
let baseUrl;
let token;
let groupId;
let cuisineRequestId;

const createdStudentIds = [];
const createdGroupIds = [];
const createdCuisineIds = [];

async function apiRequest(path, { method = "GET", authToken, body, rawBody } = {}) {
  const headers = {};
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  if (body !== undefined || rawBody !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: rawBody !== undefined ? rawBody : body !== undefined ? JSON.stringify(body) : undefined
  });

  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

before(async () => {
  await connectDB();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  const suffix = Date.now();
  const signupRes = await apiRequest("/auth/signup", {
    method: "POST",
    body: {
      name: "Body Guard Tester",
      email: `bodyguard_${suffix}@sru.edu.in`,
      password: "Password123",
      campus: "SR University"
    }
  });
  assert.equal(signupRes.status, 201);
  token = signupRes.data.token;
  createdStudentIds.push(signupRes.data.student._id);

  const groupRes = await apiRequest("/groups", {
    method: "POST",
    authToken: token,
    body: { name: `Body Guard Group ${suffix}`, campus: "SR University", budget: 150 }
  });
  assert.equal(groupRes.status, 201);
  groupId = groupRes.data.group._id;
  createdGroupIds.push(groupId);

  const cuisineRes = await apiRequest("/cuisines/request", {
    method: "POST",
    authToken: token,
    body: { campus: "SR University", cuisine: "Korean", preferredBudget: 180 }
  });
  assert.equal(cuisineRes.status, 201);
  cuisineRequestId = cuisineRes.data.request._id;
  createdCuisineIds.push(cuisineRequestId);
});

after(async () => {
  if (createdCuisineIds.length > 0) {
    await CuisineRequest.deleteMany({ _id: { $in: createdCuisineIds } });
  }
  if (createdGroupIds.length > 0) {
    await Group.deleteMany({ _id: { $in: createdGroupIds } });
  }
  if (createdStudentIds.length > 0) {
    await Student.deleteMany({ _id: { $in: createdStudentIds } });
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB();
});

describe("Frontend-used write endpoints reject missing and JSON null bodies with 400", () => {
  test("POST /api/auth/signup rejects missing and JSON null bodies", async () => {
    const noBody = await apiRequest("/auth/signup", { method: "POST" });
    assert.equal(noBody.status, 400);
    assert.equal(noBody.data.success, false);

    const nullBody = await apiRequest("/auth/signup", { method: "POST", rawBody: "null" });
    assert.equal(nullBody.status, 400);
    assert.equal(nullBody.data.success, false);
    assert.equal(nullBody.data.message, "Invalid JSON payload in request body.");
  });

  test("POST /api/auth/login rejects missing and JSON null bodies", async () => {
    const noBody = await apiRequest("/auth/login", { method: "POST" });
    assert.equal(noBody.status, 400);
    assert.equal(noBody.data.success, false);

    const nullBody = await apiRequest("/auth/login", { method: "POST", rawBody: "null" });
    assert.equal(nullBody.status, 400);
    assert.equal(nullBody.data.success, false);
    assert.equal(nullBody.data.message, "Invalid JSON payload in request body.");
  });

  test("PUT /api/students/me rejects missing, empty, and JSON null bodies", async () => {
    const noBody = await apiRequest("/students/me", { method: "PUT", authToken: token });
    assert.equal(noBody.status, 400);
    assert.equal(noBody.data.success, false);

    const emptyBody = await apiRequest("/students/me", {
      method: "PUT",
      authToken: token,
      body: {}
    });
    assert.equal(emptyBody.status, 400);
    assert.equal(emptyBody.data.success, false);

    const nullBody = await apiRequest("/students/me", {
      method: "PUT",
      authToken: token,
      rawBody: "null"
    });
    assert.equal(nullBody.status, 400);
    assert.equal(nullBody.data.success, false);
    assert.equal(nullBody.data.message, "Invalid JSON payload in request body.");
  });

  test("POST /api/groups rejects missing and JSON null bodies", async () => {
    const noBody = await apiRequest("/groups", { method: "POST", authToken: token });
    assert.equal(noBody.status, 400);
    assert.equal(noBody.data.success, false);

    const nullBody = await apiRequest("/groups", {
      method: "POST",
      authToken: token,
      rawBody: "null"
    });
    assert.equal(nullBody.status, 400);
    assert.equal(nullBody.data.success, false);
    assert.equal(nullBody.data.message, "Invalid JSON payload in request body.");
  });

  test("PUT /api/groups/:id/preferences rejects missing and JSON null bodies", async () => {
    const noBody = await apiRequest(`/groups/${groupId}/preferences`, {
      method: "PUT",
      authToken: token
    });
    assert.equal(noBody.status, 400);
    assert.equal(noBody.data.success, false);

    const nullBody = await apiRequest(`/groups/${groupId}/preferences`, {
      method: "PUT",
      authToken: token,
      rawBody: "null"
    });
    assert.equal(nullBody.status, 400);
    assert.equal(nullBody.data.success, false);
    assert.equal(nullBody.data.message, "Invalid JSON payload in request body.");
  });

  test("POST /api/cuisines/request rejects missing and JSON null bodies", async () => {
    const noBody = await apiRequest("/cuisines/request", {
      method: "POST",
      authToken: token
    });
    assert.equal(noBody.status, 400);

    const nullBody = await apiRequest("/cuisines/request", {
      method: "POST",
      authToken: token,
      rawBody: "null"
    });
    assert.equal(nullBody.status, 400);
    assert.equal(nullBody.data.success, false);
  });

  test("POST/DELETE /api/cuisines/:id/vote handle missing body normally and reject JSON null", async () => {
    const nullVote = await apiRequest(`/cuisines/${cuisineRequestId}/vote`, {
      method: "POST",
      authToken: token,
      rawBody: "null"
    });
    assert.equal(nullVote.status, 400);
    assert.equal(nullVote.data.success, false);

    const nullUnvote = await apiRequest(`/cuisines/${cuisineRequestId}/vote`, {
      method: "DELETE",
      authToken: token,
      rawBody: "null"
    });
    assert.equal(nullUnvote.status, 400);
    assert.equal(nullUnvote.data.success, false);
  });
});
