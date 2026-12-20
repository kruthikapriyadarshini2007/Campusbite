import { apiRequest, getStoredSession, saveStoredSession } from "./api.js";

const LOCAL_PROFILE_KEY = "campusbite_profile_preview";

export const CUISINE_OPTIONS = [
  "North Indian",
  "South Indian",
  "Chinese",
  "Italian",
  "Fast Food",
  "Healthy Food",
  "Snacks"
];

export const DIETARY_OPTIONS = [
  { value: "vegetarian", label: "Vegetarian" },
  { value: "non-vegetarian", label: "Non-Vegetarian" },
  { value: "vegan", label: "Vegan" },
  { value: "no-preference", label: "No Preference" }
];

export const BUDGET_OPTIONS = [
  { id: "under-100", label: "Under ₹100", maxBudget: 100, description: "Light meals & quick snacks" },
  { id: "100-150", label: "₹100–₹150", maxBudget: 150, description: "Everyday campus meals" },
  { id: "150-200", label: "₹150–₹200", maxBudget: 200, description: "Hearty bowls & combos" },
  { id: "above-200", label: "Above ₹200", maxBudget: 300, description: "Full spreads & treats" }
];

function readLocalPreviewProfile() {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveLocalPreviewProfile(profile) {
  localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(profile));
}

export function clearLocalPreviewProfile() {
  localStorage.removeItem(LOCAL_PROFILE_KEY);
}

export function buildFallbackProfile() {
  const session = getStoredSession();
  const localOverrides = readLocalPreviewProfile() || {};
  const student = session?.student || {};

  return {
    name: student.name || localOverrides.name || "Campus Student",
    email: student.email || localOverrides.email || "student@sru.edu.in",
    college: student.college || localOverrides.college || "SR University",
    campus: student.campus || localOverrides.campus || "SR University",
    preferredCuisines:
      localOverrides.preferredCuisines ||
      student.preferredCuisines ||
      ["South Indian", "Chinese"],
    dietaryPreference:
      localOverrides.dietaryPreference ||
      student.dietaryPreference ||
      "vegetarian",
    usualBudget:
      localOverrides.usualBudget ??
      student.usualBudget ??
      150,
    isAuthenticated: Boolean(session?.token)
  };
}

function buildAuthenticatedProfile(student = {}) {
  return {
    ...student,
    name: student.name || "Campus Student",
    email: student.email || "",
    college: student.college || "SR University",
    campus: student.campus || "SR University",
    preferredCuisines: Array.isArray(student.preferredCuisines)
      ? student.preferredCuisines
      : [],
    dietaryPreference: student.dietaryPreference || "no-preference",
    usualBudget: student.usualBudget ?? 150,
    isAuthenticated: true
  };
}

/**
 * Fetch student profile from Developer 2's GET /api/students/me endpoint.
 * Preserves 401 errors so expired/invalid sessions redirect to login.
 * Clears stale preview overrides after a confirmed API fetch and falls back
 * to local preview only if the backend server is unreachable or returns 404.
 */
export async function getStudentProfile() {
  try {
    const data = await apiRequest("/students/me");
    const student = data.student || data;

    clearLocalPreviewProfile();
    const session = getStoredSession();
    if (session?.token) {
      saveStoredSession({ token: session.token, student });
    }

    return {
      profile: buildAuthenticatedProfile(student),
      source: "api"
    };
  } catch (error) {
    if (error.status === 401) {
      throw error;
    }
    if (!error.status || error.status === 404) {
      return {
        profile: buildFallbackProfile(),
        source: "demo"
      };
    }
    throw error;
  }
}

/**
 * Update student preferences via PUT /api/students/me.
 * Re-throws 401/400 validation errors; falls back locally only if backend is unreachable.
 */
export async function updateStudentProfile(updates) {
  const payload = {
    preferredCuisines: updates.preferredCuisines,
    dietaryPreference: updates.dietaryPreference,
    usualBudget: Number(updates.usualBudget)
  };

  try {
    const data = await apiRequest("/students/me", {
      method: "PUT",
      body: JSON.stringify(payload)
    });
    const updatedStudent = data.student || data;

    clearLocalPreviewProfile();
    const session = getStoredSession();
    const mergedStudent = { ...(session?.student || {}), ...updatedStudent };
    if (session?.token) {
      saveStoredSession({
        token: session.token,
        student: mergedStudent
      });
      window.dispatchEvent(new Event("campusbite-auth-change"));
    }

    return {
      profile: buildAuthenticatedProfile(mergedStudent),
      source: "api",
      message: data.message || "Profile preferences saved to your CampusBite account."
    };
  } catch (error) {
    if (error.status === 401) {
      throw error;
    }
    if (!error.status || error.status === 404) {
      const merged = { ...buildFallbackProfile(), ...payload };
      saveLocalPreviewProfile(merged);
      return {
        profile: merged,
        source: "local-preview",
        message:
          "Backend server is unreachable — preferences saved locally in browser preview."
      };
    }
    throw error;
  }
}
