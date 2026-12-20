import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { getCurrentSession } from "../services/authService.js";
import {
  BUDGET_OPTIONS,
  CUISINE_OPTIONS,
  DIETARY_OPTIONS,
  getStudentProfile,
  updateStudentProfile
} from "../services/profileService.js";
import { getBudgetTierId } from "../utils/foodFilters.js";

function getBudgetOptionLabel(budgetAmount) {
  const tierId = getBudgetTierId(budgetAmount);
  const match = BUDGET_OPTIONS.find((option) => option.id === tierId);
  return match ? match.label : "₹100–₹150";
}

export default function Profile() {
  const [session, setSession] = useState(() => getCurrentSession());
  const [profile, setProfile] = useState(null);
  const [preferredCuisines, setPreferredCuisines] = useState([]);
  const [dietaryPreference, setDietaryPreference] = useState("vegetarian");
  const [usualBudget, setUsualBudget] = useState(150);
  const [dataSource, setDataSource] = useState("loading");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(null);
  const [loadError, setLoadError] = useState("");
  const loadRequestIdRef = useRef(0);

  useEffect(() => {
    function syncSession() {
      setSession(getCurrentSession());
    }
    window.addEventListener("campusbite-auth-change", syncSession);
    return () => window.removeEventListener("campusbite-auth-change", syncSession);
  }, []);

  const loadProfile = useCallback(async () => {
    if (!session?.token) return;
    const requestId = ++loadRequestIdRef.current;

    setIsLoading(true);
    setLoadError("");
    setSaveFeedback(null);
    try {
      const result = await getStudentProfile();
      if (requestId !== loadRequestIdRef.current) return;
      setProfile(result.profile);
      setPreferredCuisines(result.profile.preferredCuisines || []);
      setDietaryPreference(result.profile.dietaryPreference || "no-preference");
      setUsualBudget(result.profile.usualBudget ?? 150);
      setDataSource(result.source);
    } catch (error) {
      if (requestId !== loadRequestIdRef.current) return;
      setProfile(null);
      setDataSource("error");
      setLoadError(error.message || "Unable to load student profile.");
    } finally {
      if (requestId === loadRequestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [session?.token]);

  useEffect(() => {
    loadProfile();
    return () => {
      loadRequestIdRef.current += 1;
    };
  }, [loadProfile]);

  if (!session?.token) {
    return (
      <Navigate
        to="/login"
        replace
        state={{
          from: "/profile",
          authNotice: "Please log in to view and update your student profile."
        }}
      />
    );
  }

  function toggleCuisine(cuisine) {
    setSaveFeedback(null);
    setPreferredCuisines((prev) =>
      prev.includes(cuisine)
        ? prev.filter((item) => item !== cuisine)
        : [...prev, cuisine]
    );
  }

  async function handleSave(event) {
    event.preventDefault();
    setIsSaving(true);
    setSaveFeedback(null);

    try {
      const result = await updateStudentProfile({
        preferredCuisines,
        dietaryPreference,
        usualBudget
      });
      setProfile(result.profile);
      setDataSource(result.source === "api" ? "api" : "demo");
      setSaveFeedback({
        type: "success",
        text: result.message
      });
    } catch (error) {
      setSaveFeedback({
        type: "error",
        text: error.message || "Could not save profile preferences. Please try again."
      });
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return (
      <section className="cb-page-section">
        <div className="cb-container">
          <div className="cb-loading-card">Loading student profile...</div>
        </div>
      </section>
    );
  }

  return (
    <section className="cb-page-section">
      <div className="cb-container">
        <div className="cb-page-header">
          <div>
            <span className="cb-section-label">Student Profile &amp; Food Preferences</span>
            <h1>Manage your campus dining preferences</h1>
            <p>
              Keep your cuisines, dietary preference, and usual meal budget updated so
              your dashboard matches meals you actually want to eat.
            </p>
          </div>
          <Link to="/dashboard" className="cb-btn cb-btn-secondary cb-btn-sm">
            ← Back to Dashboard
          </Link>
        </div>

        {dataSource === "demo" && (
          <div className="cb-demo-banner" role="status">
            <strong>Preview Mode:</strong>{" "}
            {profile?.isAuthenticated
              ? "Your profile is in local preview mode because the student profile API (/api/students/me) is currently unavailable or returned 404. Changes are saved locally in your browser."
              : "Your profile is in local preview mode because the student profile API is currently unavailable or returned 404. Preferences are saved locally in your browser."}
          </div>
        )}

        {loadError || !profile ? (
          <>
            <div className="cb-alert cb-alert-error" role="alert">
              <span>{loadError || "Unable to load student profile."}</span>{" "}
              <button
                type="button"
                className="cb-link-btn"
                onClick={loadProfile}
                disabled={isLoading}
              >
                Retry
              </button>
            </div>
            <div className="cb-empty-state-card">
              <h2>Could not load your student profile</h2>
              <p>
                {loadError ||
                  "We could not retrieve your student identity and preferences right now. Please retry."}
              </p>
              <div className="cb-placeholder-actions">
                <button
                  type="button"
                  className="cb-btn cb-btn-primary"
                  onClick={loadProfile}
                  disabled={isLoading}
                >
                  Retry
                </button>
                <Link to="/dashboard" className="cb-btn cb-btn-secondary">
                  Back to Dashboard
                </Link>
              </div>
            </div>
          </>
        ) : (
          <div className="cb-profile-layout">
          <aside className="cb-profile-identity-card">
            <div className="cb-profile-avatar-lg" aria-hidden="true">
              {(profile?.name || "S").charAt(0).toUpperCase()}
            </div>
            <h2>{profile?.name}</h2>
            <p className="cb-profile-email">{profile?.email}</p>

            <dl className="cb-profile-details-list">
              <div>
                <dt>College / University</dt>
                <dd>{profile?.college}</dd>
              </div>
              <div>
                <dt>Campus Location</dt>
                <dd>{profile?.campus}</dd>
              </div>
              <div>
                <dt>Selected Dietary Mode</dt>
                <dd style={{ textTransform: "capitalize" }}>{dietaryPreference.replace("-", " ")}</dd>
              </div>
              <div>
                <dt>Selected Budget Tier</dt>
                <dd>
                  {getBudgetOptionLabel(usualBudget)}
                  {![100, 150, 200, 300].includes(Number(usualBudget)) && ` (₹${usualBudget})`}
                </dd>
              </div>
            </dl>

            <div className="cb-selected-summary">
              <span className="cb-summary-title">
                Selected Cuisines ({preferredCuisines.length})
              </span>
              {preferredCuisines.length > 0 ? (
                <div className="cb-summary-chips">
                  {preferredCuisines.map((cuisine) => (
                    <span key={cuisine} className="cb-summary-chip">
                      {cuisine}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="cb-field-hint" style={{ margin: 0 }}>
                  No cuisines selected yet — pick one or more on the right.
                </p>
              )}
            </div>
          </aside>

          <form className="cb-profile-form-card" onSubmit={handleSave}>
            {saveFeedback && (
              <div
                className={`cb-alert ${
                  saveFeedback.type === "error" ? "cb-alert-error" : "cb-alert-success"
                }`}
                role="status"
              >
                {saveFeedback.text}{" "}
                {saveFeedback.type === "success" && (
                  <Link to="/dashboard" style={{ textDecoration: "underline", fontWeight: 800 }}>
                    View updated Dashboard →
                  </Link>
                )}
              </div>
            )}

            <div className="cb-pref-block">
              <div className="cb-pref-head">
                <h3>1. Preferred Cuisines</h3>
                <span>Select all cuisines you enjoy around campus ({preferredCuisines.length} selected)</span>
              </div>
              <div className="cb-choice-grid">
                {CUISINE_OPTIONS.map((cuisine) => {
                  const isSelected = preferredCuisines.includes(cuisine);
                  return (
                    <button
                      key={cuisine}
                      type="button"
                      className={`cb-choice-pill${isSelected ? " selected" : ""}`}
                      onClick={() => toggleCuisine(cuisine)}
                      aria-pressed={isSelected}
                    >
                      <span className="cb-choice-check" aria-hidden="true">
                        {isSelected ? "✓" : "+"}
                      </span>
                      {cuisine}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="cb-pref-block">
              <div className="cb-pref-head">
                <h3>2. Dietary &amp; Veg / Non-Veg Preference</h3>
                <span>Filter meals to match your dietary requirements</span>
              </div>
              <div className="cb-diet-grid">
                {DIETARY_OPTIONS.map((option) => {
                  const isSelected = dietaryPreference === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      className={`cb-option-card${isSelected ? " selected" : ""}`}
                      onClick={() => {
                        setDietaryPreference(option.value);
                        setSaveFeedback(null);
                      }}
                      aria-pressed={isSelected}
                    >
                      <strong>{option.label}</strong>
                      <span>{isSelected ? "Selected" : "Tap to select"}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="cb-pref-block">
              <div className="cb-pref-head">
                <h3>3. Usual Meal Budget</h3>
                <span>Choose your typical per-meal spending range</span>
              </div>
              <div className="cb-budget-grid">
                {BUDGET_OPTIONS.map((option) => {
                  const isSelected = getBudgetTierId(usualBudget) === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={`cb-option-card${isSelected ? " selected" : ""}`}
                      onClick={() => {
                        setUsualBudget(option.maxBudget);
                        setSaveFeedback(null);
                      }}
                      aria-pressed={isSelected}
                    >
                      <strong>{option.label}</strong>
                      <span>{option.description}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="cb-profile-save-bar">
              <button
                type="submit"
                className="cb-btn cb-btn-primary"
                disabled={isSaving}
              >
                {isSaving ? (
                  <>
                    <span className="cb-spinner" aria-hidden="true" />
                    Saving Profile...
                  </>
                ) : (
                  "Save Profile"
                )}
              </button>
              <Link to="/budget-finder" className="cb-btn cb-btn-secondary">
                Open Budget Finder
              </Link>
            </div>
          </form>
        </div>
        )}
      </div>
    </section>
  );
}
