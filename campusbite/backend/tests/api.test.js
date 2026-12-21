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

async function createUserWithRole({ name, email, password, role }) {
  const signupRes = await apiRequest("/auth/signup", {
    method: "POST",
    body: { name, email, password, campus: "SR University" }
  });
  assert.equal(signupRes.status, 201);
  const userId = signupRes.data.student._id;
  createdStudentIds.push(userId);

  if (role && role !== "student") {
    await Student.findByIdAndUpdate(userId, { $set: { role } });
  }

  const loginRes = await apiRequest("/auth/login", {
    method: "POST",
    body: { email, password }
  });
  assert.equal(loginRes.status, 200);
  return {
    id: userId,
    token: loginRes.data.token,
    student: loginRes.data.student
  };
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
  let owner1Token;
  let owner1Id;
  let owner2Token;
  let adminToken;
  let groupId;
  let groupInviteCode;
  let owner1RestaurantId;
  let owner2RestaurantId;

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

  test("POST /api/auth/signup registers student, forces student role, and hides passwordHash", async () => {
    const res = await apiRequest("/auth/signup", {
      method: "POST",
      body: {
        name: "Test Student One",
        email: `student1_${suffix}@sru.edu.in`,
        password: "Password123",
        role: "admin",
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
    assert.equal(res.data.student.role, "student");
    assert.equal(res.data.student.passwordHash, undefined);

    student1Token = res.data.token;
    student1Id = res.data.student._id;
    createdStudentIds.push(student1Id);

    const ownerAttempt = await apiRequest("/auth/signup", {
      method: "POST",
      body: {
        name: "Role Spoof Student",
        email: `spoof_${suffix}@sru.edu.in`,
        password: "Password123",
        role: "restaurant_owner"
      }
    });
    assert.equal(ownerAttempt.status, 201);
    assert.equal(ownerAttempt.data.student.role, "student");
    createdStudentIds.push(ownerAttempt.data.student._id);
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

  test("Protected student profile endpoints require auth and prevent role escalation", async () => {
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
        preferredCuisines: ["Chinese", "Biryani"],
        role: "admin"
      }
    });
    assert.equal(update.status, 200);
    assert.equal(update.data.student.usualBudget, 180);
    assert.deepEqual(update.data.student.preferredCuisines, ["Chinese", "Biryani"]);
    assert.equal(update.data.student.role, "student");
  });

  test("Restaurant APIs enforce roles, ownership, demo-data protection, listing, details, and ID validation", async () => {
    const owner1 = await createUserWithRole({
      name: "Owner One",
      email: `owner1_${suffix}@sru.edu.in`,
      password: "Password123",
      role: "restaurant_owner"
    });
    owner1Token = owner1.token;
    owner1Id = owner1.id;

    const owner2 = await createUserWithRole({
      name: "Owner Two",
      email: `owner2_${suffix}@sru.edu.in`,
      password: "Password123",
      role: "restaurant_owner"
    });
    owner2Token = owner2.token;

    const adminUser = await createUserWithRole({
      name: "Admin User",
      email: `admin_${suffix}@sru.edu.in`,
      password: "Password123",
      role: "admin"
    });
    adminToken = adminUser.token;

    const unauthCreate = await apiRequest("/restaurants", {
      method: "POST",
      body: { name: "Blocked", campus: "SR University" }
    });
    assert.equal(unauthCreate.status, 401);

    const studentCreate = await apiRequest("/restaurants", {
      method: "POST",
      token: student1Token,
      body: { name: "Student Blocked Kitchen", campus: "SR University" }
    });
    assert.equal(studentCreate.status, 403);

    const ownerCreated = await apiRequest("/restaurants", {
      method: "POST",
      token: owner1Token,
      body: {
        name: `Test Kitchen ${suffix}`,
        description: "Test restaurant for automated integration suite",
        campus: "SR University",
        cuisines: ["Chinese", "South Indian"],
        address: "Near Block A",
        rating: 4.5,
        isAvailable: true,
        owner: student1Id,
        isDemoData: true
      }
    });
    assert.equal(ownerCreated.status, 201);
    assert.equal(ownerCreated.data.restaurant.owner, owner1Id);
    assert.equal(ownerCreated.data.restaurant.createdBy, owner1Id);
    assert.equal(ownerCreated.data.restaurant.isDemoData, false);
    owner1RestaurantId = ownerCreated.data.restaurant._id;
    createdRestaurantIds.push(owner1RestaurantId);

    const owner2Created = await apiRequest("/restaurants", {
      method: "POST",
      token: owner2Token,
      body: {
        name: `Owner Two Kitchen ${suffix}`,
        campus: "SR University",
        cuisines: ["Chinese"]
      }
    });
    assert.equal(owner2Created.status, 201);
    owner2RestaurantId = owner2Created.data.restaurant._id;
    createdRestaurantIds.push(owner2RestaurantId);

    const adminCreated = await apiRequest("/restaurants", {
      method: "POST",
      token: adminToken,
      body: {
        name: `Admin Demo Kitchen ${suffix}`,
        campus: "SR University",
        cuisines: ["South Indian"],
        isDemoData: true
      }
    });
    assert.equal(adminCreated.status, 201);
    assert.equal(adminCreated.data.restaurant.isDemoData, true);
    createdRestaurantIds.push(adminCreated.data.restaurant._id);

    const list = await apiRequest("/restaurants?campus=SR%20University&cuisine=Chinese");
    assert.equal(list.status, 200);
    assert.ok(list.data.restaurants.some((r) => r._id === owner1RestaurantId));

    const detail = await apiRequest(`/restaurants/${owner1RestaurantId}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.data.restaurant._id, owner1RestaurantId);

    const invalidId = await apiRequest("/restaurants/not-an-object-id");
    assert.equal(invalidId.status, 400);

    const missingId = await apiRequest(`/restaurants/${new mongoose.Types.ObjectId()}`);
    assert.equal(missingId.status, 404);
  });

  test("Food discovery enforces RBAC/ownership and budget filtering returns matching DB items", async () => {
    const unauthFood = await apiRequest("/food", {
      method: "POST",
      body: {
        name: "Unauth Noodles",
        restaurant: owner1RestaurantId,
        cuisine: "Chinese",
        price: 100
      }
    });
    assert.equal(unauthFood.status, 401);

    const studentFood = await apiRequest("/food", {
      method: "POST",
      token: student1Token,
      body: {
        name: "Student Forbidden Noodles",
        restaurant: owner1RestaurantId,
        cuisine: "Chinese",
        price: 100
      }
    });
    assert.equal(studentFood.status, 403);

    const crossOwnerFood = await apiRequest("/food", {
      method: "POST",
      token: owner1Token,
      body: {
        name: "Cross Owner Intrusion",
        restaurant: owner2RestaurantId,
        cuisine: "Chinese",
        price: 110
      }
    });
    assert.equal(crossOwnerFood.status, 403);

    const food1 = await apiRequest("/food", {
      method: "POST",
      token: owner1Token,
      body: {
        name: `Test Noodles ${suffix}`,
        restaurant: owner1RestaurantId,
        cuisine: "Chinese",
        price: 120,
        dietaryType: "vegetarian",
        isAvailable: true,
        isDemoData: true
      }
    });
    assert.equal(food1.status, 201);
    assert.equal(food1.data.food.isDemoData, false);
    createdFoodIds.push(food1.data.food._id);

    const food2 = await apiRequest("/food", {
      method: "POST",
      token: owner1Token,
      body: {
        name: `Test Expensive Platter ${suffix}`,
        restaurant: owner1RestaurantId,
        cuisine: "Chinese",
        price: 260,
        dietaryType: "non-vegetarian",
        isAvailable: true
      }
    });
    assert.equal(food2.status, 201);
    createdFoodIds.push(food2.data.food._id);

    const adminFood = await apiRequest("/food", {
      method: "POST",
      token: adminToken,
      body: {
        name: `Admin Verified Dish ${suffix}`,
        restaurant: owner1RestaurantId,
        cuisine: "Chinese",
        price: 190,
        dietaryType: "vegetarian",
        isAvailable: true,
        isDemoData: true
      }
    });
    assert.equal(adminFood.status, 201);
    assert.equal(adminFood.data.food.isDemoData, true);
    createdFoodIds.push(adminFood.data.food._id);

    const filtered = await apiRequest(
      `/food?cuisine=Chinese&maxPrice=150&veg=true&restaurant=${owner1RestaurantId}`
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

    const noBodyJoin = await apiRequest("/groups/join", {
      method: "POST",
      token: student2Token
    });
    assert.equal(noBodyJoin.status, 400);
    assert.equal(noBodyJoin.data.success, false);
    assert.equal(noBodyJoin.data.message, "Invite code is required.");

    const nullBodyJoin = await apiRequest("/groups/join", {
      method: "POST",
      token: student2Token,
      rawBody: "null"
    });
    assert.equal(nullBodyJoin.status, 400);
    assert.equal(nullBodyJoin.data.success, false);
    assert.equal(nullBodyJoin.data.message, "Invalid JSON payload in request body.");

    const missingJoinCode = await apiRequest("/groups/join", {
      method: "POST",
      token: student2Token,
      body: {}
    });
    assert.equal(missingJoinCode.status, 400);

    const emptyJoinCode = await apiRequest("/groups/join", {
      method: "POST",
      token: student2Token,
      body: { inviteCode: "" }
    });
    assert.equal(emptyJoinCode.status, 400);

    const blankJoinCode = await apiRequest("/groups/join", {
      method: "POST",
      token: student2Token,
      body: { inviteCode: "   " }
    });
    assert.equal(blankJoinCode.status, 400);

    const badCode = await apiRequest("/groups/join", {
      method: "POST",
      token: student2Token,
      body: { inviteCode: "NOPE99" }
    });
    assert.equal(badCode.status, 404);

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

    const dupJoin = await apiRequest("/groups/join", {
      method: "POST",
      token: student2Token,
      body: { inviteCode: groupInviteCode }
    });
    assert.equal(dupJoin.status, 409);

    const outsiderRead = await apiRequest(`/groups/${groupId}`, { token: student3Token });
    assert.equal(outsiderRead.status, 403);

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

  test("POST /api/groups/:id/join requires a valid inviteCode and supports joining with the correct code", async () => {
    const missingCode = await apiRequest(`/groups/${groupId}/join`, {
      method: "POST",
      token: student3Token,
      body: {}
    });
    assert.equal(missingCode.status, 400);

    const blankCode = await apiRequest(`/groups/${groupId}/join`, {
      method: "POST",
      token: student3Token,
      body: { inviteCode: "   " }
    });
    assert.equal(blankCode.status, 400);

    const wrongCode = await apiRequest(`/groups/${groupId}/join`, {
      method: "POST",
      token: student3Token,
      body: { inviteCode: "WRONG1" }
    });
    assert.equal(wrongCode.status, 400);

    const stillOutsider = await apiRequest(`/groups/${groupId}`, { token: student3Token });
    assert.equal(stillOutsider.status, 403);

    const validJoinById = await apiRequest(`/groups/${groupId}/join`, {
      method: "POST",
      token: student3Token,
      body: {
        inviteCode: groupInviteCode.toLowerCase(),
        budget: 120,
        preferredCuisines: ["South Indian"],
        dietaryPreference: "vegetarian"
      }
    });
    assert.equal(validJoinById.status, 200);
    assert.equal(validJoinById.data.budgetSummary.memberCount, 3);
    assert.equal(validJoinById.data.budgetSummary.combinedBudget, 460);
  });

  test("GroupBite meal suggestions match campus case-insensitively and exclude mismatched campuses", async () => {
    const otherCampusFood = await Food.create({
      name: `Other Campus Exclusive Dish ${suffix}`,
      campus: "Other Campus",
      cuisine: "Chinese",
      price: 90,
      dietaryType: "vegetarian",
      isAvailable: true,
      isDemoData: true
    });
    createdFoodIds.push(otherCampusFood._id);

    const caseInsensitiveGroup = await apiRequest("/groups", {
      method: "POST",
      token: student1Token,
      body: {
        name: `Lowercase SRU Group ${suffix}`,
        campus: "sr university",
        budget: 200,
        preferredCuisines: ["Chinese"],
        dietaryPreference: "vegetarian"
      }
    });
    assert.equal(caseInsensitiveGroup.status, 201);
    createdGroupIds.push(caseInsensitiveGroup.data.group._id);

    const matchedRes = await apiRequest(
      `/groups/${caseInsensitiveGroup.data.group._id}/suggestions`,
      { token: student1Token }
    );
    assert.equal(matchedRes.status, 200);
    assert.ok(matchedRes.data.suggestions.length >= 1);
    assert.ok(
      matchedRes.data.suggestions.every((item) => item.campus.toLowerCase() === "sr university")
    );
    assert.ok(
      matchedRes.data.suggestions.every((item) => item._id !== otherCampusFood._id.toString())
    );

    const mismatchedGroup = await apiRequest("/groups", {
      method: "POST",
      token: student1Token,
      body: {
        name: `Mismatched Campus Group ${suffix}`,
        campus: "warangal",
        budget: 200,
        preferredCuisines: ["Chinese"],
        dietaryPreference: "vegetarian"
      }
    });
    assert.equal(mismatchedGroup.status, 201);
    createdGroupIds.push(mismatchedGroup.data.group._id);

    const mismatchedRes = await apiRequest(
      `/groups/${mismatchedGroup.data.group._id}/suggestions`,
      { token: student1Token }
    );
    assert.equal(mismatchedRes.status, 200);
    assert.equal(mismatchedRes.data.campus, "warangal");
    assert.equal(mismatchedRes.data.suggestions.length, 0);
    assert.equal(mismatchedRes.data.restaurantOptions.length, 0);
    assert.equal(mismatchedRes.data.memberSuggestions[0].recommendations.length, 0);
    assert.equal(
      mismatchedRes.data.note,
      "No available food records found in the database for this campus yet."
    );
  });

  test("Signup campus value is saved and propagated when creating a group", async () => {
    const campusStudentRes = await apiRequest("/auth/signup", {
      method: "POST",
      body: {
        name: "Campus Propagation Student",
        email: `campus_prop_${suffix}@sru.edu.in`,
        password: "Password123",
        college: "SR University",
        campus: "  SR University  "
      }
    });
    assert.equal(campusStudentRes.status, 201);
    assert.equal(campusStudentRes.data.student.campus, "SR University");
    createdStudentIds.push(campusStudentRes.data.student._id);

    const propagatedGroupRes = await apiRequest("/groups", {
      method: "POST",
      token: campusStudentRes.data.token,
      body: {
        name: `Inherited Campus Group ${suffix}`,
        budget: 200,
        preferredCuisines: ["Chinese"],
        dietaryPreference: "vegetarian"
      }
    });
    assert.equal(propagatedGroupRes.status, 201);
    assert.equal(propagatedGroupRes.data.group.campus, "SR University");
    createdGroupIds.push(propagatedGroupRes.data.group._id);

    const suggestionsRes = await apiRequest(
      `/groups/${propagatedGroupRes.data.group._id}/suggestions`,
      { token: campusStudentRes.data.token }
    );
    assert.equal(suggestionsRes.status, 200);
    assert.equal(suggestionsRes.data.campus, "SR University");
    assert.ok(suggestionsRes.data.suggestions.length >= 1);
    assert.ok(
      suggestionsRes.data.suggestions.every((item) => item.campus === "SR University")
    );

    const customCampusStudentRes = await apiRequest("/auth/signup", {
      method: "POST",
      body: {
        name: "Custom Campus Student",
        email: `campus_custom_${suffix}@example.edu`,
        password: "Password123",
        college: "Example College",
        campus: "Custom Test Campus"
      }
    });
    assert.equal(customCampusStudentRes.status, 201);
    assert.equal(customCampusStudentRes.data.student.campus, "Custom Test Campus");
    createdStudentIds.push(customCampusStudentRes.data.student._id);

    const customGroupRes = await apiRequest("/groups", {
      method: "POST",
      token: customCampusStudentRes.data.token,
      body: {
        name: `Custom Inherited Campus Group ${suffix}`,
        budget: 200
      }
    });
    assert.equal(customGroupRes.status, 201);
    assert.equal(customGroupRes.data.group.campus, "Custom Test Campus");
    createdGroupIds.push(customGroupRes.data.group._id);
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
