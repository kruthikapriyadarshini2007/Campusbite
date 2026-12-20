import crypto from "crypto";
import Group from "../models/Group.js";
import Food from "../models/Food.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../middleware/errorMiddleware.js";
import {
  assertValidObjectId,
  escapeRegex,
  parseNonNegativeNumber,
  sanitizeStringArray
} from "../utils/validators.js";

const DIETARY_ENUM = ["vegetarian", "non-vegetarian", "vegan", "no-preference"];

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

async function generateUniqueInviteCode() {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const bytes = crypto.randomBytes(6);
    let code = "";
    for (let i = 0; i < 6; i += 1) {
      code += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
    }
    const exists = await Group.exists({ inviteCode: code });
    if (!exists) {
      return code;
    }
  }
  throw new ApiError(500, "Could not generate a unique group invite code.");
}

function buildBudgetSummary(group) {
  const prefs = group.memberPreferences || [];
  const memberCount = Math.max(group.members?.length || 0, prefs.length);
  const budgets = prefs
    .map((p) => Number(p.budget))
    .filter((b) => Number.isFinite(b) && b > 0);
  const combinedBudget = Math.round(
    prefs.reduce((sum, p) => {
      const b = Number(p.budget);
      return Number.isFinite(b) && b >= 0 ? sum + b : sum;
    }, 0) * 100
  ) / 100;

  return {
    memberCount,
    membersWithBudget: budgets.length,
    combinedBudget,
    averageBudget: memberCount > 0
      ? Math.round((combinedBudget / memberCount) * 100) / 100
      : 0
  };
}

function populateGroupQuery(query) {
  return query
    .populate("createdBy", "name email campus")
    .populate("members", "name email campus dietaryPreference preferredCuisines usualBudget")
    .populate("memberPreferences.student", "name email campus");
}

function isGroupMember(group, studentId) {
  const target = studentId.toString();
  return (group.members || []).some((m) => {
    const id = m?._id ? m._id.toString() : m.toString();
    return id === target;
  });
}

function buildPreferenceEntry(student, body = {}) {
  let budget = student.usualBudget ?? 0;
  if (body.budget !== undefined) {
    budget = parseNonNegativeNumber(body.budget, "budget");
  }

  let preferredCuisines = student.preferredCuisines || [];
  if (body.preferredCuisines !== undefined) {
    preferredCuisines = sanitizeStringArray(body.preferredCuisines, "preferredCuisines");
  }

  let dietaryPreference = student.dietaryPreference || "no-preference";
  if (body.dietaryPreference !== undefined) {
    if (!DIETARY_ENUM.includes(body.dietaryPreference)) {
      throw new ApiError(
        400,
        `dietaryPreference must be one of: ${DIETARY_ENUM.join(", ")}.`
      );
    }
    dietaryPreference = body.dietaryPreference;
  }

  let note = "";
  if (body.note !== undefined) {
    if (typeof body.note !== "string") {
      throw new ApiError(400, "note must be a string.");
    }
    note = body.note.trim().slice(0, 200);
  }

  return {
    student: student._id,
    preferredCuisines,
    dietaryPreference,
    budget,
    note,
    joinedAt: new Date()
  };
}

function isFoodCompatibleWithDietary(foodDietaryType, studentDietaryPreference) {
  if (!studentDietaryPreference || studentDietaryPreference === "no-preference") {
    return true;
  }
  if (studentDietaryPreference === "vegan") {
    return foodDietaryType === "vegan";
  }
  if (studentDietaryPreference === "vegetarian") {
    return foodDietaryType === "vegetarian" || foodDietaryType === "vegan";
  }
  if (studentDietaryPreference === "non-vegetarian") {
    return true;
  }
  return true;
}

export const createGroup = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const { name, campus, mealTime } = body;

  if (!name || typeof name !== "string" || !name.trim()) {
    throw new ApiError(400, "Group name is required.");
  }

  const resolvedCampus = typeof campus === "string" && campus.trim()
    ? campus.trim()
    : (req.student.campus || "SR University");

  const inviteCode = await generateUniqueInviteCode();
  const creatorPreference = buildPreferenceEntry(req.student, body);

  const group = new Group({
    name: name.trim(),
    campus: resolvedCampus,
    inviteCode,
    createdBy: req.student._id,
    members: [req.student._id],
    memberPreferences: [creatorPreference],
    mealTime: typeof mealTime === "string" ? mealTime.trim() : ""
  });

  group.recalculateCombinedBudget();
  await group.save();

  const populatedGroup = await populateGroupQuery(Group.findById(group._id)).lean();

  res.status(201).json({
    success: true,
    message: "Group created successfully.",
    group: populatedGroup,
    budgetSummary: buildBudgetSummary(populatedGroup)
  });
});

export const listMyGroups = asyncHandler(async (req, res) => {
  const groups = await populateGroupQuery(
    Group.find({ members: req.student._id }).sort({ createdAt: -1 })
  ).lean();

  res.json({
    success: true,
    count: groups.length,
    groups: groups.map((group) => ({
      ...group,
      budgetSummary: buildBudgetSummary(group)
    }))
  });
});

async function joinGroupInternal(group, student, body) {
  if (!group) {
    throw new ApiError(404, "Invalid invite code. Group not found.");
  }
  if (group.status !== "open") {
    throw new ApiError(400, "This group is closed and no longer accepting members.");
  }
  if (isGroupMember(group, student._id)) {
    throw new ApiError(409, "You are already a member of this group.");
  }

  const memberPreference = buildPreferenceEntry(student, body);
  group.members.push(student._id);
  group.memberPreferences.push(memberPreference);
  group.recalculateCombinedBudget();
  await group.save();

  return populateGroupQuery(Group.findById(group._id)).lean();
}

export const joinGroup = asyncHandler(async (req, res) => {
  const { inviteCode } = req.body || {};
  if (!inviteCode || typeof inviteCode !== "string" || !inviteCode.trim()) {
    throw new ApiError(400, "Invite code is required.");
  }

  const normalizedCode = inviteCode.trim().toUpperCase();
  const group = await Group.findOne({ inviteCode: normalizedCode });
  const populatedGroup = await joinGroupInternal(group, req.student, req.body);

  res.json({
    success: true,
    message: "Joined group successfully.",
    group: populatedGroup,
    budgetSummary: buildBudgetSummary(populatedGroup)
  });
});

export const joinGroupById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertValidObjectId(id, "group id");

  const { inviteCode } = req.body || {};
  if (!inviteCode || typeof inviteCode !== "string" || !inviteCode.trim()) {
    throw new ApiError(400, "Invite code is required.");
  }

  const group = await Group.findById(id);
  if (!group) {
    throw new ApiError(404, "Group not found.");
  }
  const supplied = inviteCode.trim().toUpperCase();
  if (supplied !== group.inviteCode) {
    throw new ApiError(400, "Invalid invite code for this group.");
  }

  const populatedGroup = await joinGroupInternal(group, req.student, req.body);

  res.json({
    success: true,
    message: "Joined group successfully.",
    group: populatedGroup,
    budgetSummary: buildBudgetSummary(populatedGroup)
  });
});

export const getGroupById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertValidObjectId(id, "group id");

  const group = await populateGroupQuery(Group.findById(id)).lean();
  if (!group) {
    throw new ApiError(404, "Group not found.");
  }

  if (!isGroupMember(group, req.student._id)) {
    throw new ApiError(403, "You must be a member of this group to view its details.");
  }

  res.json({
    success: true,
    group,
    budgetSummary: buildBudgetSummary(group)
  });
});

export const updateGroupPreferences = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertValidObjectId(id, "group id");

  const group = await Group.findById(id);
  if (!group) {
    throw new ApiError(404, "Group not found.");
  }
  if (!isGroupMember(group, req.student._id)) {
    throw new ApiError(403, "You must be a member of this group to update preferences.");
  }
  if (group.status !== "open") {
    throw new ApiError(400, "Cannot update preferences for a closed group.");
  }

  const body = req.body || {};
  const hasAnyUpdate = ["budget", "preferredCuisines", "dietaryPreference", "note"].some(
    (key) => body[key] !== undefined
  );
  if (!hasAnyUpdate) {
    throw new ApiError(
      400,
      "Provide at least one preference field: budget, preferredCuisines, dietaryPreference, or note."
    );
  }

  const existingIndex = group.memberPreferences.findIndex(
    (pref) => pref.student.toString() === req.student._id.toString()
  );

  const current = existingIndex >= 0
    ? group.memberPreferences[existingIndex]
    : buildPreferenceEntry(req.student, {});

  if (body.budget !== undefined) {
    current.budget = parseNonNegativeNumber(body.budget, "budget");
  }
  if (body.preferredCuisines !== undefined) {
    current.preferredCuisines = sanitizeStringArray(
      body.preferredCuisines,
      "preferredCuisines"
    );
  }
  if (body.dietaryPreference !== undefined) {
    if (!DIETARY_ENUM.includes(body.dietaryPreference)) {
      throw new ApiError(
        400,
        `dietaryPreference must be one of: ${DIETARY_ENUM.join(", ")}.`
      );
    }
    current.dietaryPreference = body.dietaryPreference;
  }
  if (body.note !== undefined) {
    if (typeof body.note !== "string") {
      throw new ApiError(400, "note must be a string.");
    }
    current.note = body.note.trim().slice(0, 200);
  }

  if (existingIndex < 0) {
    group.memberPreferences.push(current);
  }

  group.recalculateCombinedBudget();
  await group.save();

  const populatedGroup = await populateGroupQuery(Group.findById(group._id)).lean();

  res.json({
    success: true,
    message: "Group preferences updated successfully.",
    group: populatedGroup,
    budgetSummary: buildBudgetSummary(populatedGroup)
  });
});

export const getGroupSuggestions = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertValidObjectId(id, "group id");

  const group = await populateGroupQuery(Group.findById(id)).lean();
  if (!group) {
    throw new ApiError(404, "Group not found.");
  }
  if (!isGroupMember(group, req.student._id)) {
    throw new ApiError(403, "You must be a member of this group to view suggestions.");
  }

  const budgetSummary = buildBudgetSummary(group);
  const { memberCount, combinedBudget, averageBudget } = budgetSummary;
  const prefs = group.memberPreferences || [];

  const cuisineCounts = new Map();
  const dietarySet = new Set();

  for (const pref of prefs) {
    if (pref.dietaryPreference && pref.dietaryPreference !== "no-preference") {
      dietarySet.add(pref.dietaryPreference);
    }
    for (const cuisine of pref.preferredCuisines || []) {
      const key = cuisine.trim().toLowerCase();
      if (key) {
        cuisineCounts.set(key, (cuisineCounts.get(key) || 0) + 1);
      }
    }
  }

  let sharedDietaryRequirement = "no-preference";
  if (dietarySet.has("vegan")) {
    sharedDietaryRequirement = "vegan";
  } else if (dietarySet.has("vegetarian")) {
    sharedDietaryRequirement = "vegetarian";
  }

  const availableFoodsRaw = await Food.find({
    isAvailable: true,
    campus: new RegExp(`^${escapeRegex(group.campus)}$`, "i")
  })
    .populate("restaurant", "name campus address location cuisines rating isAvailable isDemoData")
    .lean();

  const availableFoods = availableFoodsRaw.filter(
    (item) => !item.restaurant || item.restaurant.isAvailable !== false
  );

  const scoredFoods = availableFoods.map((food) => {
    const cuisineKey = (food.cuisine || "").trim().toLowerCase();
    const cuisineScore = cuisineCounts.get(cuisineKey) || 0;
    const sharedSafe = isFoodCompatibleWithDietary(food.dietaryType, sharedDietaryRequirement);
    const estimatedGroupCost = Math.round(food.price * memberCount * 100) / 100;
    const fitsCombinedBudget = combinedBudget <= 0 || estimatedGroupCost <= combinedBudget;

    return {
      food,
      cuisineScore,
      sharedSafe,
      estimatedGroupCost,
      fitsCombinedBudget
    };
  });

  const sharedSuggestions = scoredFoods
    .filter((entry) => entry.sharedSafe && entry.fitsCombinedBudget)
    .sort((a, b) => {
      if (b.cuisineScore !== a.cuisineScore) return b.cuisineScore - a.cuisineScore;
      return a.food.price - b.food.price;
    })
    .slice(0, 12)
    .map((entry) => ({
      ...entry.food,
      estimatedGroupCost: entry.estimatedGroupCost,
      perPersonCost: entry.food.price,
      matchedMemberCuisineCount: entry.cuisineScore
    }));

  // Group restaurant options where each member can pick an affordable compatible dish
  const byRestaurant = new Map();
  for (const entry of scoredFoods) {
    if (!entry.food.restaurant?._id) continue;
    const restId = entry.food.restaurant._id.toString();
    if (!byRestaurant.has(restId)) {
      byRestaurant.set(restId, {
        restaurant: entry.food.restaurant,
        items: []
      });
    }
    byRestaurant.get(restId).items.push(entry.food);
  }

  const restaurantOptions = [];
  for (const { restaurant, items } of byRestaurant.values()) {
    const pickedPicks = [];
    let totalEstimatedCost = 0;
    let allMembersMatched = true;

    for (const pref of prefs) {
      const memberBudget = Number(pref.budget) > 0 ? Number(pref.budget) : Infinity;
      const memberPrefsLower = (pref.preferredCuisines || []).map((c) => c.toLowerCase());
      const candidates = items
        .filter(
          (item) =>
            isFoodCompatibleWithDietary(item.dietaryType, pref.dietaryPreference) &&
            item.price <= memberBudget
        )
        .sort((a, b) => {
          const aMatch = memberPrefsLower.includes((a.cuisine || "").toLowerCase()) ? 1 : 0;
          const bMatch = memberPrefsLower.includes((b.cuisine || "").toLowerCase()) ? 1 : 0;
          if (bMatch !== aMatch) return bMatch - aMatch;
          return a.price - b.price;
        });

      if (candidates.length === 0) {
        allMembersMatched = false;
        break;
      }

      const bestPick = candidates[0];
      totalEstimatedCost += bestPick.price;
      pickedPicks.push({
        studentId: pref.student?._id || pref.student,
        studentName: pref.student?.name || "Member",
        recommendedFood: bestPick
      });
    }

    if (allMembersMatched && pickedPicks.length > 0) {
      const roundedTotal = Math.round(totalEstimatedCost * 100) / 100;
      if (combinedBudget <= 0 || roundedTotal <= combinedBudget) {
        restaurantOptions.push({
          restaurant,
          totalEstimatedCost: roundedTotal,
          remainingBudget: combinedBudget > 0
            ? Math.round((combinedBudget - roundedTotal) * 100) / 100
            : null,
          memberPicks: pickedPicks
        });
      }
    }
  }

  restaurantOptions.sort((a, b) => a.totalEstimatedCost - b.totalEstimatedCost);

  const memberSuggestions = prefs.map((pref) => {
    const memberBudget = Number(pref.budget) > 0 ? Number(pref.budget) : averageBudget;
    const memberPrefsLower = (pref.preferredCuisines || []).map((c) => c.toLowerCase());

    const picks = availableFoods
      .filter((item) => {
        const dietaryOk = isFoodCompatibleWithDietary(item.dietaryType, pref.dietaryPreference);
        const budgetOk = memberBudget <= 0 || item.price <= memberBudget;
        return dietaryOk && budgetOk;
      })
      .sort((a, b) => {
        const aMatch = memberPrefsLower.includes((a.cuisine || "").toLowerCase()) ? 1 : 0;
        const bMatch = memberPrefsLower.includes((b.cuisine || "").toLowerCase()) ? 1 : 0;
        if (bMatch !== aMatch) return bMatch - aMatch;
        return a.price - b.price;
      })
      .slice(0, 5);

    return {
      student: pref.student,
      budget: pref.budget,
      dietaryPreference: pref.dietaryPreference,
      preferredCuisines: pref.preferredCuisines,
      recommendations: picks
    };
  });

  res.json({
    success: true,
    groupId: group._id,
    groupName: group.name,
    campus: group.campus,
    budgetSummary,
    sharedDietaryFilter: sharedDietaryRequirement,
    preferredCuisines: Array.from(cuisineCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([cuisine, memberCountForCuisine]) => ({ cuisine, memberCount: memberCountForCuisine })),
    liveOrderingSupported: false,
    note: availableFoods.length === 0
      ? "No available food records found in the database for this campus yet."
      : "Suggestions are generated from CampusBite database food and restaurant records.",
    suggestions: sharedSuggestions,
    restaurantOptions: restaurantOptions.slice(0, 6),
    memberSuggestions
  });
});
