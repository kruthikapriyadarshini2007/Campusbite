
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";
const AUTH_STORAGE_KEY = "campusbite_auth";
const MAX_REQUEST_LIMIT = 50;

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
 * Clear stored authentication session.
 */
export function clearStoredSession() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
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

function normalizeLimit(limit) {
  if (limit === undefined || limit === null || limit === "") return undefined;
  const parsed = Math.trunc(Number(limit));
  if (!Number.isFinite(parsed) || parsed < 1) return undefined;
  return Math.min(parsed, MAX_REQUEST_LIMIT);
}
function normalizeCampus(campus) {
  if (typeof campus !== "string") return "";
  return campus.trim();
}

/**
 * Shared HTTP request wrapper for CampusBite backend APIs.
 * Attaches Bearer token when available and preserves backend error payloads.
 */
export async function apiRequest(path, options = {}) {
  const session = getStoredSession();
  const authHeader = session?.token ? { Authorization: `Bearer ${session.token}` } : {};

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...authHeader,
        ...options.headers
      }
    });
  } catch {
    throw new Error("Unable to connect to the CampusBite server. Please check that the backend is running.");
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || `Request failed (${response.status})`);
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

export function getHealth() {
  return apiRequest("/health");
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

/* ---------- CampusCravings & Demand Intelligence (Member 4) ---------- */

export function getCuisineRequests(campus, options = {}) {
  const { limit, ...rest } = options || {};

  return apiRequest(
    `/cuisines${buildQuery({
      ...rest,
      campus: normalizeCampus(campus),
      limit: normalizeLimit(limit)
    })}`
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
  const { limit } = options || {};

  return apiRequest(
    `/demand/analytics${buildQuery({
      campus: normalizeCampus(campus),
      limit: normalizeLimit(limit)
    })}`
  );
}
