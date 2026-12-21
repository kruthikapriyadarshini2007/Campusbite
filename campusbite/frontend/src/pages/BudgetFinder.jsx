import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import BudgetFilter from "../components/BudgetFilter.jsx";
import DetailModal from "../components/DetailModal.jsx";
import FoodCard from "../components/FoodCard.jsx";
import { getCurrentSession } from "../services/authService.js";
import {
  buildAvailableCuisines,
  compareFoodsByRatingDesc,
  getFoodRatingInfo,
  getFoodsByBudget
} from "../services/foodService.js";
import { CUISINE_OPTIONS, getStudentProfile } from "../services/profileService.js";
import { resolveLoadMorePage } from "../utils/cravingsHelpers.js";
import {
  DIET_FILTER_OPTIONS,
  getBudgetTierId,
  getRestaurantName,
  matchesDietFilter,
  parseValidBudgetCap,
  resolveBudgetLoadFailure
} from "../utils/foodFilters.js";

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

const BUDGET_DEBOUNCE_MS = 350;

const INITIAL_PAGINATION = {
  total: 0,
  page: 1,
  totalPages: 1,
  limit: 100,
  hasMore: false
};

export default function BudgetFinder() {
  const [maxBudget, setMaxBudget] = useState("150");
  const [debouncedBudget, setDebouncedBudget] = useState("150");
  const [selectedRange, setSelectedRange] = useState("all-under");
  const [selectedCuisine, setSelectedCuisine] = useState("All");
  const [dietFilter, setDietFilter] = useState("all");
  const [sortBy, setSortBy] = useState("price-asc");

  const [foods, setFoods] = useState([]);
  const [pagination, setPagination] = useState(INITIAL_PAGINATION);
  const [cuisineOptions, setCuisineOptions] = useState(CUISINE_OPTIONS);
  const [dataSource, setDataSource] = useState("loading");
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [loadMoreError, setLoadMoreError] = useState("");
  const [failedLoadMorePage, setFailedLoadMorePage] = useState(null);
  const [selectedFood, setSelectedFood] = useState(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const abortControllerRef = useRef(null);
  const requestIdRef = useRef(0);

  const loadBudgetMeals = useCallback(
    async ({
      budgetValue,
      rangeId = "all-under",
      cuisineValue,
      dietValue,
      page = 1,
      append = false
    }) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const requestId = ++requestIdRef.current;

      if (append) {
        setIsLoadingMore(true);
        setLoadMoreError("");
        setFailedLoadMorePage(null);
      } else {
        setIsLoading(true);
        setErrorMessage("");
        setLoadMoreError("");
        setFailedLoadMorePage(null);
      }

      try {
        const parsedBudget = parseValidBudgetCap(budgetValue);
        const activeRangeOption = RANGE_OPTIONS.find((r) => r.id === rangeId);
        const minPrice =
          activeRangeOption && activeRangeOption.min > 0
            ? String(activeRangeOption.min)
            : undefined;
        const maxPrice =
          parsedBudget !== null && !Number.isNaN(parsedBudget)
            ? String(parsedBudget)
            : undefined;

        const res = await getFoodsByBudget({
          minPrice,
          maxPrice,
          cuisine: cuisineValue !== "All" ? cuisineValue : undefined,
          dietaryType: dietValue !== "all" ? dietValue : undefined,
          page,
          signal: controller.signal
        });

        if (requestId !== requestIdRef.current) return;

        setFoods((prev) => {
          if (!append) return res.items;
          const seen = new Set(prev.map((item) => item._id).filter(Boolean));
          const nextItems = res.items.filter((item) => !item._id || !seen.has(item._id));
          return [...prev, ...nextItems];
        });
        setPagination(res.pagination || INITIAL_PAGINATION);

        if (cuisineValue === "All" && (!budgetValue || budgetValue === "") && !minPrice) {
          setCuisineOptions(buildAvailableCuisines(res.items));
        } else {
          setCuisineOptions((prev) => {
            const merged = new Set([...prev, ...buildAvailableCuisines(res.items)]);
            return Array.from(merged);
          });
        }
        setDataSource(res.source);
      } catch (error) {
        if (requestId !== requestIdRef.current || error?.name === "AbortError") {
          return;
        }
        const failure = resolveBudgetLoadFailure({
          append,
          page,
          message: error.message
        });
        if (failure.preserveFoods) {
          setLoadMoreError(failure.loadMoreError);
          setFailedLoadMorePage(failure.failedLoadMorePage);
        } else {
          setErrorMessage(failure.errorMessage);
        }
      } finally {
        if (requestId === requestIdRef.current) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    []
  );

  // Single initialization flow: read saved student profile first, then fetch meals once.
  useEffect(() => {
    let active = true;

    async function initialize() {
      let initialBudget = "150";
      if (getCurrentSession()?.token) {
        try {
          const profileRes = await getStudentProfile();
          if (!active) return;
          if (profileRes.profile?.usualBudget !== undefined && profileRes.profile?.usualBudget !== null) {
            initialBudget = String(profileRes.profile.usualBudget);
          }
        } catch {
          // Keep default 150 if profile fails
        }
      }

      if (!active) return;
      setMaxBudget(initialBudget);
      setDebouncedBudget(initialBudget);
      setIsInitialized(true);
    }

    initialize();
    return () => {
      active = false;
      requestIdRef.current += 1;
      abortControllerRef.current?.abort();
    };
  }, []);

  const parsedBudgetCap = parseValidBudgetCap(maxBudget);
  const isBudgetInvalid = Number.isNaN(parsedBudgetCap);
  const numericMax = parsedBudgetCap !== null && !isBudgetInvalid ? parsedBudgetCap : null;
  const customRangeTierId =
    selectedRange === "all-under" && numericMax !== null ? getBudgetTierId(numericMax) : null;

  useEffect(() => {
    if (!isInitialized || isBudgetInvalid || maxBudget === debouncedBudget) {
      return undefined;
    }
    const timerId = setTimeout(() => {
      setDebouncedBudget(maxBudget);
    }, BUDGET_DEBOUNCE_MS);
    return () => clearTimeout(timerId);
  }, [isInitialized, maxBudget, debouncedBudget, isBudgetInvalid]);

  useEffect(() => {
    if (!isInitialized || Number.isNaN(parseValidBudgetCap(debouncedBudget))) return;
    loadBudgetMeals({
      budgetValue: debouncedBudget,
      rangeId: selectedRange,
      cuisineValue: selectedCuisine,
      dietValue: dietFilter,
      page: 1,
      append: false
    });
  }, [isInitialized, debouncedBudget, selectedRange, selectedCuisine, dietFilter, loadBudgetMeals]);

  function handleRangeSelect(rangeOption) {
    setSelectedRange(rangeOption.id);
    if (rangeOption.max !== null) {
      const nextVal = String(rangeOption.max);
      setMaxBudget(nextVal);
      setDebouncedBudget(nextVal);
    } else if (rangeOption.id === "above-200") {
      setMaxBudget("");
      setDebouncedBudget("");
    }
  }

  function handleMaxBudgetChange(value) {
    setMaxBudget(value);
    setSelectedRange("all-under");
  }

  const hasRatingData = useMemo(
    () => foods.some((food) => getFoodRatingInfo(food) !== null),
    [foods]
  );

  const hasOnlyRestaurantRatings = useMemo(
    () =>
      hasRatingData &&
      foods.every((food) => {
        const info = getFoodRatingInfo(food);
        return info === null || info.isRestaurantRating;
      }),
    [foods, hasRatingData]
  );

  const effectiveSortBy =
    sortBy === "rating-desc" && !hasRatingData ? "price-asc" : sortBy;

  const matchingMeals = useMemo(() => {
    if (isBudgetInvalid) return [];
    const activeRange = RANGE_OPTIONS.find((r) => r.id === selectedRange) || RANGE_OPTIONS[0];

    const filtered = foods.filter((food) => {
      const price = Number(food.price);
      if (!Number.isFinite(price)) return false;

      // Strict maximum budget rule: meals above maxBudget must never appear.
      if (numericMax !== null && price > numericMax) {
        return false;
      }

      if (selectedRange !== "all-under") {
        if (price < activeRange.min) return false;
        if (activeRange.max !== null && price > activeRange.max) return false;
      }

      if (selectedCuisine !== "All" && food.cuisine !== selectedCuisine) {
        return false;
      }

      if (!matchesDietFilter(food.dietaryType, dietFilter)) {
        return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (effectiveSortBy === "price-desc") return Number(b.price) - Number(a.price);
      if (effectiveSortBy === "rating-desc") return compareFoodsByRatingDesc(a, b);
      return Number(a.price) - Number(b.price);
    });
  }, [foods, isBudgetInvalid, numericMax, selectedRange, selectedCuisine, dietFilter, effectiveSortBy]);

  function resetFilters() {
    setMaxBudget("150");
    setDebouncedBudget("150");
    setSelectedRange("all-under");
    setSelectedCuisine("All");
    setDietFilter("all");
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
            <strong>Fallback Preview Data:</strong> Food discovery API (
            <code>GET /api/food</code>) could not be reached. Strict price-cap filtering is
            active on clearly labelled campus demo items.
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
                  const isTierMatch = !isSelected && customRangeTierId === range.id;
                  return (
                    <button
                      key={range.id}
                      type="button"
                      className={`cb-choice-pill${isSelected ? " selected" : ""}${
                        isTierMatch ? " tier-match" : ""
                      }`}
                      onClick={() => handleRangeSelect(range)}
                      aria-pressed={isSelected}
                      title={
                        isTierMatch
                          ? `Your ₹${numericMax} cap falls within the ${range.label} tier`
                          : undefined
                      }
                    >
                      {range.label}
                    </button>
                  );
                })}
              </div>
              {customRangeTierId && (
                <span className="cb-field-hint">
                  Showing all meals up to ₹{numericMax} (in the{" "}
                  {RANGE_OPTIONS.find((r) => r.id === customRangeTierId)?.label} tier).
                </span>
              )}
            </div>
          </div>

          <div className="cb-filter-split">
            <div className="cb-filter-group">
              <span className="cb-label">Filter by Cuisine</span>
              <div className="cb-choice-grid">
                {["All", ...cuisineOptions].map((cuisine) => {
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

            <div className="cb-filter-group">
              <span className="cb-label">Dietary Preference</span>
              <div className="cb-choice-grid">
                {DIET_FILTER_OPTIONS.map((diet) => {
                  const isSelected = dietFilter === diet.value;
                  return (
                    <button
                      key={diet.value}
                      type="button"
                      className={`cb-choice-pill${isSelected ? " selected" : ""}`}
                      onClick={() => setDietFilter(diet.value)}
                      aria-pressed={isSelected}
                    >
                      {diet.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="cb-filter-footer">
            <span className="cb-results-count">
              {isBudgetInvalid ? (
                "Enter a valid non-negative budget amount to see matching meals"
              ) : (
                <>
                  <strong>{matchingMeals.length}</strong>{" "}
                  {matchingMeals.length === 1 ? "meal" : "meals"} matching
                  {numericMax !== null
                    ? ` under ₹${numericMax}`
                    : selectedRange === "above-200"
                      ? " above ₹200"
                      : " your selection"}
                  {dataSource === "api" && (pagination.hasMore || pagination.total > foods.length) && (
                    <>
                      {" "}
                      (loaded {foods.length} of {pagination.total} API results — page{" "}
                      {pagination.page} of {pagination.totalPages})
                    </>
                  )}
                </>
              )}
            </span>

            <div className="cb-sort-row">
              <label htmlFor="cb-budget-sort" className="cb-label">
                Sort:
              </label>
              <select
                id="cb-budget-sort"
                className="cb-select"
                value={effectiveSortBy}
                onChange={(event) => setSortBy(event.target.value)}
              >
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="rating-desc" disabled={!hasRatingData}>
                  {!hasRatingData
                    ? "Top Rated (Unavailable)"
                    : hasOnlyRestaurantRatings
                      ? "Top Rated (Restaurant)"
                      : "Top Rated"}
                </option>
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
            <button
              type="button"
              className="cb-link-btn"
              onClick={() =>
                loadBudgetMeals({
                  budgetValue: debouncedBudget,
                  rangeId: selectedRange,
                  cuisineValue: selectedCuisine,
                  dietValue: dietFilter,
                  page: 1,
                  append: false
                })
              }
            >
              Retry
            </button>
          </div>
        )}

        {!isLoading && !errorMessage && isBudgetInvalid && (
          <div className="cb-empty-state-card">
            <h2>Invalid budget amount</h2>
            <p>
              Budget values cannot be negative. Enter ₹0 or higher, or reset to the default
              ₹150 campus budget.
            </p>
            <div className="cb-placeholder-actions">
              <button type="button" className="cb-btn cb-btn-primary" onClick={resetFilters}>
                Reset to ₹150 Budget
              </button>
            </div>
          </div>
        )}

        {!isLoading && !errorMessage && !isBudgetInvalid && matchingMeals.length === 0 && (
          <div className="cb-empty-state-card">
            <h2>No meals found within this budget &amp; filter selection</h2>
            <p>
              {numericMax !== null
                ? `No available ${selectedCuisine === "All" ? "" : `${selectedCuisine} `}meals were found at or below ₹${numericMax}. `
                : "No meals match the selected range. "}
              Try raising your budget, adjusting filters, or requesting affordable campus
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

        {!isLoading && !errorMessage && !isBudgetInvalid && matchingMeals.length > 0 && (
          <>
            <section className="cb-dash-block" aria-labelledby="budget-cards-heading">
              <div className="cb-dash-head">
                <div>
                  <h2 id="budget-cards-heading">Matching Meals ({matchingMeals.length})</h2>
                  <p>
                    {numericMax !== null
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

              {loadMoreError && (
                <div
                  className="cb-alert cb-alert-error"
                  role="alert"
                  style={{ marginTop: "16px" }}
                >
                  <span>{loadMoreError}</span>{" "}
                  <button
                    type="button"
                    className="cb-link-btn"
                    disabled={isLoadingMore}
                    onClick={() =>
                      loadBudgetMeals({
                        budgetValue: debouncedBudget,
                        rangeId: selectedRange,
                        cuisineValue: selectedCuisine,
                        dietValue: dietFilter,
                        page: resolveLoadMorePage(pagination, failedLoadMorePage),
                        append: true
                      })
                    }
                  >
                    {isLoadingMore
                      ? "Retrying..."
                      : `Retry Page ${resolveLoadMorePage(pagination, failedLoadMorePage)}`}
                  </button>
                </div>
              )}

              {dataSource === "api" && pagination.hasMore && (
                <div className="cb-placeholder-actions" style={{ marginTop: "18px" }}>
                  <button
                    type="button"
                    className="cb-btn cb-btn-secondary"
                    disabled={isLoadingMore}
                    onClick={() =>
                      loadBudgetMeals({
                        budgetValue: debouncedBudget,
                        rangeId: selectedRange,
                        cuisineValue: selectedCuisine,
                        dietValue: dietFilter,
                        page: resolveLoadMorePage(pagination, failedLoadMorePage),
                        append: true
                      })
                    }
                  >
                    {isLoadingMore
                      ? "Loading more meals..."
                      : `Load More Meals (${foods.length} of ${pagination.total} loaded)`}
                  </button>
                </div>
              )}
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
                      {numericMax !== null && <th>Budget Margin</th>}
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matchingMeals.map((food) => {
                      const diff = numericMax !== null ? numericMax - Number(food.price) : null;
                      return (
                        <tr key={`compare-${food._id}`}>
                          <td>
                            <strong>{food.name}</strong>
                          </td>
                          <td>{getRestaurantName(food) || "Campus Kitchen"}</td>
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
