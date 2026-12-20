import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import BudgetFilter from "../components/BudgetFilter.jsx";
import DetailModal from "../components/DetailModal.jsx";
import FoodCard from "../components/FoodCard.jsx";
import RestaurantCard from "../components/RestaurantCard.jsx";
import {
  buildAvailableCuisines,
  checkSwiggyMcpStatus,
  getFoods,
  getRestaurants
} from "../services/foodService.js";
import { mergeUniqueById } from "../utils/cravingsHelpers.js";
import {
  DIET_FILTER_OPTIONS,
  filterFoods,
  filterRestaurants,
  getRestaurantName,
  parseValidBudgetCap
} from "../utils/foodFilters.js";

const VIEW_TABS = [
  { value: "all", label: "All Results" },
  { value: "foods", label: "Dishes" },
  { value: "restaurants", label: "Restaurants" }
];

const INITIAL_PAGINATION = {
  total: 0,
  page: 1,
  totalPages: 1,
  limit: 100,
  hasMore: false
};

export default function FoodDiscovery() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get("q") || "");
  const [selectedCuisine, setSelectedCuisine] = useState(
    () => searchParams.get("cuisine") || "All"
  );
  const [dietFilter, setDietFilter] = useState("all");
  const [maxPrice, setMaxPrice] = useState("");
  const [viewMode, setViewMode] = useState("all");

  const [foods, setFoods] = useState([]);
  const [restaurants, setRestaurants] = useState([]);
  const [foodsPagination, setFoodsPagination] = useState(INITIAL_PAGINATION);
  const [restaurantsPagination, setRestaurantsPagination] = useState(INITIAL_PAGINATION);
  const [dataSource, setDataSource] = useState("loading");
  const [mcpStatus, setMcpStatus] = useState({ checked: false, available: false, details: null });
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMoreFoods, setIsLoadingMoreFoods] = useState(false);
  const [isLoadingMoreRestaurants, setIsLoadingMoreRestaurants] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [loadMoreError, setLoadMoreError] = useState("");
  const [detailModal, setDetailModal] = useState({ item: null, type: "food" });

  const abortControllerRef = useRef(null);
  const requestIdRef = useRef(0);
  const moreFoodsAbortRef = useRef(null);
  const moreRestAbortRef = useRef(null);

  const cuisineOptions = useMemo(
    () => buildAvailableCuisines(foods, restaurants),
    [foods, restaurants]
  );

  useEffect(() => {
    const urlQuery = searchParams.get("q") || "";
    const urlCuisine = searchParams.get("cuisine");
    setSearchQuery(urlQuery);
    setSelectedCuisine(
      urlCuisine && cuisineOptions.includes(urlCuisine) ? urlCuisine : "All"
    );
  }, [searchParams, cuisineOptions]);

  const loadDiscoveryData = useCallback(async () => {
    abortControllerRef.current?.abort();
    moreFoodsAbortRef.current?.abort();
    moreRestAbortRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const reqId = ++requestIdRef.current;

    setIsLoading(true);
    setIsLoadingMoreFoods(false);
    setIsLoadingMoreRestaurants(false);
    setErrorMessage("");
    setLoadMoreError("");
    try {
      const [foodsRes, restRes, mcpRes] = await Promise.all([
        getFoods({ page: 1 }, { signal: controller.signal }),
        getRestaurants({ page: 1 }, { signal: controller.signal }),
        checkSwiggyMcpStatus()
      ]);
      if (reqId !== requestIdRef.current) return;
      setFoods(foodsRes.items);
      setRestaurants(restRes.items);
      setFoodsPagination(foodsRes.pagination || INITIAL_PAGINATION);
      setRestaurantsPagination(restRes.pagination || INITIAL_PAGINATION);
      setDataSource(foodsRes.source === "api" && restRes.source === "api" ? "api" : "demo");
      setMcpStatus({
        checked: true,
        available: mcpRes.available,
        details: mcpRes.details
      });
    } catch (error) {
      if (reqId !== requestIdRef.current || error?.name === "AbortError") return;
      setErrorMessage(error.message || "Unable to load campus food discovery data.");
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadDiscoveryData();
    return () => {
      requestIdRef.current += 1;
      abortControllerRef.current?.abort();
      moreFoodsAbortRef.current?.abort();
      moreRestAbortRef.current?.abort();
    };
  }, [loadDiscoveryData]);

  async function loadMoreFoods() {
    if (isLoadingMoreFoods || !foodsPagination.hasMore) return;
    moreFoodsAbortRef.current?.abort();
    const controller = new AbortController();
    moreFoodsAbortRef.current = controller;
    const activeReqId = requestIdRef.current;

    setIsLoadingMoreFoods(true);
    setLoadMoreError("");
    try {
      const nextPage = foodsPagination.page + 1;
      const res = await getFoods({ page: nextPage }, { signal: controller.signal });
      if (activeReqId !== requestIdRef.current) return;
      setFoods((prev) => mergeUniqueById(prev, res.items));
      setFoodsPagination(res.pagination || INITIAL_PAGINATION);
    } catch (error) {
      if (activeReqId !== requestIdRef.current || error?.name === "AbortError") return;
      setLoadMoreError(error.message || "Could not load more dishes right now.");
    } finally {
      if (activeReqId === requestIdRef.current) {
        setIsLoadingMoreFoods(false);
      }
    }
  }

  async function loadMoreRestaurants() {
    if (isLoadingMoreRestaurants || !restaurantsPagination.hasMore) return;
    moreRestAbortRef.current?.abort();
    const controller = new AbortController();
    moreRestAbortRef.current = controller;
    const activeReqId = requestIdRef.current;

    setIsLoadingMoreRestaurants(true);
    setLoadMoreError("");
    try {
      const nextPage = restaurantsPagination.page + 1;
      const res = await getRestaurants({ page: nextPage }, { signal: controller.signal });
      if (activeReqId !== requestIdRef.current) return;
      setRestaurants((prev) => mergeUniqueById(prev, res.items));
      setRestaurantsPagination(res.pagination || INITIAL_PAGINATION);
    } catch (error) {
      if (activeReqId !== requestIdRef.current || error?.name === "AbortError") return;
      setLoadMoreError(error.message || "Could not load more restaurants right now.");
    } finally {
      if (activeReqId === requestIdRef.current) {
        setIsLoadingMoreRestaurants(false);
      }
    }
  }

  const filteredFoods = useMemo(
    () =>
      filterFoods(foods, {
        searchQuery,
        cuisine: selectedCuisine,
        dietFilter,
        maxPrice
      }),
    [foods, searchQuery, selectedCuisine, dietFilter, maxPrice]
  );

  const filteredRestaurants = useMemo(
    () =>
      filterRestaurants(restaurants, foods, {
        searchQuery,
        cuisine: selectedCuisine,
        dietFilter,
        maxPrice
      }),
    [restaurants, foods, searchQuery, selectedCuisine, dietFilter, maxPrice]
  );

  const isBudgetInvalid = Number.isNaN(parseValidBudgetCap(maxPrice));

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedCuisine !== "All" ||
    dietFilter !== "all" ||
    maxPrice !== "";

  function clearFilters() {
    setSearchQuery("");
    setSelectedCuisine("All");
    setDietFilter("all");
    setMaxPrice("");
    if (searchParams.toString()) {
      setSearchParams({}, { replace: true });
    }
  }

  const relatedRestaurantFoods = useMemo(() => {
    if (detailModal.type !== "restaurant" || !detailModal.item) return [];
    const targetName = detailModal.item.name.toLowerCase();
    const targetId = detailModal.item._id;
    return filteredFoods.filter((food) => {
      const restId = typeof food.restaurant === "object" ? food.restaurant?._id : null;
      const restName = getRestaurantName(food).toLowerCase();
      return (targetId && restId === targetId) || restName === targetName;
    });
  }, [detailModal, filteredFoods]);

  const showFoods = viewMode === "all" || viewMode === "foods";
  const showRestaurants = viewMode === "all" || viewMode === "restaurants";
  const totalVisible =
    (showFoods ? filteredFoods.length : 0) +
    (showRestaurants ? filteredRestaurants.length : 0);

  return (
    <section className="cb-page-section">
      <div className="cb-container">
        <div className="cb-page-header">
          <div>
            <span className="cb-section-label">Campus Food Discovery</span>
            <h1>Explore dishes &amp; restaurants around campus</h1>
            <p>
              Search by food or restaurant name, filter by cuisine, diet, and budget, or
              signal missing options through CampusCravings.
            </p>
          </div>
          <Link to="/budget-finder" className="cb-btn cb-btn-primary cb-btn-sm">
            Open Budget Finder
          </Link>
        </div>

        {/* Status Banners */}
        {dataSource === "demo" && (
          <div className="cb-demo-banner" role="status">
            <strong>Fallback Preview Data:</strong> Could not reach the live restaurant and
            menu endpoints (<code>GET /api/food</code>, <code>GET /api/restaurants</code>) or
            no backend server is responding. Showing clearly labelled campus demo items.
          </div>
        )}

        {mcpStatus.checked && !mcpStatus.available && (
          <div className="cb-mcp-status-bar" role="status">
            <div>
              <strong>Swiggy MCP Integration:</strong>{" "}
              {mcpStatus.details?.mode === "unavailable_using_local_fallback"
                ? "Live Swiggy MCP OAuth 2.1 is unconfigured on backend — displaying CampusBite database records instead."
                : "Live Swiggy MCP service is unavailable — using fallback campus catalog."}
            </div>
            <Link to="/campus-cravings" className="cb-feature-link">
              Report Missing Cuisine →
            </Link>
          </div>
        )}

        {/* Search & Combined Filters Panel */}
        <div className="cb-filter-panel">
          <div className="cb-filter-top-row">
            <div className="cb-search-input-wrap">
              <input
                type="search"
                className="cb-input"
                placeholder="Search food name or restaurant (e.g. Masala Dosa, Spice Route)..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                aria-label="Search food or restaurants"
              />
            </div>

            <div className="cb-view-tabs" role="tablist" aria-label="Result view">
              {VIEW_TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={viewMode === tab.value}
                  className={`cb-break-tab${viewMode === tab.value ? " active" : ""}`}
                  onClick={() => setViewMode(tab.value)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="cb-filter-group">
            <span className="cb-label">Cuisine</span>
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

          <div className="cb-filter-split">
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

            <BudgetFilter maxPrice={maxPrice} onMaxPriceChange={setMaxPrice} />
          </div>

          <div className="cb-filter-footer">
            <span className="cb-results-count">
              {isBudgetInvalid ? (
                "Enter a valid non-negative budget to filter by price"
              ) : (
                <>
                  Showing <strong>{showFoods ? filteredFoods.length : 0}</strong> dishes and{" "}
                  <strong>{showRestaurants ? filteredRestaurants.length : 0}</strong> restaurants
                  {dataSource === "api" &&
                    (foodsPagination.hasMore || restaurantsPagination.hasMore) && (
                      <>
                        {" "}
                        (loaded {foods.length}/{foodsPagination.total} dishes,{" "}
                        {restaurants.length}/{restaurantsPagination.total} restaurants)
                      </>
                    )}
                </>
              )}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                className="cb-btn cb-btn-secondary cb-btn-sm"
                onClick={clearFilters}
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>

        {/* Loading & Error States */}
        {isLoading && (
          <div className="cb-loading-card">Loading campus food and restaurants...</div>
        )}

        {!isLoading && errorMessage && (
          <div className="cb-alert cb-alert-error" role="alert">
            {errorMessage}{" "}
            <button type="button" className="cb-link-btn" onClick={loadDiscoveryData}>
              Retry
            </button>
          </div>
        )}

        {!isLoading && !errorMessage && loadMoreError && (
          <div className="cb-alert cb-alert-error" role="alert">
            {loadMoreError}
          </div>
        )}

        {/* Empty State -> CampusCravings Journey */}
        {!isLoading && !errorMessage && totalVisible === 0 && (
          <div className="cb-empty-state-card">
            <h2>No matching food or restaurants found</h2>
            <p>
              None of the currently listed campus options match all of your active filters.
              If this cuisine or dish is missing around your campus, tell Swiggy through
              CampusCravings!
            </p>
            <div className="cb-placeholder-actions">
              {hasActiveFilters && (
                <button
                  type="button"
                  className="cb-btn cb-btn-secondary"
                  onClick={clearFilters}
                >
                  Clear All Filters
                </button>
              )}
              <Link to="/campus-cravings" className="cb-btn cb-btn-primary">
                Request Missing Food on CampusCravings
              </Link>
            </div>
          </div>
        )}

        {/* Dishes Grid */}
        {!isLoading && !errorMessage && showFoods && filteredFoods.length > 0 && (
          <section className="cb-dash-block" aria-labelledby="discover-dishes-heading">
            <div className="cb-dash-head">
              <div>
                <h2 id="discover-dishes-heading">Dishes Around Campus ({filteredFoods.length})</h2>
                <p>Click View Details on any meal card for full dish info</p>
              </div>
            </div>
            <div className="cb-cards-grid-4">
              {filteredFoods.map((food) => (
                <FoodCard
                  key={food._id}
                  food={food}
                  onViewDetails={(item) => setDetailModal({ item, type: "food" })}
                />
              ))}
            </div>
            {dataSource === "api" && foodsPagination.hasMore && (
              <div className="cb-placeholder-actions" style={{ marginTop: "18px" }}>
                <button
                  type="button"
                  className="cb-btn cb-btn-secondary"
                  onClick={loadMoreFoods}
                  disabled={isLoadingMoreFoods}
                >
                  {isLoadingMoreFoods
                    ? "Loading more dishes..."
                    : `Load More Dishes (${foods.length} of ${foodsPagination.total} loaded)`}
                </button>
              </div>
            )}
          </section>
        )}

        {/* Restaurants Grid */}
        {!isLoading && !errorMessage && showRestaurants && filteredRestaurants.length > 0 && (
          <section className="cb-dash-block" aria-labelledby="discover-restaurants-heading">
            <div className="cb-dash-head">
              <div>
                <h2 id="discover-restaurants-heading">
                  Campus Restaurants ({filteredRestaurants.length})
                </h2>
                <p>Explore cuisines, price ranges, and menus near your campus</p>
              </div>
            </div>
            <div className="cb-cards-grid-4">
              {filteredRestaurants.map((restaurant) => (
                <RestaurantCard
                  key={restaurant._id}
                  restaurant={restaurant}
                  onViewRestaurant={(item) => setDetailModal({ item, type: "restaurant" })}
                />
              ))}
            </div>
            {dataSource === "api" && restaurantsPagination.hasMore && (
              <div className="cb-placeholder-actions" style={{ marginTop: "18px" }}>
                <button
                  type="button"
                  className="cb-btn cb-btn-secondary"
                  onClick={loadMoreRestaurants}
                  disabled={isLoadingMoreRestaurants}
                >
                  {isLoadingMoreRestaurants
                    ? "Loading more restaurants..."
                    : `Load More Restaurants (${restaurants.length} of ${restaurantsPagination.total} loaded)`}
                </button>
              </div>
            )}
          </section>
        )}

        {/* Persistent CampusCravings Connection */}
        <section className="cb-cravings-spotlight" aria-label="CampusCravings connection">
          <div className="cb-cravings-grid">
            <div>
              <span className="cb-eyebrow-pill">Unmet Food Demand</span>
              <h2>Can&apos;t find the food you actually want?</h2>
              <p>
                CampusBite doesn&apos;t stop at existing menus. Submit a missing dish or
                upvote your favorite cuisine on CampusCravings so Swiggy can identify
                restaurant gaps near your campus.
              </p>
            </div>
            <div className="cb-cravings-actions">
              <Link to="/campus-cravings" className="cb-btn cb-btn-primary">
                Go to CampusCravings
              </Link>
              <Link to="/demand-insights" className="cb-btn cb-btn-ghost">
                View Campus Demand Insights
              </Link>
            </div>
          </div>
        </section>
      </div>

      <DetailModal
        item={detailModal.item}
        type={detailModal.type}
        relatedFoods={relatedRestaurantFoods}
        onClose={() => setDetailModal({ item: null, type: "food" })}
      />
    </section>
  );
}
