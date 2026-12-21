import "dotenv/config";
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import app from "../src/app.js";
import connectDB, { disconnectDB } from "../src/config/db.js";
import Student from "../src/models/Student.js";
import Group from "../src/models/Group.js";
import CuisineRequest from "../src/models/CuisineRequest.js";
import Vote from "../src/models/Vote.js";

let server;
let baseUrl;
let token;
let token2;
let token3;
let groupId;
let groupInviteCode;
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
});

after(async () => {
  if (createdCuisineIds.length > 0) {
    await Vote.deleteMany({ request: { $in: createdCuisineIds } });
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

describe("Frontend-used write endpoints: missing-body, JSON null, and valid-request regression tests", () => {
  const suffix = Date.now();
  const primaryEmail = `bodyguard_${suffix}@sru.edu.in`;
  const secondaryEmail = `bodyguard2_${suffix}@sru.edu.in`;
  const tertiaryEmail = `bodyguard3_${suffix}@sru.edu.in`;

  test("Valid signup, login, and profile update succeed while keeping auth/RBAC intact", async () => {
    const signupRes = await apiRequest("/auth/signup", {
      method: "POST",
      body: {
        name: "Body Guard Tester",
        email: primaryEmail,
        password: "Password123",
        campus: "SR University",
        role: "admin"
      }
    });
    assert.equal(signupRes.status, 201);
    assert.equal(signupRes.data.success, true);
    assert.equal(signupRes.data.student.role, "student");
    assert.equal(signupRes.data.student.passwordHash, undefined);
    createdStudentIds.push(signupRes.data.student._id);

    const signup2Res = await apiRequest("/auth/signup", {
      method: "POST",
      body: {
        name: "Body Guard Teammate",
        email: secondaryEmail,
        password: "Password123",
        campus: "SR University"
      }
    });
    assert.equal(signup2Res.status, 201);
    token2 = signup2Res.data.token;
    createdStudentIds.push(signup2Res.data.student._id);

    const signup3Res = await apiRequest("/auth/signup", {
      method: "POST",
      body: {
        name: "Body Guard Member Three",
        email: tertiaryEmail,
        password: "Password123",
        campus: "SR University"
      }
    });
    assert.equal(signup3Res.status, 201);
    token3 = signup3Res.data.token;
    createdStudentIds.push(signup3Res.data.student._id);

    const loginRes = await apiRequest("/auth/login", {
      method: "POST",
      body: { email: primaryEmail, password: "Password123" }
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.success, true);
    assert.ok(loginRes.data.token);
    token = loginRes.data.token;

    const profileRes = await apiRequest("/students/me", {
      method: "PUT",
      authToken: token,
      body: {
        usualBudget: 175,
        preferredCuisines: ["Korean", "South Indian"],
        dietaryPreference: "vegetarian",
        role: "admin"
      }
    });
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.data.success, true);
    assert.equal(profileRes.data.student.usualBudget, 175);
    assert.equal(profileRes.data.student.dietaryPreference, "vegetarian");
    assert.equal(profileRes.data.student.role, "student");
  });

  test("Valid group creation, preference update, and invite-code join succeed", async () => {
    const groupRes = await apiRequest("/groups", {
      method: "POST",
      authToken: token,
      body: { name: `Body Guard Group ${suffix}`, campus: "SR University", budget: 150 }
    });
    assert.equal(groupRes.status, 201);
    assert.equal(groupRes.data.success, true);
    assert.ok(groupRes.data.group.inviteCode);
    groupId = groupRes.data.group._id;
    groupInviteCode = groupRes.data.group.inviteCode;
    createdGroupIds.push(groupId);

    const prefRes = await apiRequest(`/groups/${groupId}/preferences`, {
      method: "PUT",
      authToken: token,
      body: { budget: 190, preferredCuisines: ["Korean"], note: "Lunch break" }
    });
    assert.equal(prefRes.status, 200);
    assert.equal(prefRes.data.success, true);
    assert.equal(prefRes.data.budgetSummary.combinedBudget, 190);

    const joinRes = await apiRequest("/groups/join", {
      method: "POST",
      authToken: token2,
      body: { inviteCode: groupInviteCode, budget: 140, dietaryPreference: "no-preference" }
    });
    assert.equal(joinRes.status, 200);
    assert.equal(joinRes.data.success, true);
    assert.equal(joinRes.data.budgetSummary.memberCount, 2);
    assert.equal(joinRes.data.budgetSummary.combinedBudget, 330);
  });

  test("Valid cuisine request creation succeeds", async () => {
    const cuisineRes = await apiRequest("/cuisines/request", {
      method: "POST",
      authToken: token,
      body: { campus: "SR University", cuisine: "Korean", preferredBudget: 180 }
    });
    assert.equal(cuisineRes.status, 201);
    cuisineRequestId = cuisineRes.data.request._id;
    createdCuisineIds.push(cuisineRequestId);
  });

  test("POST /api/auth/signup rejects missing and JSON null bodies with 400", async () => {
    const noBody = await apiRequest("/auth/signup", { method: "POST" });
    assert.equal(noBody.status, 400);
    assert.equal(noBody.data.success, false);

    const nullBody = await apiRequest("/auth/signup", { method: "POST", rawBody: "null" });
    assert.equal(nullBody.status, 400);
    assert.equal(nullBody.data.success, false);
    assert.equal(nullBody.data.message, "Invalid JSON payload in request body.");
  });

  test("POST /api/auth/login rejects missing and JSON null bodies with 400", async () => {
    const noBody = await apiRequest("/auth/login", { method: "POST" });
    assert.equal(noBody.status, 400);
    assert.equal(noBody.data.success, false);

    const nullBody = await apiRequest("/auth/login", { method: "POST", rawBody: "null" });
    assert.equal(nullBody.status, 400);
    assert.equal(nullBody.data.success, false);
    assert.equal(nullBody.data.message, "Invalid JSON payload in request body.");
  });

  test("PUT /api/students/me rejects missing, empty, and JSON null bodies with 400", async () => {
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

  test("POST /api/groups rejects missing and JSON null bodies with 400", async () => {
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

  test("PUT /api/groups/:id/preferences rejects missing and JSON null bodies with 400", async () => {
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

  test("POST /api/groups/join enforces invite code and handles missing/null/invalid bodies safely", async () => {
    const noBody = await apiRequest("/groups/join", { method: "POST", authToken: token2 });
    assert.equal(noBody.status, 400);
    assert.equal(noBody.data.success, false);
    assert.equal(noBody.data.message, "Invite code is required.");

    const nullBody = await apiRequest("/groups/join", {
      method: "POST",
      authToken: token2,
      rawBody: "null"
    });
    assert.equal(nullBody.status, 400);
    assert.equal(nullBody.data.success, false);
    assert.equal(nullBody.data.message, "Invalid JSON payload in request body.");

    const missingCode = await apiRequest("/groups/join", {
      method: "POST",
      authToken: token2,
      body: {}
    });
    assert.equal(missingCode.status, 400);
    assert.equal(missingCode.data.message, "Invite code is required.");

    const emptyCode = await apiRequest("/groups/join", {
      method: "POST",
      authToken: token2,
      body: { inviteCode: "" }
    });
    assert.equal(emptyCode.status, 400);
    assert.equal(emptyCode.data.message, "Invite code is required.");

    const whitespaceCode = await apiRequest("/groups/join", {
      method: "POST",
      authToken: token2,
      body: { inviteCode: "   " }
    });
    assert.equal(whitespaceCode.status, 400);
    assert.equal(whitespaceCode.data.message, "Invite code is required.");

    const nonStringCode = await apiRequest("/groups/join", {
      method: "POST",
      authToken: token2,
      body: { inviteCode: 12345 }
    });
    assert.equal(nonStringCode.status, 400);
    assert.equal(nonStringCode.data.message, "Invite code is required.");

    const wrongCode = await apiRequest("/groups/join", {
      method: "POST",
      authToken: token2,
      body: { inviteCode: "WRONG1" }
    });
    assert.equal(wrongCode.status, 404);
    assert.equal(wrongCode.data.success, false);

    const dupJoin = await apiRequest("/groups/join", {
      method: "POST",
      authToken: token2,
      body: { inviteCode: groupInviteCode }
    });
    assert.equal(dupJoin.status, 409);
  });

  test("POST /api/groups/:id/join enforces invite code and handles missing/null/invalid bodies safely", async () => {
    const noBody = await apiRequest(`/groups/${groupId}/join`, {
      method: "POST",
      authToken: token3
    });
    assert.equal(noBody.status, 400);
    assert.equal(noBody.data.success, false);
    assert.equal(noBody.data.message, "Invite code is required.");

    const nullBody = await apiRequest(`/groups/${groupId}/join`, {
      method: "POST",
      authToken: token3,
      rawBody: "null"
    });
    assert.equal(nullBody.status, 400);
    assert.equal(nullBody.data.success, false);
    assert.equal(nullBody.data.message, "Invalid JSON payload in request body.");

    const missingCode = await apiRequest(`/groups/${groupId}/join`, {
      method: "POST",
      authToken: token3,
      body: {}
    });
    assert.equal(missingCode.status, 400);
    assert.equal(missingCode.data.message, "Invite code is required.");

    const emptyCode = await apiRequest(`/groups/${groupId}/join`, {
      method: "POST",
      authToken: token3,
      body: { inviteCode: "" }
    });
    assert.equal(emptyCode.status, 400);
    assert.equal(emptyCode.data.message, "Invite code is required.");

    const whitespaceCode = await apiRequest(`/groups/${groupId}/join`, {
      method: "POST",
      authToken: token3,
      body: { inviteCode: "   " }
    });
    assert.equal(whitespaceCode.status, 400);
    assert.equal(whitespaceCode.data.message, "Invite code is required.");

    const nonStringCode = await apiRequest(`/groups/${groupId}/join`, {
      method: "POST",
      authToken: token3,
      body: { inviteCode: 12345 }
    });
    assert.equal(nonStringCode.status, 400);
    assert.equal(nonStringCode.data.message, "Invite code is required.");

    const wrongCode = await apiRequest(`/groups/${groupId}/join`, {
      method: "POST",
      authToken: token3,
      body: { inviteCode: "WRONG1" }
    });
    assert.equal(wrongCode.status, 400);
    assert.equal(wrongCode.data.message, "Invalid invite code for this group.");

    const stillOutsider = await apiRequest(`/groups/${groupId}`, { authToken: token3 });
    assert.equal(stillOutsider.status, 403);

    const validJoinById = await apiRequest(`/groups/${groupId}/join`, {
      method: "POST",
      authToken: token3,
      body: {
        inviteCode: groupInviteCode.toLowerCase(),
        budget: 110,
        dietaryPreference: "vegetarian"
      }
    });
    assert.equal(validJoinById.status, 200);
    assert.equal(validJoinById.data.success, true);
    assert.equal(validJoinById.data.budgetSummary.memberCount, 3);
    assert.equal(validJoinById.data.budgetSummary.combinedBudget, 440);
  });

  test("POST /api/cuisines/request rejects missing and JSON null bodies with 400", async () => {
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

  test("POST /api/cuisines/:id/vote rejects JSON null with 400 and succeeds with omitted body", async () => {
    const nullVote = await apiRequest(`/cuisines/${cuisineRequestId}/vote`, {
      method: "POST",
      authToken: token2,
      rawBody: "null"
    });
    assert.equal(nullVote.status, 400);
    assert.equal(nullVote.data.success, false);
    assert.equal(nullVote.data.message, "Invalid JSON payload in request body.");

    const validVoteNoBody = await apiRequest(`/cuisines/${cuisineRequestId}/vote`, {
      method: "POST",
      authToken: token2
    });
    assert.equal(validVoteNoBody.status, 201);
    assert.equal(validVoteNoBody.data.voteCount, 1);
  });

  test("DELETE /api/cuisines/:id/vote rejects JSON null with 400 and succeeds with omitted body", async () => {
    const nullUnvote = await apiRequest(`/cuisines/${cuisineRequestId}/vote`, {
      method: "DELETE",
      authToken: token2,
      rawBody: "null"
    });
    assert.equal(nullUnvote.status, 400);
    assert.equal(nullUnvote.data.success, false);
    assert.equal(nullUnvote.data.message, "Invalid JSON payload in request body.");

    const validUnvoteNoBody = await apiRequest(`/cuisines/${cuisineRequestId}/vote`, {
      method: "DELETE",
      authToken: token2
    });
    assert.equal(validUnvoteNoBody.status, 200);
    assert.equal(validUnvoteNoBody.data.voteCount, 0);
  });
});
