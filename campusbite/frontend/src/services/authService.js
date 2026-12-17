import {
  apiRequest,
  clearStoredSession,
  getStoredSession,
  saveStoredSession
} from "./api.js";
import { clearLocalPreviewProfile } from "./profileService.js";

/**
 * Register a new student account via Developer 2's /api/auth/signup endpoint.
 * Returns only confirmed server responses; never fakes registration.
 */
export async function signupStudent(payload) {
  const data = await apiRequest("/auth/signup", {
    method: "POST",
    body: JSON.stringify({
      name: payload.name.trim(),
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
      college: payload.college.trim(),
      campus: payload.campus.trim()
    })
  });

  return data;
}

/**
 * Authenticate a student via Developer 2's /api/auth/login endpoint.
 * Persists session only after receiving a valid server confirmation.
 */
export async function loginStudent({ email, password }) {
  const data = await apiRequest("/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      password
    })
  });

  const student = data.student || data.user || null;
  const token = data.token || data.accessToken || null;

  if (!student && !token) {
    throw new Error("Unexpected login response from server. Please contact the backend team.");
  }

  const session = { token, student };
  saveStoredSession(session);
  window.dispatchEvent(new Event("campusbite-auth-change"));
  return session;
}

/**
 * Log the current student out locally and notify listeners.
 */
export function logoutStudent() {
  clearStoredSession();
  clearLocalPreviewProfile();
  window.dispatchEvent(new Event("campusbite-auth-change"));
}

/**
 * Read current student session if logged in.
 */
export function getCurrentSession() {
  return getStoredSession();
}
