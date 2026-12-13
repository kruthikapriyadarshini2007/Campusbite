import "dotenv/config";
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import app from "../src/app.js";
import connectDB, { disconnectDB } from "../src/config/db.js";
import Student from "../src/models/Student.js";
import Group from "../src/models/Group.js";
import Restaurant from "../src/models/Restaurant.js";
import Food from "../src/models/Food.js";

let server;
let baseUrl;

const createdStudentIds = [];
const createdGroupIds = [];
const createdRestaurantIds = [];
const createdFoodIds = [];

async function apiRequest(path, { method = "GET", token, body, rawBody } = {}) {
  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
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
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}/api`;
});

after(async () => {
  if (createdFoodIds.length > 0) {
    await Food.deleteMany({ _id: { $in: createdFoodIds } });
  }
  if (createdRestaurantIds.length > 0) {
    await Restaurant.deleteMany({ _id: { $in: createdRestaurantIds } });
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

describe("CampusBite Core Backend API", () => {
  const suffix = Date.now();
  let student1Token;
  let student1Id;
  let student2Token;
  let student3Token;
  let groupId;
  let groupInviteCode;
  let createdRestaurantId;

  test("GET /api/health returns ok and connected database status", async () => {
    const res = await apiRequest("/health");
    assert.equal(res.status, 200);
    assert.equal(res.data.status, "ok");
    assert.equal(res.data.service, "campusbite-api");
    assert.equal(res.data.database, "connected");
  });

  test("404 and malformed JSON error handling work predictably", async () => {
    const notFound = await apiRequest("/does-not-exist");
    assert.equal(notFound.status, 404);
    assert.equal(notFound.data.success, false);

    const badJson = await apiRequest("/auth/login", {
      method: "POST",
      rawBody: "{ invalid json"
    });
    assert.equal(badJson.status, 400);
    assert.equal(badJson.data.success, false);
  });

  test("POST /api/auth/signup registers student without exposing passwordHash", async () => {
    const res = await apiRequest("/auth/signup", {
      method: "POST",
      body: {
        name: "Test Student One",
        email: `student1_${suffix}@sru.edu.in`,
        password: "Password123",
        campus: "SR University",
        preferredCuisines: ["Chinese", "South Indian"],
        dietaryPreference: "vegetarian",
        usualBudget: 150
      }
    });

    assert.equal(res.status, 201);
    assert.equal(res.data.success, true);
    assert.ok(res.data.token);
    assert.equal(res.data.student.email, `student1_${suffix}@sru.edu.in`);
    assert.equal(res.data.student.passwordHash, undefined);

    student1Token = res.data.token;
    student1Id = res.data.student._id;
    createdStudentIds.push(student1Id);
  });

  test("POST /api/auth/signup rejects duplicate email and invalid input", async () => {
    const dup = await apiRequest("/auth/signup", {
      method: "POST",
      body: {
        name: "Duplicate Student",
        email: `student1_${suffix}@sru.edu.in`,
        password: "Password123"
      }
    });
    assert.equal(dup.status, 409);

    const invalid = await apiRequest("/auth/signup", {
      method: "POST",
      body: {
        name: "Bad Email",
        email: "not-an-email",
        password: "123"
      }
    });
    assert.equal(invalid.status, 400);
  });

  test("POST /api/auth/login authenticates valid user and rejects wrong password", async () => {
    const bad = await apiRequest("/auth/login", {
      method: "POST",
      body: {
        email: `student1_${suffix}@sru.edu.in`,
        password: "WrongPassword"
      }
    });
    assert.equal(bad.status, 401);

    const ok = await apiRequest("/auth/login", {
      method: "POST",
      body: {
        email: `student1_${suffix}@sru.edu.in`,
        password: "Password123"
      }
    });
    assert.equal(ok.status, 200);
    assert.ok(ok.data.token);
    assert.equal(ok.data.student.passwordHash, undefined);
  });

  test("Protected student profile endpoints require auth and allow updates", async () => {
    const unauth = await apiRequest("/students/me");
    assert.equal(unauth.status, 401);

    const me = await apiRequest("/students/me", { token: student1Token });
    assert.equal(me.status, 200);
    assert.equal(me.data.student._id, student1Id);
    assert.equal(me.data.student.passwordHash, undefined);

    const update = await apiRequest("/students/me", {
      method: "PUT",
      token: student1Token,
      body: {
        usualBudget: 180,
        preferredCuisines: ["Chinese", "Biryani"]
      }
    });
    assert.equal(update.status, 200);
    assert.equal(update.data.student.usualBudget, 180);
    assert.deepEqual(update.data.student.preferredCuisines, ["Chinese", "Biryani"]);
  });

  test("Restaurant APIs support listing, creation (protected), details, and ID validation", async () => {
    const unauthCreate = await apiRequest("/restaurants", {
      method: "POST",
      body: { name: "Blocked", campus: "SR University" }
    });
    assert.equal(unauthCreate.status, 401);

    const created = await apiRequest("/restaurants", {
      method: "POST",
      token: student1Token,
      body: {
        name: `Test Kitchen ${suffix}`,
        description: "Test restaurant for automated integration suite",
        campus: "SR University",
        cuisines: ["Chinese", "South Indian"],
        address: "Near Block A",
        rating: 4.5,
        isAvailable: true,
        isDemoData: true
      }
    });
    assert.equal(created.status, 201);
    createdRestaurantId = created.data.restaurant._id;
    createdRestaurantIds.push(createdRestaurantId);

    const list = await apiRequest("/restaurants?campus=SR%20University&cuisine=Chinese");
    assert.equal(list.status, 200);
    assert.ok(list.data.restaurants.some((r) => r._id === createdRestaurantId));

    const detail = await apiRequest(`/restaurants/${createdRestaurantId}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.data.restaurant._id, createdRestaurantId);

    const invalidId = await apiRequest("/restaurants/not-an-object-id");
    assert.equal(invalidId.status, 400);

    const missingId = await apiRequest(`/restaurants/${new mongoose.Types.ObjectId()}`);
    assert.equal(missingId.status, 404);
  });

  test("Food discovery and budget filtering APIs return matching DB items", async () => {
    const food1 = await apiRequest("/food", {
      method: "POST",
      token: student1Token,
      body: {
        name: `Test Noodles ${suffix}`,
        restaurant: createdRestaurantId,
        cuisine: "Chinese",
        price: 120,
        dietaryType: "vegetarian",
        isAvailable: true,
        isDemoData: true
      }
    });
    assert.equal(food1.status, 201);
    createdFoodIds.push(food1.data.food._id);

    const food2 = await apiRequest("/food", {
      method: "POST",
      token: student1Token,
      body: {
        name: `Test Expensive Platter ${suffix}`,
        restaurant: createdRestaurantId,
        cuisine: "Chinese",
        price: 260,
        dietaryType: "non-vegetarian",
        isAvailable: true,
        isDemoData: true
      }
    });
    assert.equal(food2.status, 201);
    createdFoodIds.push(food2.data.food._id);

    const filtered = await apiRequest(
      `/food?cuisine=Chinese&maxPrice=150&veg=true&restaurant=${createdRestaurantId}`
    );
    assert.equal(filtered.status, 200);
    assert.equal(filtered.data.foods.length, 1);
    assert.equal(filtered.data.foods[0]._id, food1.data.food._id);

    const searched = await apiRequest(`/food?search=Noodles%20${suffix}`);
    assert.equal(searched.status, 200);
    assert.equal(searched.data.foods.length, 1);

    const badRange = await apiRequest("/food?minPrice=200&maxPrice=100");
    assert.equal(badRange.status, 400);

    const badFoodId = await apiRequest("/food/invalid-id");
    assert.equal(badFoodId.status, 400);
  });

  test("GroupBite end-to-end: create, join, duplicate check, invalid code, preferences, budget, suggestions", async () => {
    // Register second & third student
    const s2 = await apiRequest("/auth/signup", {
      method: "POST",
      body: {
        name: "Test Student Two",
        email: `student2_${suffix}@sru.edu.in`,
        password: "Password123",
        campus: "SR University",
        preferredCuisines: ["Chinese"],
        dietaryPreference: "no-preference",
        usualBudget: 160
      }
    });
    assert.equal(s2.status, 201);
    student2Token = s2.data.token;
    createdStudentIds.push(s2.data.student._id);

    const s3 = await apiRequest("/auth/signup", {
      method: "POST",
      body: {
        name: "Outsider Student",
        email: `student3_${suffix}@sru.edu.in`,
        password: "Password123"
      }
    });
    assert.equal(s3.status, 201);
    student3Token = s3.data.token;
    createdStudentIds.push(s3.data.student._id);

    // Create group
    const createdGroup = await apiRequest("/groups", {
      method: "POST",
      token: student1Token,
      body: {
        name: `Lunch Squad ${suffix}`,
        campus: "SR University",
        mealTime: "13:00",
        budget: 140,
        preferredCuisines: ["Chinese"],
        dietaryPreference: "vegetarian"
      }
    });
    assert.equal(createdGroup.status, 201);
    assert.ok(createdGroup.data.group.inviteCode);
    assert.equal(createdGroup.data.budgetSummary.combinedBudget, 140);

    groupId = createdGroup.data.group._id;
    groupInviteCode = createdGroup.data.group.inviteCode;
    createdGroupIds.push(groupId);

    // Invalid invite code
    const badCode = await apiRequest("/groups/join", {
      method: "POST",
      token: student2Token,
      body: { inviteCode: "NOPE99" }
    });
    assert.equal(badCode.status, 404);

    // Join valid group
    const joined = await apiRequest("/groups/join", {
      method: "POST",
      token: student2Token,
      body: {
        inviteCode: groupInviteCode,
        budget: 160,
        preferredCuisines: ["Chinese"],
        dietaryPreference: "no-preference"
      }
    });
    assert.equal(joined.status, 200);
    assert.equal(joined.data.budgetSummary.memberCount, 2);
    assert.equal(joined.data.budgetSummary.combinedBudget, 300);

    // Prevent duplicate join
    const dupJoin = await apiRequest("/groups/join", {
      method: "POST",
      token: student2Token,
      body: { inviteCode: groupInviteCode }
    });
    assert.equal(dupJoin.status, 409);

    // Non-member cannot read private group
    const outsiderRead = await apiRequest(`/groups/${groupId}`, { token: student3Token });
    assert.equal(outsiderRead.status, 403);

    // Update preferences & recalculate combined budget
    const prefUpdate = await apiRequest(`/groups/${groupId}/preferences`, {
      method: "PUT",
      token: student2Token,
      body: {
        budget: 200,
        preferredCuisines: ["Chinese", "South Indian"],
        note: "Prefer quick prep"
      }
    });
    assert.equal(prefUpdate.status, 200);
    assert.equal(prefUpdate.data.budgetSummary.combinedBudget, 340);

    // Suggestions use real DB food & restaurant data
    const suggestions = await apiRequest(`/groups/${groupId}/suggestions`, {
      token: student1Token
    });
    assert.equal(suggestions.status, 200);
    assert.equal(suggestions.data.budgetSummary.combinedBudget, 340);
    assert.equal(suggestions.data.liveOrderingSupported, false);
    assert.ok(Array.isArray(suggestions.data.suggestions));
    assert.ok(suggestions.data.suggestions.length >= 1);
    assert.ok(Array.isArray(suggestions.data.memberSuggestions));
    assert.equal(suggestions.data.memberSuggestions.length, 2);
  });

  test("Swiggy integration status reports unavailability honestly without faking live data", async () => {
    const statusRes = await apiRequest("/integrations/swiggy/status");
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.data.integration.liveAvailable, false);

    const insightsRes = await apiRequest("/integrations/swiggy/partner-insights?campus=SR%20University");
    assert.equal(insightsRes.status, 200);
    assert.equal(insightsRes.data.liveSwiggyData, false);
    assert.ok(Array.isArray(insightsRes.data.partnerOpportunities));
  });

  test("Existing CampusCravings routes remain intact", async () => {
    const list = await apiRequest("/cuisines?campus=SR%20University");
    assert.equal(list.status, 200);
    assert.ok(Array.isArray(list.data.requests));

    const analytics = await apiRequest("/cuisines/analytics/summary?campus=SR%20University");
    assert.equal(analytics.status, 200);
    assert.equal(analytics.data.campus, "SR University");
  });
});
