import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import BudgetFilter from "../components/BudgetFilter.jsx";
import DetailModal from "../components/DetailModal.jsx";
import FoodCard from "../components/FoodCard.jsx";
import { getFoodsByBudget } from "../services/foodService.js";
import { CUISINE_OPTIONS, getStudentProfile } from "../services/profileService.js";

const RANGE_OPTIONS = [
  { id: "all-under", label: "All within max budget", min: 0, max: null },
  { id: "under-100", label: "Under ₹100", min: 0, max: 100 },
  { id: "100-150", label: "₹100 – ₹150", min: 100, max: 150 },
  { id: "150-200", label: "₹150 – ₹200", min: 150, max: 200 },
  { id: "above-200", label: "Above ₹200", min: 201, max: null }
];

const BUDGET_PRESETS = [
  { label: "Up to ₹100", value: "100" },
  { label: "Up to ₹150", value: "150" },
  { label: "Up to ₹200", value: "200" },
  { label: "Up to ₹250", value: "250" }
];

function getRestaurantName(food) {
  return (
    (typeof food.restaurant === "object" ? food.restaurant?.name : food.restaurant) ||
    food.restaurantName ||
    "Campus Kitchen"
  );
}

export default function BudgetFinder() {
  const [maxBudget, setMaxBudget] = useState("150");
  const [selectedRange, setSelectedRange] = useState("all-under");
  const [selectedCuisine, setSelectedCuisine] = useState("All");
  const [sortBy, setSortBy] = useState("price-asc");

  const [foods, setFoods] = useState([]);
  const [dataSource, setDataSource] = useState("loading");
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [selectedFood, setSelectedFood] = useState(null);

  useEffect(() => {
    let active = true;
    getStudentProfile()
      .then((res) => {
        if (!active) return;
        if (res.profile?.usualBudget) {
          setMaxBudget(String(res.profile.usualBudget));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const numericMax = maxBudget !== "" ? Number(maxBudget) : null;

  const loadBudgetMeals = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage("");
    try {
      const res = await getFoodsByBudget({
        maxPrice: maxBudget !== "" ? maxBudget : undefined,
        cuisine: selectedCuisine !== "All" ? selectedCuisine : undefined
      });
      setFoods(res.items);
      setDataSource(res.source);
    } catch (error) {
      setErrorMessage(error.message || "Could not load budget-friendly meals.");
    } finally {
      setIsLoading(false);
    }
  }, [maxBudget, selectedCuisine]);

  useEffect(() => {
    loadBudgetMeals();
  }, [loadBudgetMeals]);

  function handleRangeSelect(rangeOption) {
    setSelectedRange(rangeOption.id);
    if (rangeOption.max !== null) {
      setMaxBudget(String(rangeOption.max));
    } else if (rangeOption.id === "above-200") {
      setMaxBudget("");
    }
  }

  function handleMaxBudgetChange(value) {
    setMaxBudget(value);
    setSelectedRange("all-under");
  }

  const matchingMeals = useMemo(() => {
    const activeRange = RANGE_OPTIONS.find((r) => r.id === selectedRange) || RANGE_OPTIONS[0];

    const filtered = foods.filter((food) => {
      const price = Number(food.price);
      if (!Number.isFinite(price)) return false;

      // Strict maximum budget rule: meals above maxBudget must never appear.
      if (numericMax !== null && Number.isFinite(numericMax) && price > numericMax) {
        return false;
      }

      if (selectedRange !== "all-under") {
        if (price < activeRange.min) return false;
        if (activeRange.max !== null && price > activeRange.max) return false;
      }

      if (selectedCuisine !== "All" && food.cuisine !== selectedCuisine) {
        return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "price-desc") return Number(b.price) - Number(a.price);
      if (sortBy === "rating-desc") return (b.rating || 0) - (a.rating || 0);
      return Number(a.price) - Number(b.price);
    });
  }, [foods, numericMax, selectedRange, selectedCuisine, sortBy]);

  function resetFilters() {
    setMaxBudget("150");
    setSelectedRange("all-under");
    setSelectedCuisine("All");
    setSortBy("price-asc");
  }

  return (
    <section className="cb-page-section">
      <div className="cb-container">
        <div className="cb-page-header">
          <div>
            <span className="cb-section-label">Smart Budget Discovery</span>
            <h1>Find Good Food Within Your Budget</h1>
            <p>
              Enter your maximum budget or choose a spending range to see strictly matching
              meals and compare prices side by side.
            </p>
          </div>
          <Link to="/discover" className="cb-btn cb-btn-secondary cb-btn-sm">
            Full Food Discovery →
          </Link>
        </div>

        {dataSource === "demo" && (
          <div className="cb-demo-banner" role="status">
            <strong>Demonstration Preview Data:</strong> Budget API (
            <code>GET /api/food/budget</code>) is pending Developer 2 integration. Strict
            price-cap filtering is active on clearly labelled campus demo items.
          </div>
        )}

        <div className="cb-filter-panel">
          <div className="cb-filter-split">
            <BudgetFilter
              maxPrice={maxBudget}
              onMaxPriceChange={handleMaxBudgetChange}
              presets={BUDGET_PRESETS}
              label="Enter Maximum Budget (₹)"
            />

            <div className="cb-filter-group">
              <span className="cb-label">Or Select Budget Range</span>
              <div className="cb-choice-grid">
                {RANGE_OPTIONS.map((range) => {
                  const isSelected = selectedRange === range.id;
                  return (
                    <button
                      key={range.id}
                      type="button"
                      className={`cb-choice-pill${isSelected ? " selected" : ""}`}
                      onClick={() => handleRangeSelect(range)}
                      aria-pressed={isSelected}
                    >
                      {range.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="cb-filter-group">
            <span className="cb-label">Filter by Cuisine</span>
            <div className="cb-choice-grid">
              {["All", ...CUISINE_OPTIONS].map((cuisine) => {
                const isSelected = selectedCuisine === cuisine;
                return (
                  <button
                    key={cuisine}
                    type="button"
                    className={`cb-choice-pill${isSelected ? " selected" : ""}`}
                    onClick={() => setSelectedCuisine(cuisine)}
                    aria-pressed={isSelected}
                  >
                    {cuisine}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="cb-filter-footer">
            <span className="cb-results-count">
              <strong>{matchingMeals.length}</strong>{" "}
              {matchingMeals.length === 1 ? "meal" : "meals"} matching
              {numericMax !== null && Number.isFinite(numericMax)
                ? ` under ₹${numericMax}`
                : " your selection"}
            </span>

            <div className="cb-sort-row">
              <label htmlFor="cb-budget-sort" className="cb-label">
                Sort:
              </label>
              <select
                id="cb-budget-sort"
                className="cb-select"
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
              >
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="rating-desc">Top Rated</option>
              </select>
              <button
                type="button"
                className="cb-btn cb-btn-secondary cb-btn-sm"
                onClick={resetFilters}
              >
                Reset
              </button>
            </div>
          </div>
        </div>

        {isLoading && (
          <div className="cb-loading-card">Finding meals within your budget...</div>
        )}

        {!isLoading && errorMessage && (
          <div className="cb-alert cb-alert-error" role="alert">
            {errorMessage}{" "}
            <button type="button" className="cb-link-btn" onClick={loadBudgetMeals}>
              Retry
            </button>
          </div>
        )}

        {!isLoading && !errorMessage && matchingMeals.length === 0 && (
          <div className="cb-empty-state-card">
            <h2>No meals found within this budget &amp; cuisine</h2>
            <p>
              {numericMax !== null && Number.isFinite(numericMax)
                ? `No available ${selectedCuisine === "All" ? "" : `${selectedCuisine} `}meals were found at or below ₹${numericMax}. `
                : "No meals match the selected range. "}
              Try raising your budget, switching cuisines, or requesting affordable campus
              options on CampusCravings.
            </p>
            <div className="cb-placeholder-actions">
              <button
                type="button"
                className="cb-btn cb-btn-secondary"
                onClick={resetFilters}
              >
                Reset to ₹150 All Cuisines
              </button>
              <Link to="/campus-cravings" className="cb-btn cb-btn-primary">
                Request Affordable Option on CampusCravings
              </Link>
            </div>
          </div>
        )}

        {!isLoading && !errorMessage && matchingMeals.length > 0 && (
          <>
            <section className="cb-dash-block" aria-labelledby="budget-cards-heading">
              <div className="cb-dash-head">
                <div>
                  <h2 id="budget-cards-heading">Matching Meals ({matchingMeals.length})</h2>
                  <p>
                    {numericMax !== null && Number.isFinite(numericMax)
                      ? `Every dish listed here is priced at ₹${numericMax} or less`
                      : "Meals sorted by your chosen comparison criteria"}
                  </p>
                </div>
              </div>

              <div className="cb-cards-grid-4">
                {matchingMeals.map((food) => (
                  <FoodCard
                    key={food._id}
                    food={food}
                    onViewDetails={(item) => setSelectedFood(item)}
                  />
                ))}
              </div>
            </section>

            {/* Compare Meal Prices Table */}
            <section className="cb-dash-block" aria-labelledby="budget-compare-heading">
              <div className="cb-dash-head">
                <div>
                  <h2 id="budget-compare-heading">Compare Meal Prices</h2>
                  <p>Side-by-side price comparison across matching campus dishes</p>
                </div>
              </div>

              <div className="cb-compare-table-wrap">
                <table className="cb-compare-table">
                  <thead>
                    <tr>
                      <th>Dish</th>
                      <th>Restaurant</th>
                      <th>Cuisine</th>
                      <th>Price</th>
                      {numericMax !== null && Number.isFinite(numericMax) && (
                        <th>Budget Margin</th>
                      )}
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matchingMeals.map((food) => {
                      const diff =
                        numericMax !== null && Number.isFinite(numericMax)
                          ? numericMax - Number(food.price)
                          : null;
                      return (
                        <tr key={`compare-${food._id}`}>
                          <td>
                            <strong>{food.name}</strong>
                          </td>
                          <td>{getRestaurantName(food)}</td>
                          <td>{food.cuisine}</td>
                          <td>
                            <strong className="cb-price-text">₹{food.price}</strong>
                          </td>
                          {diff !== null && (
                            <td>
                              <span className="cb-badge-success">
                                {diff === 0 ? "Exact match" : `Saves ₹${diff}`}
                              </span>
                            </td>
                          )}
                          <td>
                            <button
                              type="button"
                              className="cb-btn cb-btn-secondary cb-btn-sm"
                              onClick={() => setSelectedFood(food)}
                            >
                              Details
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>

      <DetailModal
        item={selectedFood}
        type="food"
        onClose={() => setSelectedFood(null)}
      />
    </section>
  );
}
