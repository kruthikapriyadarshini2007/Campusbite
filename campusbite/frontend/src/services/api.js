const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";
const AUTH_STORAGE_KEY = "campusbite_auth";
const PROFILE_PREVIEW_KEY = "campusbite_profile_preview";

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

/**
 * Shared HTTP request wrapper for CampusBite backend APIs.
 * Attaches Bearer token when available, preserves backend error payloads,
 * and clears expired/invalid sessions automatically on 401 responses.
 */
export async function apiRequest(path, options = {}) {
  const session = getStoredSession();
  const hasToken = Boolean(session?.token);
  const authHeader = hasToken ? { Authorization: `Bearer ${session.token}` } : {};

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
    if (response.status === 401 && hasToken) {
      clearStoredSession();
      window.dispatchEvent(new Event("campusbite-auth-change"));
    }
    const error = new Error(
      response.status === 401 && hasToken
        ? data.message || "Your session has expired. Please log in again."
        : data.message || `Request failed (${response.status})`
    );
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

export function getCuisineRequests(campus) {
  return apiRequest(`/cuisines${buildQuery({ campus })}`);
}

export function createCuisineRequest(payload) {
  return apiRequest("/cuisines", {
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

export function getDemandAnalytics(campus) {
  return apiRequest(`/demand/analytics${buildQuery({ campus })}`);
}
