const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";
const AUTH_STORAGE_KEY = "campusbite_auth";
const PROFILE_PREVIEW_KEY = "campusbite_profile_preview";
const MAX_REQUEST_LIMIT = 50;
const MAX_CUISINE_PAGE_LIMIT = 100;
const PAGINATION_CONCURRENCY = 4;

/**
 * Retrieve stored session metadata (token and student profile) if present.
 */
export function getStoredSession() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Persist confirmed authentication session in localStorage.
 */
export function saveStoredSession(session) {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}

/**
 * Clear stored authentication session and local preview cache.
 */
export function clearStoredSession() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
  localStorage.removeItem(PROFILE_PREVIEW_KEY);
}

function buildQuery(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  });
  const queryString = search.toString();
  return queryString ? `?${queryString}` : "";
}

function normalizeLimit(limit, maxLimit = MAX_REQUEST_LIMIT) {
  if (limit === undefined || limit === null || limit === "") return undefined;
  const parsed = Math.trunc(Number(limit));
  if (!Number.isFinite(parsed) || parsed < 1) return undefined;
  return Math.min(parsed, maxLimit);
}

function normalizePage(page) {
  if (page === undefined || page === null || page === "") return undefined;
  const parsed = Math.trunc(Number(page));
  if (!Number.isFinite(parsed) || parsed < 1) return undefined;
  return parsed;
}

function normalizeCampus(campus) {
  if (typeof campus !== "string") return "";
  return campus.trim();
}

/**
 * Shared HTTP request wrapper for CampusBite backend APIs.
 * Attaches Bearer token only when a valid non-empty string token exists,
 * protects Authorization from accidental custom-header overrides, preserves backend
 * error payloads and AbortError for cancellations, and clears invalid sessions on 401.
 */
export async function apiRequest(path, options = {}) {
  const session = getStoredSession();
  const token = typeof session?.token === "string" ? session.token.trim() : "";
  const hasToken = token.length > 0;

  const headers = new Headers(options.headers || undefined);
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (hasToken) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw error;
    }
    throw new Error("Unable to connect to the CampusBite server. Please check that the backend is running.");
  }

  const data = await response.json().catch((error) => {
    if (error?.name === "AbortError") {
      throw error;
    }
    return {};
  });

  if (!response.ok) {
    const isSwiggyAuthRequired = data?.code === "SWIGGY_AUTH_REQUIRED";
    if (response.status === 401 && hasToken && !isSwiggyAuthRequired) {
      clearStoredSession();
      window.dispatchEvent(new Event("campusbite-auth-change"));
    }
    const error = new Error(
      response.status === 401 && hasToken && !isSwiggyAuthRequired
        ? data.message || "Your session has expired. Please log in again."
        : data.message || `Request failed (${response.status})`
    );
    error.status = response.status;
    if (typeof data?.code === "string" && data.code) {
      error.code = data.code;
    }
    error.data = data;
    throw error;
  }
  return data;
}

export function getHealth() {
  return apiRequest("/health");
}

/* ---------- Food & Restaurant Discovery (Member 2) ---------- */

export function getFoods(filters = {}) {
  return apiRequest(`/food${buildQuery(filters)}`);
}

export function getRestaurants(filters = {}) {
  return apiRequest(`/restaurants${buildQuery(filters)}`);
}

/* ---------- GroupBite (Members 2 + 3) ---------- */

export function getMyGroups() {
  return apiRequest("/groups");
}

export function createGroup(payload) {
  return apiRequest("/groups", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function joinGroup(payload) {
  return apiRequest("/groups/join", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function joinGroupById(groupId, payload = {}) {
  return apiRequest(`/groups/${groupId}/join`, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getGroupById(groupId) {
  return apiRequest(`/groups/${groupId}`);
}

export function updateGroupPreferences(groupId, payload) {
  return apiRequest(`/groups/${groupId}/preferences`, {
    method: "PUT",
    body: JSON.stringify(payload)
  });
}

export function getGroupSuggestions(groupId) {
  return apiRequest(`/groups/${groupId}/suggestions`);
}

/* ---------- CampusCravings & Demand Intelligence (Members 3 + 4) ---------- */

export function getCuisineRequests(campus, options = {}) {
  const { limit, page, signal, ...rest } = options || {};

  return apiRequest(
    `/cuisines${buildQuery({
      ...rest,
      campus: normalizeCampus(campus),
      page: normalizePage(page),
      limit: normalizeLimit(limit, MAX_CUISINE_PAGE_LIMIT)
    })}`,
    signal ? { signal } : {}
  );
}

function extractRequestsList(response) {
  if (Array.isArray(response)) return response;
  return response?.requests || response?.cuisines || [];
}

function deduplicateRequests(pageLists) {
  const seenIds = new Set();
  const combined = [];

  for (const items of pageLists) {
    for (const item of items) {
      const id = item?._id;
      if (id !== undefined && id !== null) {
        const key = String(id);
        if (seenIds.has(key)) continue;
        seenIds.add(key);
      }
      combined.push(item);
    }
  }

  return combined;
}

/**
 * Fetch all matching cuisine request pages using page=1..totalPages with limit=100.
 * Rejects if any page fails so callers never treat partial data as complete.
 */
export async function getAllCuisineRequests(campus, options = {}) {
  const { limit = MAX_CUISINE_PAGE_LIMIT, page: _ignoredPage, signal, ...filters } = options || {};
  const pageSize = normalizeLimit(limit, MAX_CUISINE_PAGE_LIMIT) || MAX_CUISINE_PAGE_LIMIT;

  const firstRes = await getCuisineRequests(campus, {
    ...filters,
    page: 1,
    limit: pageSize,
    signal
  });

  const firstItems = extractRequestsList(firstRes);
  if (Array.isArray(firstRes)) {
    return {
      requests: deduplicateRequests([firstItems]),
      pagination: {
        total: firstItems.length,
        page: 1,
        limit: pageSize,
        totalPages: 1
      },
      pagesFetched: 1
    };
  }

  const rawTotalPages = Number(firstRes?.pagination?.totalPages);
  const totalPages = Number.isInteger(rawTotalPages) && rawTotalPages >= 1 ? rawTotalPages : 1;
  const rawTotal = Number(firstRes?.pagination?.total);
  const total = Number.isFinite(rawTotal) && rawTotal >= 0 ? rawTotal : firstItems.length;

  const pageResults = new Array(totalPages);
  pageResults[0] = firstItems;

  if (totalPages > 1) {
    let nextPage = 2;
    const workerCount = Math.min(PAGINATION_CONCURRENCY, totalPages - 1);

    async function runWorker() {
      while (nextPage <= totalPages) {
        if (signal?.aborted) {
          throw new DOMException("The operation was aborted.", "AbortError");
        }
        const currentPage = nextPage++;
        const pageRes = await getCuisineRequests(campus, {
          ...filters,
          page: currentPage,
          limit: pageSize,
          signal
        });
        pageResults[currentPage - 1] = extractRequestsList(pageRes);
      }
    }

    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  }

  return {
    requests: deduplicateRequests(pageResults),
    pagination: {
      total,
      page: 1,
      limit: pageSize,
      totalPages
    },
    pagesFetched: totalPages
  };
}

export function getCuisineRequestById(requestId, options = {}) {
  const { signal } = options || {};

  return apiRequest(
    `/cuisines/${encodeURIComponent(String(requestId))}`,
    signal ? { signal } : {}
  );
}

export function createCuisineRequest(payload) {
  return apiRequest("/cuisines/request", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function voteForCuisineRequest(requestId) {
  return apiRequest(`/cuisines/${requestId}/vote`, {
    method: "POST"
  });
}

export function removeVoteForCuisineRequest(requestId) {
  return apiRequest(`/cuisines/${requestId}/vote`, {
    method: "DELETE"
  });
}

export function getDemandAnalytics(campus, options = {}) {
  const { limit, signal } = options || {};

  return apiRequest(
    `/demand/analytics${buildQuery({
      campus: normalizeCampus(campus),
      limit: normalizeLimit(limit, MAX_REQUEST_LIMIT)
    })}`,
    signal ? { signal } : {}
  );
}

/* ---------- Swiggy Food MCP Integration (Member 4) ---------- */

export function getSwiggyStatus({ signal } = {}) {
  return apiRequest("/integrations/swiggy/status", signal ? { signal } : {});
}

export function startSwiggyOAuth() {
  return apiRequest("/integrations/swiggy/auth/start");
}

export function disconnectSwiggyAccount() {
  return apiRequest("/integrations/swiggy/auth/disconnect", {
    method: "POST"
  });
}

export function getSwiggyAddresses({ page, pageSize, signal } = {}) {
  return apiRequest(
    `/integrations/swiggy/addresses${buildQuery({
      page: normalizePage(page),
      pageSize: normalizeLimit(pageSize, 10)
    })}`,
    signal ? { signal } : {}
  );
}

export function searchSwiggyRestaurants({
  query,
  addressId,
  latitude,
  longitude,
  signal
} = {}) {
  const trimmedQuery = typeof query === "string" ? query.trim() : "";
  const trimmedAddressId = typeof addressId === "string" ? addressId.trim() : "";

  const params = {
    query: trimmedQuery
  };

  if (trimmedAddressId) {
    params.addressId = trimmedAddressId;
  } else {
    const hasLat =
      latitude !== undefined && latitude !== null && String(latitude).trim() !== "";
    const hasLng =
      longitude !== undefined && longitude !== null && String(longitude).trim() !== "";
    if (hasLat && hasLng) {
      const latNum = Number(String(latitude).trim());
      const lngNum = Number(String(longitude).trim());
      if (
        Number.isFinite(latNum) &&
        Number.isFinite(lngNum) &&
        latNum >= -90 &&
        latNum <= 90 &&
        lngNum >= -180 &&
        lngNum <= 180
      ) {
        params.latitude = latNum;
        params.longitude = lngNum;
      }
    }
  }

  return apiRequest(
    `/integrations/swiggy/restaurants/search${buildQuery(params)}`,
    signal ? { signal } : {}
  );
}

export function getSwiggyFallback({ campus, cuisine, maxPrice, signal } = {}) {
  return apiRequest(
    `/integrations/swiggy/fallback${buildQuery({
      campus: normalizeCampus(campus),
      cuisine: typeof cuisine === "string" ? cuisine.trim() : undefined,
      maxPrice:
        maxPrice !== undefined && maxPrice !== null && maxPrice !== ""
          ? maxPrice
          : undefined
    })}`,
    signal ? { signal } : {}
  );
}

export function getSwiggyPartnerInsights({ campus, signal } = {}) {
  return apiRequest(
    `/integrations/swiggy/partner-insights${buildQuery({
      campus: normalizeCampus(campus)
    })}`,
    signal ? { signal } : {}
  );
}
