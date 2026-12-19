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

/**
 * Shared HTTP request wrapper for CampusBite backend APIs.
 * Preserves error messages from JSON payloads, attaches Bearer token when available,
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
  } catch {
    throw new Error("Unable to connect to the CampusBite server. Please check that the backend is running.");
  }

  const data = await response.json().catch(() => ({}));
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

export function getCuisineRequests(campus) {
  const query = campus ? `?campus=${encodeURIComponent(campus)}` : "";
  return apiRequest(`/cuisines${query}`);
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

export function getDemandAnalytics(campus) {
  const query = campus ? `?campus=${encodeURIComponent(campus)}` : "";
  return apiRequest(`/demand/analytics${query}`);
}
