const VOTE_STORAGE_PREFIX = "campusbite_cravings_votes_";

export const CRAVINGS_SORT_OPTIONS = [
  { value: "votes", label: "Most Voted" },
  { value: "newest", label: "Newest First" },
  { value: "budget_asc", label: "Budget: Low to High" },
  { value: "budget_desc", label: "Budget: High to Low" }
];

export const CRAVINGS_STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "open", label: "Open" },
  { value: "reviewed", label: "Reviewed" },
  { value: "closed", label: "Closed" }
];

export function extractCuisineRequestsPayload(response, fallbackPage = 1, fallbackLimit = 12) {
  if (Array.isArray(response)) {
    return {
      requests: response,
      pagination: {
        total: response.length,
        page: 1,
        limit: fallbackLimit,
        totalPages: 1,
        hasMore: false
      }
    };
  }

  const requests = Array.isArray(response?.requests)
    ? response.requests
    : Array.isArray(response?.cuisines)
      ? response.cuisines
      : [];

  const rawPage = Number(response?.pagination?.page);
  const rawLimit = Number(response?.pagination?.limit);
  const rawTotal = Number(response?.pagination?.total);
  const rawTotalPages = Number(response?.pagination?.totalPages);

  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : fallbackPage;
  const limit = Number.isInteger(rawLimit) && rawLimit >= 1 ? rawLimit : fallbackLimit;
  const total = Number.isFinite(rawTotal) && rawTotal >= 0 ? rawTotal : requests.length;
  const totalPages = Number.isInteger(rawTotalPages) && rawTotalPages >= 1 ? rawTotalPages : 1;

  return {
    requests,
    pagination: {
      total,
      page,
      limit,
      totalPages,
      hasMore: page < totalPages
    }
  };
}

export function mergeUniqueById(existing = [], incoming = []) {
  const seen = new Set();
  const merged = [];

  for (const item of existing) {
    const key = item?._id !== undefined && item?._id !== null ? String(item._id) : null;
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    merged.push(item);
  }

  for (const item of incoming) {
    const key = item?._id !== undefined && item?._id !== null ? String(item._id) : null;
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    merged.push(item);
  }

  return merged;
}

export function validateCuisineRequestForm(form = {}) {
  const errors = {};
  const campus = String(form.campus ?? "").trim();
  const cuisine = String(form.cuisine ?? "").trim();
  const dish = String(form.dish ?? "").trim();
  const note = String(form.note ?? "").trim();
  const rawBudget = form.preferredBudget;

  if (!campus) {
    errors.campus = "Campus location is required.";
  } else if (campus.length < 2 || campus.length > 100) {
    errors.campus = "Campus name must be between 2 and 100 characters.";
  }

  if (!cuisine) {
    errors.cuisine = "Cuisine name is required.";
  } else if (cuisine.length < 2 || cuisine.length > 60) {
    errors.cuisine = "Cuisine name must be between 2 and 60 characters.";
  }

  if (dish.length > 80) {
    errors.dish = "Dish name cannot exceed 80 characters.";
  }

  const budgetText = rawBudget === null || rawBudget === undefined ? "" : String(rawBudget).trim();
  const parsedBudget = budgetText === "" ? NaN : Number(budgetText);
  if (budgetText === "" || !Number.isFinite(parsedBudget) || parsedBudget <= 0) {
    errors.preferredBudget = "Enter a valid positive budget in ₹ (greater than 0).";
  }

  if (note.length > 300) {
    errors.note = "Note cannot exceed 300 characters.";
  }

  return errors;
}

export function buildCuisineRequestPayload(form = {}) {
  const payload = {
    campus: String(form.campus ?? "").trim(),
    cuisine: String(form.cuisine ?? "").trim(),
    preferredBudget: Number(String(form.preferredBudget ?? "").trim())
  };

  const dish = String(form.dish ?? "").trim();
  if (dish) {
    payload.dish = dish;
  }

  const note = String(form.note ?? "").trim();
  if (note) {
    payload.note = note;
  }

  return payload;
}

export function readStudentVotedIds(studentId, storage = typeof localStorage !== "undefined" ? localStorage : null) {
  if (!studentId || !storage) return new Set();
  try {
    const raw = storage.getItem(`${VOTE_STORAGE_PREFIX}${studentId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

export function writeStudentVotedIds(studentId, votedIdsSet, storage = typeof localStorage !== "undefined" ? localStorage : null) {
  if (!studentId || !storage) return;
  try {
    storage.setItem(`${VOTE_STORAGE_PREFIX}${studentId}`, JSON.stringify(Array.from(votedIdsSet)));
  } catch {
    // Ignore storage quota or serialization errors
  }
}

export function resolveStudentHasVoted(request, votedIdsSet) {
  if (typeof request?.hasVoted === "boolean") return request.hasVoted;
  if (typeof request?.votedByCurrentUser === "boolean") return request.votedByCurrentUser;
  if (typeof request?.voted === "boolean") return request.voted;
  if (!request?._id || !votedIdsSet) return false;
  return votedIdsSet.has(String(request._id));
}

export function applyRequestVoteCount(requests = [], requestId, voteCount) {
  const targetId = String(requestId);
  return requests.map((item) => {
    if (String(item._id) !== targetId) return item;
    const nextCount = Number.isFinite(Number(voteCount)) ? Number(voteCount) : item.voteCount;
    return {
      ...item,
      voteCount: nextCount
    };
  });
}

/**
 * Merge newly discovered campus names into an existing list without losing
 * previously seen options or creating case-variant duplicates.
 */
export function mergeCampusOptions(existing = [], incoming = []) {
  const seenLower = new Set();
  const merged = [];

  for (const raw of [...existing, ...incoming]) {
    const trimmed = typeof raw === "string" ? raw.trim() : "";
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seenLower.has(key)) continue;
    seenLower.add(key);
    merged.push(trimmed);
  }

  return merged;
}

/**
 * Apply an authoritative backend cuisine request snapshot to the loaded list,
 * or remove the item when the backend reports it no longer exists.
 */
export function applyRefreshedCuisineRequest(
  requests = [],
  requestId,
  refreshedRequest,
  { removeIfMissing = false } = {}
) {
  const targetId = String(requestId);
  if (removeIfMissing) {
    return requests.filter((item) => String(item._id) !== targetId);
  }
  if (!refreshedRequest || typeof refreshedRequest !== "object") {
    return requests;
  }
  return requests.map((item) =>
    String(item._id) === targetId ? { ...item, ...refreshedRequest } : item
  );
}

/**
 * Determine which page number should be requested when retrying or advancing Load More.
 */
export function resolveLoadMorePage(pagination = {}, failedLoadMorePage = null) {
  if (Number.isInteger(failedLoadMorePage) && failedLoadMorePage >= 1) {
    return failedLoadMorePage;
  }
  const currentPage = Number(pagination?.page);
  return Number.isInteger(currentPage) && currentPage >= 1 ? currentPage + 1 : 2;
}

async function fetchLatestCuisineRequest(requestId, fetchRequestByIdFn) {
  if (typeof fetchRequestByIdFn !== "function") {
    return { status: "skipped", request: null };
  }
  try {
    const data = await fetchRequestByIdFn(requestId);
    const request = data?.request && typeof data.request === "object" ? data.request : null;
    return request ? { status: "updated", request } : { status: "failed", request: null };
  } catch (error) {
    if (error?.status === 404) {
      return { status: "deleted", request: null };
    }
    return { status: "failed", request: null };
  }
}

/**
 * Submit a new cuisine request when authenticated and validated, returning
 * normalized feedback or field validation errors without sending student identity fields.
 */
export async function performCuisineCreate({ form, isAuthenticated, createFn }) {
  if (!isAuthenticated) {
    return {
      ok: false,
      blockedReason: "unauthenticated",
      feedback: {
        type: "error",
        text: "Please log in to submit a CampusCravings request."
      }
    };
  }

  const validationErrors = validateCuisineRequestForm(form);
  if (Object.keys(validationErrors).length > 0) {
    return {
      ok: false,
      blockedReason: "validation",
      validationErrors
    };
  }

  try {
    const payload = buildCuisineRequestPayload(form);
    const result = await createFn(payload);
    return {
      ok: true,
      payload,
      result,
      feedback: {
        type: "success",
        text:
          result?.message ||
          `Submitted your ${payload.dish || payload.cuisine} craving to CampusCravings!`
      }
    };
  } catch (error) {
    return {
      ok: false,
      error,
      feedback: {
        type: "error",
        text: error.message || "Could not submit your cuisine request. Please try again."
      }
    };
  }
}

/**
 * Execute a vote action with auth/closed guards and HTTP 409 recovery that
 * synchronizes local vote state and refreshes the request from the backend.
 */
export async function performCuisineVote({
  requestItem,
  isAuthenticated,
  voteFn,
  fetchRequestByIdFn
}) {
  if (!requestItem?._id) {
    return { ok: false, blockedReason: "missing" };
  }
  if (requestItem.status === "closed") {
    return { ok: false, blockedReason: "closed" };
  }
  if (!isAuthenticated) {
    return {
      ok: false,
      blockedReason: "unauthenticated",
      feedback: {
        type: "error",
        text: "Please log in to vote on CampusCravings requests."
      }
    };
  }

  const id = String(requestItem._id);
  try {
    const data = await voteFn(id);
    return {
      ok: true,
      voteCount: data?.voteCount,
      syncHasVoted: true,
      feedback: {
        type: "success",
        text: data?.message || `Upvoted ${requestItem.dish || requestItem.cuisine}.`
      }
    };
  } catch (error) {
    let refreshedRequest = null;
    let removeIfMissing = false;
    let syncHasVoted;

    if (error?.status === 409 || error?.status === 400) {
      if (error.status === 409) {
        syncHasVoted = true;
      }
      const recovery = await fetchLatestCuisineRequest(id, fetchRequestByIdFn);
      if (recovery.status === "updated") {
        refreshedRequest = recovery.request;
        if (recovery.request.status === "closed") {
          syncHasVoted = undefined;
        }
      } else if (recovery.status === "deleted") {
        removeIfMissing = true;
        syncHasVoted = false;
      }
    }

    return {
      ok: false,
      error,
      syncHasVoted,
      refreshedRequest,
      removeIfMissing,
      feedback: {
        type: "error",
        text: error.message || "Could not record your vote. Please try again."
      }
    };
  }
}

/**
 * Execute an unvote action with auth guard and HTTP 404 recovery that
 * synchronizes local vote state and refreshes the request from the backend.
 */
export async function performCuisineUnvote({
  requestItem,
  isAuthenticated,
  unvoteFn,
  fetchRequestByIdFn
}) {
  if (!requestItem?._id) {
    return { ok: false, blockedReason: "missing" };
  }
  if (!isAuthenticated) {
    return {
      ok: false,
      blockedReason: "unauthenticated",
      feedback: {
        type: "error",
        text: "Please log in to manage your CampusCravings votes."
      }
    };
  }

  const id = String(requestItem._id);
  try {
    const data = await unvoteFn(id);
    return {
      ok: true,
      voteCount: data?.voteCount,
      syncHasVoted: false,
      feedback: {
        type: "success",
        text:
          data?.message ||
          `Removed your vote from ${requestItem.dish || requestItem.cuisine}.`
      }
    };
  } catch (error) {
    let refreshedRequest = null;
    let removeIfMissing = false;
    let syncHasVoted;

    if (error?.status === 404) {
      syncHasVoted = false;
      const recovery = await fetchLatestCuisineRequest(id, fetchRequestByIdFn);
      if (recovery.status === "updated") {
        refreshedRequest = recovery.request;
      } else if (recovery.status === "deleted") {
        removeIfMissing = true;
      }
    }

    return {
      ok: false,
      error,
      syncHasVoted,
      refreshedRequest,
      removeIfMissing,
      feedback: {
        type: "error",
        text: error.message || "Could not remove your vote. Please try again."
      }
    };
  }
}
