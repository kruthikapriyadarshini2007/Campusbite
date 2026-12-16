import "dotenv/config";
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import app from "../src/app.js";
import connectDB, { disconnectDB } from "../src/config/db.js";
import Student from "../src/models/Student.js";
import CuisineRequest from "../src/models/CuisineRequest.js";
import Vote from "../src/models/Vote.js";

function verifyTestMongoUri(rawUri) {
  if (typeof rawUri !== "string" || !rawUri.trim()) {
    throw new Error(
      "TEST_MONGODB_URI is required and must be set explicitly (e.g., mongodb://127.0.0.1:27017/campusbite_test)."
    );
  }

  const trimmed = rawUri.trim();
  if (!trimmed.startsWith("mongodb://")) {
    throw new Error("TEST_MONGODB_URI must use the mongodb:// scheme pointing to localhost.");
  }

  let parsed;
  try {
    parsed = new URL(trimmed.replace(/^mongodb:\/\//, "http://"));
  } catch {
    throw new Error("TEST_MONGODB_URI is not a valid MongoDB URI.");
  }

  if (parsed.hostname !== "127.0.0.1") {
    throw new Error(
      `Refusing to run tests: TEST_MONGODB_URI host must be 127.0.0.1, got '${parsed.hostname}'.`
    );
  }

  const dbName = (parsed.pathname || "").replace(/^\/+/, "").split("/")[0];
  if (dbName !== "campusbite_test") {
    throw new Error(
      `Refusing to run tests: TEST_MONGODB_URI database must be 'campusbite_test', got '${dbName || "(none)"}'.`
    );
  }

  return trimmed;
}

let server;
let baseUrl;
let isDbConnected = false;

const createdStudentEmails = new Set();
const createdStudentIds = new Set();
const testCampuses = new Set();
const createdRequestIds = new Set();
const createdVoteIds = new Set();

async function apiRequest(path, { method = "GET", token, headers: extraHeaders = {}, body } = {}) {
  const headers = { ...extraHeaders };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });

  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

async function signupStudent({ name, email, password, campus }) {
  createdStudentEmails.add(email.toLowerCase());

  const res = await apiRequest("/auth/signup", {
    method: "POST",
    body: { name, email, password, campus }
  });
  if (res.data?.student?._id) {
    createdStudentIds.add(res.data.student._id);
  }

  assert.equal(res.status, 201);
  assert.ok(res.data.token);
  assert.ok(res.data.student?._id);

  return {
    id: res.data.student._id,
    token: res.data.token,
    student: res.data.student
  };
}

async function resolveCreatedStudentsByEmail() {
  if (!isDbConnected || createdStudentEmails.size === 0) return;

  const students = await Student.find({
    email: { $in: Array.from(createdStudentEmails) }
  })
    .select("_id")
    .lean();

  for (const student of students) {
    createdStudentIds.add(student._id.toString());
  }
}

async function resolveCreatedRequestsByStudentAndCampus() {
  if (!isDbConnected || createdStudentIds.size === 0 || testCampuses.size === 0) return;

  const requests = await CuisineRequest.find({
    student: { $in: Array.from(createdStudentIds) },
    campus: { $in: Array.from(testCampuses) }
  })
    .select("_id")
    .lean();

  for (const requestDoc of requests) {
    createdRequestIds.add(requestDoc._id.toString());
  }
}

async function trackMatchingVotes() {
  if (!isDbConnected || createdRequestIds.size === 0 || createdStudentIds.size === 0) return;

  const votes = await Vote.find({
    request: { $in: Array.from(createdRequestIds) },
    student: { $in: Array.from(createdStudentIds) }
  })
    .select("_id")
    .lean();

  for (const vote of votes) {
    createdVoteIds.add(vote._id.toString());
  }
}

before(async () => {
  const verifiedTestUri = verifyTestMongoUri(process.env.TEST_MONGODB_URI);
  process.env.MONGODB_URI = verifiedTestUri;

  await connectDB();
  assert.equal(
    mongoose.connection.name,
    "campusbite_test",
    "Connected database name must be campusbite_test."
  );
  isDbConnected = true;

  await Promise.all([
    Student.syncIndexes(),
    CuisineRequest.syncIndexes(),
    Vote.syncIndexes()
  ]);

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}/api`;
});

after(async () => {
  const cleanupErrors = [];
  let voteTrackingFailed = false;

  async function runCleanupStep(label, fn) {
    try {
      await fn();
    } catch (error) {
      cleanupErrors.push(new Error(`${label} failed: ${error.message}`, { cause: error }));
    }
  }

  if (isDbConnected) {
    await runCleanupStep("resolve synthetic student IDs", resolveCreatedStudentsByEmail);
    await runCleanupStep(
      "resolve synthetic cuisine request IDs",
      resolveCreatedRequestsByStudentAndCampus
    );
    await runCleanupStep("track matching votes", async () => {
      try {
        await trackMatchingVotes();
      } catch (error) {
        voteTrackingFailed = true;
        throw error;
      }
    });

    await runCleanupStep("delete test votes", async () => {
      if (createdVoteIds.size > 0) {
        await Vote.deleteMany({ _id: { $in: Array.from(createdVoteIds) } });
      }
      if (voteTrackingFailed && createdRequestIds.size > 0 && createdStudentIds.size > 0) {
        await Vote.deleteMany({
          request: { $in: Array.from(createdRequestIds) },
          student: { $in: Array.from(createdStudentIds) }
        });
      }
    });

    await runCleanupStep("delete test cuisine requests", async () => {
      if (createdRequestIds.size > 0) {
        await CuisineRequest.deleteMany({ _id: { $in: Array.from(createdRequestIds) } });
      }
    });

    await runCleanupStep("delete test students", async () => {
      if (createdStudentIds.size > 0) {
        await Student.deleteMany({ _id: { $in: Array.from(createdStudentIds) } });
      }
    });
  }

  await runCleanupStep("close HTTP server", async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  await runCleanupStep("disconnect DB", async () => {
    if (isDbConnected || mongoose.connection.readyState !== 0) {
      await disconnectDB();
    }
  });

  if (cleanupErrors.length > 0) {
    for (const err of cleanupErrors) {
      console.error(err.message);
    }
    throw new AggregateError(cleanupErrors, "One or more cleanup steps failed.");
  }
});

describe("CampusCravings Backend API", () => {
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const primaryCampus = `SR University Test ${suffix}`;
  const secondaryCampus = `NIT Test ${suffix}`;
  testCampuses.add(primaryCampus);
  testCampuses.add(primaryCampus.toLowerCase());
  testCampuses.add(secondaryCampus);

  let student1;
  let student2;
  const requestIds = [];

  test("Setup: register two synthetic students via /api/auth/signup", async () => {
    student1 = await signupStudent({
      name: `CC Student One ${suffix}`,
      email: `cc_student1_${suffix}@sru.edu.in`,
      password: "Password123",
      campus: primaryCampus
    });

    student2 = await signupStudent({
      name: `CC Student Two ${suffix}`,
      email: `cc_student2_${suffix}@sru.edu.in`,
      password: "Password123",
      campus: primaryCampus
    });
  });

  test("Authentication failures: protected write routes reject missing, malformed, and invalid JWTs", async () => {
    const sampleId = new mongoose.Types.ObjectId().toString();
    const validBody = {
      campus: primaryCampus,
      cuisine: "Chinese",
      preferredBudget: 150
    };

    const unauthChecks = [
      ["POST", "/cuisines", validBody, {}],
      ["POST", "/cuisines/request", validBody, {}],
      ["POST", `/cuisines/${sampleId}/vote`, undefined, {}],
      ["DELETE", `/cuisines/${sampleId}/vote`, undefined, {}],
      ["POST", "/cuisines", validBody, { Authorization: "Token not-bearer" }],
      ["POST", "/cuisines/request", validBody, { Authorization: "Bearer invalid.jwt.token" }],
      ["POST", `/cuisines/${sampleId}/vote`, undefined, { Authorization: "Bearer invalid.jwt.token" }],
      ["DELETE", `/cuisines/${sampleId}/vote`, undefined, { Authorization: "Bearer invalid.jwt.token" }]
    ];

    for (const [method, path, body, headers] of unauthChecks) {
      const res = await apiRequest(path, { method, body, headers });
      assert.equal(res.status, 401, `${method} ${path} should return 401`);
    }
  });

  test("Cuisine request creation: supports both /api/cuisines and /api/cuisines/request, ignores body studentId", async () => {
    const payloads = [
      {
        // Spoofed studentId must be ignored in favor of req.user.id from student1's JWT.
        studentId: student2.id,
        campus: primaryCampus,
        cuisine: "Chinese",
        dish: "Noodles",
        preferredBudget: 120,
        note: "Affordable late evening option"
      },
      {
        campus: primaryCampus.toLowerCase(),
        cuisine: "chinese",
        dish: "Momos",
        preferredBudget: 80
      },
      {
        campus: primaryCampus,
        cuisine: "South Indian",
        dish: "Dosa",
        preferredBudget: 150
      },
      {
        campus: primaryCampus,
        cuisine: "Biryani",
        preferredBudget: 250
      },
      {
        campus: primaryCampus,
        cuisine: "Thai",
        dish: "Pad Thai",
        preferredBudget: 350
      },
      {
        campus: secondaryCampus,
        cuisine: "North Indian",
        dish: "Thali",
        preferredBudget: 300
      }
    ];

    for (let i = 0; i < payloads.length; i += 1) {
      const endpoint = i === 1 ? "/cuisines/request" : "/cuisines";
      const res = await apiRequest(endpoint, {
        method: "POST",
        token: student1.token,
        body: payloads[i]
      });

      if (res.data?.request?._id) {
        createdRequestIds.add(res.data.request._id);
      }

      assert.equal(res.status, 201, `Failed creating request ${i} at ${endpoint}`);
      assert.equal(res.data.message, "Cuisine request submitted.");
      assert.ok(res.data.request?._id);
      assert.equal(res.data.request.student, student1.id);
      assert.equal(res.data.request.status, "open");
      assert.equal(res.data.request.voteCount, 0);

      requestIds.push(res.data.request._id);
    }
  });

  test("Cuisine request validation: rejects missing fields, invalid budgets, and invalid optional field types", async () => {
    const invalidPayloads = [
      { cuisine: "Chinese", preferredBudget: 150 },
      { campus: primaryCampus, preferredBudget: 150 },
      { campus: primaryCampus, cuisine: "", preferredBudget: 150 },
      { campus: "   ", cuisine: "Chinese", preferredBudget: 150 },
      { campus: primaryCampus, cuisine: "Chinese", preferredBudget: 0 },
      { campus: primaryCampus, cuisine: "Chinese", preferredBudget: -40 },
      { campus: primaryCampus, cuisine: "Chinese", preferredBudget: "not-a-number" },
      { campus: primaryCampus, cuisine: "Chinese", preferredBudget: 120, dish: 12345 },
      { campus: primaryCampus, cuisine: "Chinese", preferredBudget: 120, note: { text: "invalid" } }
    ];

    for (const body of invalidPayloads) {
      const res = await apiRequest("/cuisines", {
        method: "POST",
        token: student1.token,
        body
      });
      assert.equal(res.status, 400);
    }
  });

  test("Public cuisine listing and retrieval: filters, sorting orders, pagination, single lookup, and error handling", async () => {
    const filtered = await apiRequest(
      `/cuisines?campus=${encodeURIComponent(primaryCampus)}&cuisine=CHINESE&status=open&sort=budget_asc&page=1&limit=1`
    );
    assert.equal(filtered.status, 200);
    assert.equal(filtered.data.requests.length, 1);
    assert.equal(filtered.data.requests[0].preferredBudget, 80);
    assert.equal(filtered.data.pagination.total, 2);
    assert.equal(filtered.data.pagination.page, 1);
    assert.equal(filtered.data.pagination.limit, 1);
    assert.equal(filtered.data.pagination.totalPages, 2);
    assert.equal(filtered.data.requests[0].student?.name, student1.student.name);
    assert.equal(filtered.data.requests[0].student?.email, undefined);
    assert.equal(filtered.data.requests[0].student?.passwordHash, undefined);

    const budgetAsc = await apiRequest(
      `/cuisines?campus=${encodeURIComponent(primaryCampus)}&sort=budget_asc`
    );
    assert.equal(budgetAsc.status, 200);
    assert.deepEqual(
      budgetAsc.data.requests.map((item) => item.preferredBudget),
      [80, 120, 150, 250, 350]
    );

    const aliasList = await apiRequest(
      `/cuisines/requests?campus=${encodeURIComponent(primaryCampus)}&sort=budget_asc`
    );
    assert.equal(aliasList.status, 200);
    assert.deepEqual(aliasList.data.requests, budgetAsc.data.requests);
    assert.deepEqual(aliasList.data.pagination, budgetAsc.data.pagination);

    const budgetDesc = await apiRequest(
      `/cuisines?campus=${encodeURIComponent(primaryCampus)}&sort=budget_desc`
    );
    assert.equal(budgetDesc.status, 200);
    assert.deepEqual(
      budgetDesc.data.requests.map((item) => item.preferredBudget),
      [350, 250, 150, 120, 80]
    );

    const newest = await apiRequest(
      `/cuisines?campus=${encodeURIComponent(primaryCampus)}&sort=newest`
    );
    assert.equal(newest.status, 200);
    assert.equal(newest.data.requests.length, 5);
    for (let i = 0; i < newest.data.requests.length - 1; i += 1) {
      const currentTs = new Date(newest.data.requests[i].createdAt).getTime();
      const nextTs = new Date(newest.data.requests[i + 1].createdAt).getTime();
      assert.ok(currentTs >= nextTs, "sort=newest should order createdAt descending");
    }

    const invalidQueries = [
      "/cuisines?status=pending",
      "/cuisines?page=0",
      "/cuisines?limit=-5",
      "/cuisines?sort=unknown"
    ];
    for (const path of invalidQueries) {
      const res = await apiRequest(path);
      assert.equal(res.status, 400, `${path} should return 400`);
    }

    const detail = await apiRequest(`/cuisines/${requestIds[0]}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.data.request._id, requestIds[0]);
    assert.equal(detail.data.request.student?.name, student1.student.name);

    const badId = await apiRequest("/cuisines/not-an-object-id");
    assert.equal(badId.status, 400);

    const missingId = await apiRequest(`/cuisines/${new mongoose.Types.ObjectId()}`);
    assert.equal(missingId.status, 404);
  });

  test("Voting and duplicate prevention: sequential, concurrent, closed request, and ID error handling", async () => {
    const firstVote = await apiRequest(`/cuisines/${requestIds[0]}/vote`, {
      method: "POST",
      token: student1.token
    });
    assert.equal(firstVote.status, 201);
    assert.equal(firstVote.data.voteCount, 1);
    await trackMatchingVotes();

    const dupVote = await apiRequest(`/cuisines/${requestIds[0]}/vote`, {
      method: "POST",
      token: student1.token
    });
    assert.equal(dupVote.status, 409);

    // Concurrent duplicate vote check on requestIds[1]
    const [concA, concB] = await Promise.all([
      apiRequest(`/cuisines/${requestIds[1]}/vote`, { method: "POST", token: student1.token }),
      apiRequest(`/cuisines/${requestIds[1]}/vote`, { method: "POST", token: student1.token })
    ]);
    assert.deepEqual([concA.status, concB.status].sort(), [201, 409]);
    await trackMatchingVotes();

    // Second student votes on requestIds[0] (total becomes 2) and requestIds[2] (total becomes 1)
    const secondStudentVote0 = await apiRequest(`/cuisines/${requestIds[0]}/vote`, {
      method: "POST",
      token: student2.token
    });
    assert.equal(secondStudentVote0.status, 201);
    assert.equal(secondStudentVote0.data.voteCount, 2);

    const secondStudentVote2 = await apiRequest(`/cuisines/${requestIds[2]}/vote`, {
      method: "POST",
      token: student2.token
    });
    assert.equal(secondStudentVote2.status, 201);
    assert.equal(secondStudentVote2.data.voteCount, 1);
    await trackMatchingVotes();

    // Closed request blocks new votes (using secondaryCampus request at requestIds[5])
    const closedRequestId = requestIds[5];
    await CuisineRequest.findByIdAndUpdate(closedRequestId, { status: "closed" });
    const closedVote = await apiRequest(`/cuisines/${closedRequestId}/vote`, {
      method: "POST",
      token: student1.token
    });
    assert.equal(closedVote.status, 400);

    const invalidVoteId = await apiRequest("/cuisines/bad-id/vote", {
      method: "POST",
      token: student1.token
    });
    assert.equal(invalidVoteId.status, 400);

    const missingVoteId = await apiRequest(`/cuisines/${new mongoose.Types.ObjectId()}/vote`, {
      method: "POST",
      token: student1.token
    });
    assert.equal(missingVoteId.status, 404);
  });

  test("Vote removal, ownership, and sort=votes ordering: keeps voteCount >= 0 and stays consistent", async () => {
    // student1 has NOT voted on requestIds[2] (only student2 voted on it)
    const removeOther = await apiRequest(`/cuisines/${requestIds[2]}/vote`, {
      method: "DELETE",
      token: student1.token
    });
    assert.equal(removeOther.status, 404);

    // student2 removes their own vote on requestIds[2] -> voteCount drops to 0
    const removeOwn = await apiRequest(`/cuisines/${requestIds[2]}/vote`, {
      method: "DELETE",
      token: student2.token
    });
    assert.equal(removeOwn.status, 200);
    assert.equal(removeOwn.data.voteCount, 0);

    // Removing again returns 404 and never makes voteCount negative
    const removeAgain = await apiRequest(`/cuisines/${requestIds[2]}/vote`, {
      method: "DELETE",
      token: student2.token
    });
    assert.equal(removeAgain.status, 404);

    // Remove student1's vote on requestIds[1] so only requestIds[0] has 2 votes for sort & analytics verification
    const removeReq1 = await apiRequest(`/cuisines/${requestIds[1]}/vote`, {
      method: "DELETE",
      token: student1.token
    });
    assert.equal(removeReq1.status, 200);
    assert.equal(removeReq1.data.voteCount, 0);

    const byVotes = await apiRequest(
      `/cuisines?campus=${encodeURIComponent(primaryCampus)}&sort=votes`
    );
    assert.equal(byVotes.status, 200);
    assert.equal(byVotes.data.requests[0]._id, requestIds[0]);
    assert.equal(byVotes.data.requests[0].voteCount, 2);
    for (let i = 0; i < byVotes.data.requests.length - 1; i += 1) {
      assert.ok(
        byVotes.data.requests[i].voteCount >= byVotes.data.requests[i + 1].voteCount,
        "sort=votes should order voteCount descending"
      );
    }

    const invalidDeleteId = await apiRequest("/cuisines/bad-id/vote", {
      method: "DELETE",
      token: student1.token
    });
    assert.equal(invalidDeleteId.status, 400);

    const missingDeleteId = await apiRequest(`/cuisines/${new mongoose.Types.ObjectId()}/vote`, {
      method: "DELETE",
      token: student1.token
    });
    assert.equal(missingDeleteId.status, 404);

    // Consistency check between Vote collection and CuisineRequest.voteCount
    const req0Doc = await CuisineRequest.findById(requestIds[0]).lean();
    const req0Votes = await Vote.countDocuments({ request: requestIds[0] });
    assert.equal(req0Doc.voteCount, 2);
    assert.equal(req0Votes, 2);
  });

  test("Demand analytics (/api/cuisines/analytics/summary): verifies aggregations, all 5 budget buckets, filters, and validation", async () => {
    const filtered = await apiRequest(
      `/cuisines/analytics/summary?campus=${encodeURIComponent(primaryCampus.toLowerCase())}&limit=2`
    );
    assert.equal(filtered.status, 200);
    assert.equal(filtered.data.totalRequests, 5);
    assert.equal(filtered.data.totalVotes, 2);
    assert.equal(filtered.data.averageBudget, 190);
    assert.equal(filtered.data.topCuisines.length, 2);
    assert.equal(filtered.data.topCuisines[0].cuisine.toLowerCase(), "chinese");
    assert.equal(filtered.data.topCuisines[0].requests, 2);
    assert.equal(filtered.data.topCuisines[0].votes, 2);
    assert.equal(filtered.data.topDishes.length, 2);
    assert.equal(filtered.data.topDishes[0].dish, "Noodles");
    assert.equal(filtered.data.topDishes[0].votes, 2);
    assert.deepEqual(filtered.data.budgetDistribution, [
      { range: "Under 100", requests: 1, votes: 0 },
      { range: "100-150", requests: 1, votes: 2 },
      { range: "150-200", requests: 1, votes: 0 },
      { range: "200-300", requests: 1, votes: 0 },
      { range: "300+", requests: 1, votes: 0 }
    ]);
    assert.deepEqual(filtered.data.campusBreakdown, [
      { campus: primaryCampus, requests: 5, votes: 2 }
    ]);

    const allAnalytics = await apiRequest("/cuisines/analytics/summary");
    assert.equal(allAnalytics.status, 200);
    assert.equal(allAnalytics.data.campus, "all");
    assert.ok(allAnalytics.data.totalRequests >= 6);
    assert.ok(allAnalytics.data.totalVotes >= 2);
    assert.equal(typeof allAnalytics.data.averageBudget, "number");
    assert.ok(allAnalytics.data.averageBudget > 0);
    assert.ok(allAnalytics.data.campusBreakdown.some((c) => c.campus === secondaryCampus && c.requests === 1));

    const emptyCampus = await apiRequest(
      `/cuisines/analytics/summary?campus=${encodeURIComponent(`Empty Campus ${suffix}`)}`
    );
    assert.equal(emptyCampus.status, 200);
    assert.equal(emptyCampus.data.totalRequests, 0);
    assert.equal(emptyCampus.data.totalVotes, 0);
    assert.equal(emptyCampus.data.averageBudget, 0);
    assert.deepEqual(emptyCampus.data.topCuisines, []);
    assert.deepEqual(emptyCampus.data.topDishes, []);
    assert.deepEqual(emptyCampus.data.campusBreakdown, []);
    assert.deepEqual(emptyCampus.data.budgetDistribution, [
      { range: "Under 100", requests: 0, votes: 0 },
      { range: "100-150", requests: 0, votes: 0 },
      { range: "150-200", requests: 0, votes: 0 },
      { range: "200-300", requests: 0, votes: 0 },
      { range: "300+", requests: 0, votes: 0 }
    ]);

    const badQueries = [
      "/cuisines/analytics/summary?limit=0",
      "/cuisines/analytics/summary?limit=51",
      "/cuisines/analytics/summary?limit=abc",
      "/cuisines/analytics/summary?campus="
    ];
    for (const path of badQueries) {
      const res = await apiRequest(path);
      assert.equal(res.status, 400, `${path} should return 400`);
    }
  });

  test("Demand analytics (/api/demand/analytics): verifies filtered, unfiltered, empty campus, and invalid query handling", async () => {
    const filtered = await apiRequest(
      `/demand/analytics?campus=${encodeURIComponent(primaryCampus.toLowerCase())}&limit=2`
    );
    assert.equal(filtered.status, 200);
    assert.equal(filtered.data.campus, primaryCampus.toLowerCase());
    assert.equal(filtered.data.totalRequests, 5);
    assert.equal(filtered.data.totalVotes, 2);
    assert.equal(filtered.data.averageBudget, 190);
    assert.equal(filtered.data.topCuisines.length, 2);
    assert.equal(filtered.data.topCuisines[0].cuisine.toLowerCase(), "chinese");
    assert.equal(filtered.data.topCuisines[0].requests, 2);
    assert.equal(filtered.data.topCuisines[0].votes, 2);
    assert.equal(filtered.data.topDishes.length, 2);
    assert.equal(filtered.data.topDishes[0].dish, "Noodles");
    assert.equal(filtered.data.topDishes[0].votes, 2);
    assert.deepEqual(filtered.data.budgetDistribution, [
      { range: "Under 100", requests: 1, votes: 0 },
      { range: "100-150", requests: 1, votes: 2 },
      { range: "150-200", requests: 1, votes: 0 },
      { range: "200-300", requests: 1, votes: 0 },
      { range: "300+", requests: 1, votes: 0 }
    ]);
    assert.deepEqual(filtered.data.campusBreakdown, [
      { campus: primaryCampus, requests: 5, votes: 2 }
    ]);

    const unfiltered = await apiRequest("/demand/analytics");
    assert.equal(unfiltered.status, 200);
    assert.equal(unfiltered.data.campus, "all");
    assert.ok(unfiltered.data.totalRequests >= 6);
    assert.ok(unfiltered.data.totalVotes >= 2);
    assert.equal(typeof unfiltered.data.averageBudget, "number");
    assert.ok(unfiltered.data.averageBudget > 0);
    assert.ok(
      unfiltered.data.campusBreakdown.some(
        (c) => c.campus === secondaryCampus && c.requests === 1
      )
    );

    const emptyCampus = await apiRequest(
      `/demand/analytics?campus=${encodeURIComponent(`Empty Campus ${suffix}`)}`
    );
    assert.equal(emptyCampus.status, 200);
    assert.equal(emptyCampus.data.totalRequests, 0);
    assert.equal(emptyCampus.data.totalVotes, 0);
    assert.equal(emptyCampus.data.averageBudget, 0);
    assert.deepEqual(emptyCampus.data.topCuisines, []);
    assert.deepEqual(emptyCampus.data.topDishes, []);
    assert.deepEqual(emptyCampus.data.campusBreakdown, []);
    assert.deepEqual(emptyCampus.data.budgetDistribution, [
      { range: "Under 100", requests: 0, votes: 0 },
      { range: "100-150", requests: 0, votes: 0 },
      { range: "150-200", requests: 0, votes: 0 },
      { range: "200-300", requests: 0, votes: 0 },
      { range: "300+", requests: 0, votes: 0 }
    ]);

    const badQueries = [
      "/demand/analytics?limit=0",
      "/demand/analytics?limit=51",
      "/demand/analytics?limit=abc",
      "/demand/analytics?limit=1.5",
      "/demand/analytics?campus="
    ];
    for (const path of badQueries) {
      const res = await apiRequest(path);
      assert.equal(res.status, 400, `${path} should return 400`);
      assert.equal(typeof res.data.message, "string");
    }
  });
});
