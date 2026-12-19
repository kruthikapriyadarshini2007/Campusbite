import { useEffect, useState } from "react";

const DIETARY_OPTIONS = [
  { value: "no-preference", label: "No Preference" },
  { value: "vegetarian", label: "Vegetarian" },
  { value: "vegan", label: "Vegan" },
  { value: "non-vegetarian", label: "Non-Vegetarian" }
];

export default function GroupBudget({
  group,
  budgetSummary,
  sharedDietaryFilter,
  preferredCuisinesSummary = [],
  currentPreference,
  isUpdating,
  onUpdatePreference
}) {
  const [budget, setBudget] = useState(
    currentPreference?.budget !== undefined ? String(currentPreference.budget) : "150"
  );
  const [dietaryPreference, setDietaryPreference] = useState(
    currentPreference?.dietaryPreference || "no-preference"
  );
  const [cuisinesText, setCuisinesText] = useState(
    (currentPreference?.preferredCuisines || []).join(", ")
  );
  const [note, setNote] = useState(currentPreference?.note || "");
  const [formError, setFormError] = useState("");

  useEffect(() => {
    setBudget(
      currentPreference?.budget !== undefined ? String(currentPreference.budget) : "150"
    );
    setDietaryPreference(currentPreference?.dietaryPreference || "no-preference");
    setCuisinesText((currentPreference?.preferredCuisines || []).join(", "));
    setNote(currentPreference?.note || "");
    setFormError("");
  }, [group?._id, currentPreference]);

  const combinedBudget = budgetSummary?.combinedBudget ?? group?.combinedBudget ?? 0;
  const memberCount = budgetSummary?.memberCount ?? group?.members?.length ?? 0;
  const averageBudget = budgetSummary?.averageBudget ?? (
    memberCount > 0 ? Math.round((combinedBudget / memberCount) * 100) / 100 : 0
  );

  // Derive cuisine counts locally if suggestions haven't populated summary yet
  const computedCuisines =
    preferredCuisinesSummary.length > 0
      ? preferredCuisinesSummary
      : Object.entries(
          (group?.memberPreferences || []).reduce((acc, pref) => {
            (pref.preferredCuisines || []).forEach((c) => {
              const label = c.trim();
              if (!label) return;
              acc[label] = (acc[label] || 0) + 1;
            });
            return acc;
          }, {})
        )
          .sort((a, b) => b[1] - a[1])
          .map(([cuisine, count]) => ({ cuisine, memberCount: count }));

  function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const parsedBudget = Number(budget);
    if (!Number.isFinite(parsedBudget) || parsedBudget < 0) {
      setFormError("Please enter a valid non-negative budget.");
      return;
    }

    const preferredCuisines = cuisinesText
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    onUpdatePreference({
      budget: parsedBudget,
      dietaryPreference,
      preferredCuisines,
      note: note.trim()
    });
  }

  return (
    <section className="gb-card" aria-labelledby="gb-budget-heading">
      <div className="gb-card-header">
        <div>
          <h2 id="gb-budget-heading">Combined Group Budget &amp; Preferences</h2>
          <p className="gb-muted">
            Individual member budgets automatically sum into the group’s spending power.
          </p>
        </div>
        {sharedDietaryFilter && (
          <span className="gb-pill gb-pill-diet">
            Shared diet filter: {sharedDietaryFilter}
          </span>
        )}
      </div>

      <div className="gb-budget-stats">
        <div className="gb-stat-box">
          <span className="gb-muted gb-tiny">Combined Budget</span>
          <strong className="gb-stat-value gb-highlight">₹{combinedBudget}</strong>
        </div>
        <div className="gb-stat-box">
          <span className="gb-muted gb-tiny">Group Members</span>
          <strong className="gb-stat-value">{memberCount}</strong>
        </div>
        <div className="gb-stat-box">
          <span className="gb-muted gb-tiny">Avg Per Member</span>
          <strong className="gb-stat-value">₹{averageBudget}</strong>
        </div>
      </div>

      <div className="gb-cuisine-summary">
        <span className="gb-sublabel">Top Group Cuisines:</span>
        {computedCuisines.length > 0 ? (
          <div className="gb-pill-row">
            {computedCuisines.map((item) => (
              <span key={item.cuisine} className="gb-pill">
                {item.cuisine} ({item.memberCount})
              </span>
            ))}
          </div>
        ) : (
          <span className="gb-muted gb-small">No cuisine preferences added yet.</span>
        )}
      </div>

      <form className="gb-pref-form" onSubmit={handleSubmit}>
        <h3>Update My Budget &amp; Food Preference</h3>
        <div className="gb-pref-grid">
          <label className="gb-field">
            <span>My Budget (₹)</span>
            <input
              type="number"
              min="0"
              step="5"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
          </label>

          <label className="gb-field">
            <span>Dietary Preference</span>
            <select
              value={dietaryPreference}
              onChange={(e) => setDietaryPreference(e.target.value)}
            >
              {DIETARY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="gb-field">
            <span>Preferred Cuisines (comma-separated)</span>
            <input
              type="text"
              placeholder="e.g. Chinese, Biryani, South Indian"
              value={cuisinesText}
              onChange={(e) => setCuisinesText(e.target.value)}
            />
          </label>

          <label className="gb-field">
            <span>Note for the group</span>
            <input
              type="text"
              maxLength={200}
              placeholder="e.g. Prefer spicy bowls"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        </div>

        {formError && (
          <div className="gb-alert gb-alert-error" role="alert">
            {formError}
          </div>
        )}

        <div className="gb-pref-actions">
          <button type="submit" className="gb-btn gb-btn-primary" disabled={isUpdating}>
            {isUpdating ? "Updating..." : "Save My Budget & Preferences"}
          </button>
        </div>
      </form>
    </section>
  );
}
