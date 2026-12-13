const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";
const AUTH_STORAGE_KEY = "campusbite_auth";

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

/* ---------- Food & Restaurant Discovery (Member 2) ---------- */

export function getFoods(filters = {}) {
  return apiRequest(`/food${buildQuery(filters)}`);
}

export function getRestaurants(filters = {}) {
  return apiRequest(`/restaurants${buildQuery(filters)}`);
}

/* ---------- Timetable & Break Recommendations (Members 2 + 3) ---------- */

export function getTimetable() {
  return apiRequest("/timetable");
}

export function saveTimetable(entries) {
  return apiRequest("/timetable", {
    method: "PUT",
    body: JSON.stringify({ entries })
  });
}

export function getTimetableRecommendations(params = {}) {
  return apiRequest(`/timetable/recommendations${buildQuery(params)}`);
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

export function getCuisineRequests(campus) {
  return apiRequest(`/cuisines${buildQuery({ campus })}`);
}

export function createCuisineRequest(payload) {
  return apiRequest("/cuisines", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function voteForCuisineRequest(requestId, studentId) {
  return apiRequest(`/cuisines/${requestId}/vote`, {
    method: "POST",
    body: JSON.stringify({ studentId })
  });
}

export function getDemandAnalytics(campus) {
  return apiRequest(`/cuisines/analytics/summary${buildQuery({ campus })}`);
}

export async function getCampusDemandInsights(campus) {
  const query = buildQuery({ campus });
  try {
    return await apiRequest(`/cuisines/demand${query}`);
  } catch (error) {
    if (error.status === 404) {
      return apiRequest(`/cuisines/analytics/summary${query}`);
    }
    throw error;
  }
}

export async function getTopDemandCuisines(campus) {
  const query = buildQuery({ campus });
  try {
    return await apiRequest(`/cuisines/top${query}`);
  } catch (error) {
    if (error.status === 404) {
      return apiRequest(`/cuisines/analytics/summary${query}`);
    }
    throw error;
  }
}
