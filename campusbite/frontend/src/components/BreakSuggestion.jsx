import { useMemo, useState } from "react";

const BUDGET_PRESETS = [
  { label: "All budgets", value: "" },
  { label: "Under ₹80", value: "80" },
  { label: "Under ₹120", value: "120" },
  { label: "Under ₹150", value: "150" },
  { label: "Under ₹200", value: "200" }
];

function getPrepMinutes(food) {
  const raw = food.preparationTimeMins ?? food.prepTimeMinutes;
  return Number.isFinite(Number(raw)) ? Number(raw) : 15;
}

export default function BreakSuggestion({
  breaks,
  selectedBreak,
  onSelectBreak,
  foods,
  restaurants,
  dataSource,
  isLoading,
  errorMessage,
  onRetry
}) {
  const [maxBudget, setMaxBudget] = useState("150");
  const [dietaryFilter, setDietaryFilter] = useState("all");

  const activeBreak = selectedBreak || breaks[0] || null;

  const matchingFoods = useMemo(() => {
    const budgetCap = maxBudget !== "" ? Number(maxBudget) : Infinity;
    const maxPrepWindow = activeBreak
      ? Math.max(10, activeBreak.durationMinutes - 5)
      : Infinity;

    return foods
      .filter((food) => {
        if (food.isAvailable === false) return false;
        const priceOk = Number(food.price) <= budgetCap;
        const prepOk = getPrepMinutes(food) <= maxPrepWindow;
        const dietOk =
          dietaryFilter === "all" ||
          (dietaryFilter === "vegetarian" &&
            (food.dietaryType === "vegetarian" || food.dietaryType === "vegan")) ||
          food.dietaryType === dietaryFilter;
        return priceOk && prepOk && dietOk;
      })
      .sort((a, b) => {
        const prepDiff = getPrepMinutes(a) - getPrepMinutes(b);
        if (prepDiff !== 0) return prepDiff;
        return Number(a.price) - Number(b.price);
      });
  }, [foods, maxBudget, dietaryFilter, activeBreak]);

  const relevantRestaurants = useMemo(() => {
    const matchedRestaurantIds = new Set(
      matchingFoods
        .map((food) => food.restaurant?._id || food.restaurant)
        .filter(Boolean)
        .map(String)
    );

    if (matchedRestaurantIds.size === 0) return restaurants;
    const filtered = restaurants.filter((rest) =>
      matchedRestaurantIds.has(String(rest._id))
    );
    return filtered.length > 0 ? filtered : restaurants;
  }, [restaurants, matchingFoods]);

  return (
    <section className="tt-card" aria-labelledby="tt-break-heading">
      <div className="tt-card-header">
        <div>
          <div className="tt-heading-row">
            <h2 id="tt-break-heading">Break-Time Food Recommendations</h2>
            <span className={`tt-source-pill ${dataSource === "api" ? "live" : "demo"}`}>
              {dataSource === "api" ? "Live CampusBite API" : "Fallback Demo Preview"}
            </span>
          </div>
          <p className="tt-muted">
            Matches nearby restaurants and affordable dishes whose prep time fits inside your free period.
          </p>
        </div>
      </div>

      {breaks.length === 0 ? (
        <div className="tt-empty">
          <p>No free periods detected yet.</p>
          <p className="tt-muted">
            Add classes with at least a 15-minute gap on the same day to unlock break food recommendations.
          </p>
        </div>
      ) : (
        <>
          <div className="tt-break-selector" aria-label="Select a detected free period">
            {breaks.map((brk) => (
              <button
                key={brk.id}
                type="button"
                className={`tt-break-chip${activeBreak?.id === brk.id ? " active" : ""}`}
                onClick={() => onSelectBreak(brk)}
              >
                <strong>{brk.day.slice(0, 3)} · {brk.startTime}</strong>
                <span>{brk.durationMinutes} min ({brk.label})</span>
              </button>
            ))}
          </div>

          {activeBreak && (
            <div className="tt-active-break-banner">
              <div>
                <span className="tt-eyebrow">SELECTED FREE SLOT</span>
                <h3>
                  {activeBreak.day} · {activeBreak.label} ({activeBreak.startTime} – {activeBreak.endTime})
                </h3>
              </div>
              <div className="tt-break-metrics">
                <span><strong>{activeBreak.durationMinutes} min</strong> total break</span>
                <span><strong>≤ {Math.max(10, activeBreak.durationMinutes - 5)} min</strong> prep window</span>
              </div>
            </div>
          )}

          <div className="tt-filter-bar">
            <label className="tt-field">
              <span>Max Budget</span>
              <select
                value={maxBudget}
                onChange={(e) => setMaxBudget(e.target.value)}
              >
                {BUDGET_PRESETS.map((preset) => (
                  <option key={preset.label} value={preset.value}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="tt-field">
              <span>Dietary Preference</span>
              <select
                value={dietaryFilter}
                onChange={(e) => setDietaryFilter(e.target.value)}
              >
                <option value="all">All options</option>
                <option value="vegetarian">Vegetarian &amp; Vegan</option>
                <option value="vegan">Vegan only</option>
                <option value="non-vegetarian">Non-Vegetarian</option>
              </select>
            </label>
          </div>

          {errorMessage && (
            <div className="tt-alert tt-alert-warn" role="status">
              <span>{errorMessage}</span>
              {onRetry && (
                <button type="button" className="tt-btn-inline" onClick={onRetry}>
                  Retry API
                </button>
              )}
            </div>
          )}

          {isLoading ? (
            <p className="tt-muted">Loading campus food &amp; restaurant options...</p>
          ) : (
            <div className="tt-suggestions-split">
              <div>
                <h3 className="tt-subhead">
                  Affordable Options That Fit This Break ({matchingFoods.length})
                </h3>
                {matchingFoods.length === 0 ? (
                  <p className="tt-muted">
                    No dishes fit under ₹{maxBudget || "any"} within {Math.max(10, (activeBreak?.durationMinutes || 20) - 5)} minutes. Try increasing the budget or selecting a longer break.
                  </p>
                ) : (
                  <ul className="tt-food-list">
                    {matchingFoods.map((food) => {
                      const restName = food.restaurant?.name || "Campus Eatery";
                      const prepMins = getPrepMinutes(food);
                      return (
                        <li key={food._id || food.name} className="tt-food-item">
                          <div className="tt-food-top">
                            <strong>{food.name}</strong>
                            <span className="tt-price-tag">₹{food.price}</span>
                          </div>
                          <div className="tt-food-meta">
                            <span>{food.cuisine}</span>
                            <span>•</span>
                            <span>{restName}</span>
                            <span>•</span>
                            <span>~{prepMins} min prep</span>
                            {food.dietaryType && (
                              <>
                                <span>•</span>
                                <span className="tt-diet-pill">{food.dietaryType}</span>
                              </>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="tt-subhead">
                  Nearby / Available Restaurants ({relevantRestaurants.length})
                </h3>
                {relevantRestaurants.length === 0 ? (
                  <p className="tt-muted">No nearby restaurants found.</p>
                ) : (
                  <ul className="tt-rest-list">
                    {relevantRestaurants.map((rest) => (
                      <li key={rest._id || rest.name} className="tt-rest-item">
                        <div className="tt-food-top">
                          <strong>{rest.name}</strong>
                          {rest.rating && <span className="tt-rating">★ {rest.rating}</span>}
                        </div>
                        <p className="tt-muted tt-small">
                          {(rest.cuisines || []).join(", ") || "Campus Dining"}
                        </p>
                        <p className="tt-muted tt-small">
                          {rest.location || rest.address || rest.campus || "Near campus"}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
