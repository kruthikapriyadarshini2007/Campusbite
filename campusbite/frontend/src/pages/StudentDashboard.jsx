import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import DetailModal from "../components/DetailModal.jsx";
import FoodCard from "../components/FoodCard.jsx";
import RestaurantCard from "../components/RestaurantCard.jsx";
import { getCuisineRequests } from "../services/api.js";
import { getCurrentSession } from "../services/authService.js";
import {
  buildAvailableCuisines,
  compareFoodsByRatingDesc,
  getFoods,
  getRestaurants,
  getTimetableRecommendations
} from "../services/foodService.js";
import { getStudentProfile } from "../services/profileService.js";
import {
  filterFoods,
  filterRestaurants,
  getRestaurantName,
  matchesDietFilter,
  normalizeText
} from "../utils/foodFilters.js";

export default function StudentDashboard() {
  const navigate = useNavigate();
  const [session, setSession] = useState(() => getCurrentSession());
  const [profile, setProfile] = useState(null);
  const [foods, setFoods] = useState([]);
  const [restaurants, setRestaurants] = useState([]);
  const [timetable, setTimetable] = useState(null);
  const [cravings, setCravings] = useState([]);
  const [cravingsOnline, setCravingsOnline] = useState(false);
  const [cravingsError, setCravingsError] = useState("");
  const [isLoadingCravings, setIsLoadingCravings] = useState(false);

  const [selectedBreakIndex, setSelectedBreakIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCuisine, setActiveCuisine] = useState("All");
  const [detailModal, setDetailModal] = useState({ item: null, type: "food" });

  const [isLoading, setIsLoading] = useState(true);
  const [hasDemoFallback, setHasDemoFallback] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const dashboardRequestIdRef = useRef(0);
  const cravingsRequestIdRef = useRef(0);

  useEffect(() => {
    function syncSession() {
      setSession(getCurrentSession());
    }
    window.addEventListener("campusbite-auth-change", syncSession);
    return () => window.removeEventListener("campusbite-auth-change", syncSession);
  }, []);

  const loadCravings = useCallback(async (campusName) => {
    const requestId = ++cravingsRequestIdRef.current;
    setIsLoadingCravings(true);
    setCravingsError("");

    try {
      const cravingsData = await getCuisineRequests(campusName);
      if (requestId !== cravingsRequestIdRef.current) return;
      const list = Array.isArray(cravingsData)
        ? cravingsData
        : cravingsData?.requests || cravingsData?.cuisines || [];
      setCravings(list.slice(0, 3));
      setCravingsOnline(true);
    } catch (error) {
      if (requestId !== cravingsRequestIdRef.current) return;
      setCravings([]);
      setCravingsOnline(false);
      setCravingsError(
        error.message || "Could not load CampusCravings requests right now."
      );
    } finally {
      if (requestId === cravingsRequestIdRef.current) {
        setIsLoadingCravings(false);
      }
    }
  }, []);

  const loadDashboard = useCallback(async () => {
    if (!session?.token) return;
    const requestId = ++dashboardRequestIdRef.current;

    setIsLoading(true);
    setErrorMessage("");
    try {
      const [profileRes, foodsRes, restRes, timetableRes] = await Promise.all([
        getStudentProfile(),
        getFoods(),
        getRestaurants(),
        getTimetableRecommendations()
      ]);

      if (requestId !== dashboardRequestIdRef.current) return;

      setProfile(profileRes.profile);
      setFoods(foodsRes.items);
      setRestaurants(restRes.items);
      setTimetable(timetableRes.timetable);
      setHasDemoFallback(
        profileRes.source !== "api" ||
          foodsRes.source !== "api" ||
          restRes.source !== "api"
      );

      await loadCravings(profileRes.profile.campus);
    } catch (error) {
      if (requestId !== dashboardRequestIdRef.current) return;
      setErrorMessage(error.message || "Failed to load dashboard data.");
    } finally {
      if (requestId === dashboardRequestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [session?.token, loadCravings]);

  useEffect(() => {
    loadDashboard();
    return () => {
      dashboardRequestIdRef.current += 1;
      cravingsRequestIdRef.current += 1;
    };
  }, [loadDashboard]);

  const cuisineOptions = useMemo(
    () => buildAvailableCuisines(foods, restaurants),
    [foods, restaurants]
  );

  const usualBudget = Number(profile?.usualBudget ?? 150);
  const preferredCuisines = profile?.preferredCuisines || [];
  const dietaryPreference = profile?.dietaryPreference || "no-preference";
  const effectiveDietFilter =
    dietaryPreference === "no-preference" ? "all" : dietaryPreference;

  const filteredFoods = useMemo(
    () =>
      filterFoods(foods, {
        searchQuery,
        cuisine: activeCuisine,
        dietFilter: effectiveDietFilter
      }),
    [foods, searchQuery, activeCuisine, effectiveDietFilter]
  );

  const filteredRestaurants = useMemo(
    () =>
      filterRestaurants(restaurants, foods, {
        searchQuery,
        cuisine: activeCuisine,
        dietFilter: effectiveDietFilter
      }),
    [restaurants, foods, searchQuery, activeCuisine, effectiveDietFilter]
  );

  const budgetFoods = useMemo(
    () =>
      filteredFoods.filter(
        (food) =>
          food.isAvailable !== false &&
          Number(food.price) <= usualBudget
      ),
    [filteredFoods, usualBudget]
  );

  const recommendedFoods = useMemo(() => {
    const preferredSet = new Set(
      preferredCuisines
        .map((cuisine) => normalizeText(cuisine))
        .filter(Boolean)
    );
    const matches = budgetFoods.filter((food) => {
      if (preferredSet.size === 0) return true;
      const normalizedFoodCuisine = normalizeText(food.cuisine);
      return Boolean(normalizedFoodCuisine) && preferredSet.has(normalizedFoodCuisine);
    });

    if (matches.length > 0) return matches.slice(0, 4);
    return budgetFoods.slice(0, 4);
  }, [preferredCuisines, budgetFoods]);

  const popularFoods = useMemo(
    () =>
      [...filteredFoods]
        .filter((food) => food.isAvailable !== false)
        .sort(compareFoodsByRatingDesc)
        .slice(0, 4),
    [filteredFoods]
  );

  const upcomingBreaks = useMemo(() => {
    if (!timetable) return [];
    if (Array.isArray(timetable.upcomingBreaks) && timetable.upcomingBreaks.length > 0) {
      return timetable.upcomingBreaks;
    }
    if (timetable.nextFreePeriod) {
      return [timetable.nextFreePeriod];
    }
    return [];
  }, [timetable]);

  const activeBreak = upcomingBreaks[selectedBreakIndex] || upcomingBreaks[0] || null;

  const breakSuggestions = useMemo(() => {
    const breakMinutes = activeBreak?.durationMinutes || 40;
    return budgetFoods
      .filter((food) => {
        const withinTime =
          typeof food.prepTimeMinutes === "number"
            ? food.prepTimeMinutes + 10 <= breakMinutes
            : true;
        return withinTime && matchesDietFilter(food.dietaryType, effectiveDietFilter);
      })
      .slice(0, 3);
  }, [budgetFoods, activeBreak, effectiveDietFilter]);

  function handleSearchSubmit(event) {
    event.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/discover?q=${encodeURIComponent(q)}` : "/discover");
  }

  if (!session?.token) {
    return (
      <Navigate
        to="/login"
        replace
        state={{
          from: "/dashboard",
          authNotice: "Please log in to view your personalized student dashboard."
        }}
      />
    );
  }

  if (isLoading) {
    return (
      <section className="cb-page-section">
        <div className="cb-container">
          <div className="cb-loading-card">Loading your personalized campus dashboard...</div>
        </div>
      </section>
    );
  }

  if (errorMessage && !profile) {
    return (
      <section className="cb-page-section">
        <div className="cb-container">
          <div className="cb-alert cb-alert-error" role="alert">
            <span>{errorMessage}</span>{" "}
            <button
              type="button"
              className="cb-link-btn"
              onClick={loadDashboard}
              disabled={isLoading}
            >
              Retry
            </button>
          </div>
          <div className="cb-empty-state-card">
            <h2>Unable to load your campus dashboard</h2>
            <p>{errorMessage}</p>
            <div className="cb-placeholder-actions">
              <button
                type="button"
                className="cb-btn cb-btn-primary"
                onClick={loadDashboard}
                disabled={isLoading}
              >
                Retry
              </button>
              <Link to="/discover" className="cb-btn cb-btn-secondary">
                Explore Food Discovery
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="cb-page-section">
      <div className="cb-container">
        {/* Personalized Welcome Header */}
        <div className="cb-dashboard-hero">
          <div className="cb-dashboard-welcome">
            <span className="cb-eyebrow-pill">
              <span className="cb-eyebrow-dot" aria-hidden="true" />
              {profile?.college} · {profile?.campus}
            </span>
            <h1>Welcome back, {profile?.name}</h1>
            <p>
              Showing campus meal options tailored to your{" "}
              <strong>₹{usualBudget}</strong> usual budget
              {preferredCuisines.length > 0 && (
                <> and preferred cuisines ({preferredCuisines.join(", ")})</>
              )}
              .
            </p>
          </div>

          <div className="cb-dashboard-quick-nav">
            <Link to="/profile" className="cb-btn cb-btn-secondary cb-btn-sm">
              Edit Preferences
            </Link>
            <Link to="/budget-finder" className="cb-btn cb-btn-primary cb-btn-sm">
              Budget Finder
            </Link>
          </div>
        </div>

        {/* Search + Feature Quick Links */}
        <div className="cb-dashboard-toolbar">
          <form className="cb-search-bar" onSubmit={handleSearchSubmit}>
            <input
              type="search"
              className="cb-input"
              placeholder="Search food, cuisine, or campus restaurant (e.g. Dosa, Chinese)..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              aria-label="Search campus food"
            />
            <button type="submit" className="cb-btn cb-btn-primary cb-btn-sm">
              Search Food
            </button>
          </form>

          <div className="cb-quick-pills" aria-label="Quick feature links">
            <Link to="/discover" className="cb-quick-pill">Food Discovery</Link>
            <Link to="/budget-finder" className="cb-quick-pill">Budget Finder</Link>
            <Link to="/campus-cravings" className="cb-quick-pill">CampusCravings</Link>
            <Link to="/groupbite" className="cb-quick-pill">GroupBite</Link>
            <Link to="/demand-insights" className="cb-quick-pill">Demand Insights</Link>
          </div>
        </div>

        {hasDemoFallback && (
          <div className="cb-demo-banner" role="status">
            <strong>Fallback Preview Mode:</strong> One or more core backend endpoints could
            not be reached, so demonstration campus records are shown below.
          </div>
        )}

        {errorMessage && (
          <div className="cb-alert cb-alert-error" role="alert">
            <span>{errorMessage}</span>{" "}
            <button
              type="button"
              className="cb-link-btn"
              onClick={loadDashboard}
              disabled={isLoading}
            >
              Retry
            </button>
          </div>
        )}

        {/* Section 4: Explore By Cuisine */}
        <section className="cb-dash-block" aria-labelledby="dash-cuisines">
          <div className="cb-dash-head">
            <div>
              <h2 id="dash-cuisines">Explore By Cuisine</h2>
              <p>Filter dashboard cards by cuisine or jump to full discovery</p>
            </div>
            <Link
              to={
                activeCuisine !== "All"
                  ? `/discover?cuisine=${encodeURIComponent(activeCuisine)}`
                  : "/discover"
              }
              className="cb-feature-link"
            >
              Full Food Discovery →
            </Link>
          </div>

          <div className="cb-cuisine-strip">
            {["All", ...cuisineOptions].map((cuisine) => (
              <button
                key={cuisine}
                type="button"
                className={`cb-choice-pill${activeCuisine === cuisine ? " selected" : ""}`}
                onClick={() => setActiveCuisine(cuisine)}
              >
                {cuisine}
              </button>
            ))}
          </div>
        </section>

        {/* Section 5: Your Next Meal Break (Timetable-Based Recommendations) */}
        <section className="cb-dash-block cb-timetable-card" aria-labelledby="dash-timetable">
          <div className="cb-dash-head">
            <div>
              <span className="cb-placeholder-badge" style={{ marginBottom: "8px" }}>
                {timetable?.isDemoData ? "Demo Timetable Preview" : "Timetable Integration"}
              </span>
              <h2 id="dash-timetable">Your Next Meal Break</h2>
              {activeBreak ? (
                <p>
                  You have a <strong>{activeBreak.durationMinutes}-minute break</strong> (
                  {activeBreak.startTime} – {activeBreak.endTime}). Explore food options
                  within your ₹{usualBudget} budget.
                </p>
              ) : (
                <p>No upcoming free period found in your timetable yet.</p>
              )}
            </div>

            {upcomingBreaks.length > 1 && (
              <div className="cb-break-tabs" role="tablist" aria-label="Upcoming breaks">
                {upcomingBreaks.map((brk, idx) => (
                  <button
                    key={`${brk.label}-${brk.startTime}`}
                    type="button"
                    role="tab"
                    aria-selected={selectedBreakIndex === idx}
                    className={`cb-break-tab${selectedBreakIndex === idx ? " active" : ""}`}
                    onClick={() => setSelectedBreakIndex(idx)}
                  >
                    {brk.label} · {brk.durationMinutes}m
                  </button>
                ))}
              </div>
            )}
          </div>

          {breakSuggestions.length > 0 ? (
            <div className="cb-cards-grid-3">
              {breakSuggestions.map((food) => (
                <FoodCard
                  key={food._id}
                  food={food}
                  onViewDetails={(item) => setDetailModal({ item, type: "food" })}
                />
              ))}
            </div>
          ) : (
            <div className="cb-empty-inline">
              No dishes fit both this break window and your current filters. Try{" "}
              <button
                type="button"
                className="cb-link-btn"
                onClick={() => {
                  setActiveCuisine("All");
                  setSearchQuery("");
                }}
              >
                clearing filters
              </button>{" "}
              or adjusting your budget in <Link to="/profile">Profile</Link>.
            </div>
          )}
        </section>

        {/* Section 3: Recommended For You */}
        <section className="cb-dash-block" aria-labelledby="dash-recommended">
          <div className="cb-dash-head">
            <div>
              <h2 id="dash-recommended">Recommended For You</h2>
              <p>
                Matched to your {dietaryPreference.replace("-", " ")} preference, preferred
                cuisines, and ₹{usualBudget} budget
              </p>
            </div>
            <Link to="/profile" className="cb-feature-link">
              Update preferences →
            </Link>
          </div>

          {recommendedFoods.length > 0 ? (
            <div className="cb-cards-grid-4">
              {recommendedFoods.map((food) => (
                <FoodCard
                  key={food._id}
                  food={food}
                  onViewDetails={(item) => setDetailModal({ item, type: "food" })}
                />
              ))}
            </div>
          ) : (
            <div className="cb-empty-inline">
              No exact matches found for the current search/cuisine filter.{" "}
              <Link to="/campus-cravings">Request what you want on CampusCravings →</Link>
            </div>
          )}
        </section>

        {/* Section 2: Meals Within Your Budget */}
        <section className="cb-dash-block" aria-labelledby="dash-budget">
          <div className="cb-dash-head">
            <div>
              <h2 id="dash-budget">Meals Within Your Budget (Up to ₹{usualBudget})</h2>
              <p>Verified price cap filtering—items above ₹{usualBudget} are excluded</p>
            </div>
            <Link to="/budget-finder" className="cb-feature-link">
              Open Budget Finder →
            </Link>
          </div>

          {budgetFoods.length > 0 ? (
            <div className="cb-cards-grid-4">
              {budgetFoods.slice(0, 4).map((food) => (
                <FoodCard
                  key={food._id}
                  food={food}
                  onViewDetails={(item) => setDetailModal({ item, type: "food" })}
                />
              ))}
            </div>
          ) : (
            <div className="cb-empty-inline">
              No matching meals found under ₹{usualBudget}. Try increasing your usual budget
              in <Link to="/profile">Profile</Link> or check{" "}
              <Link to="/budget-finder">Budget Finder</Link>.
            </div>
          )}
        </section>

        {/* Section 1: Popular Near Your Campus */}
        <section className="cb-dash-block" aria-labelledby="dash-popular">
          <div className="cb-dash-head">
            <div>
              <h2 id="dash-popular">Popular Near Your Campus</h2>
              <p>Top-rated dishes and campus-area restaurants around {profile?.campus}</p>
            </div>
            <Link to="/discover" className="cb-feature-link">
              See all restaurants →
            </Link>
          </div>

          {popularFoods.length > 0 ? (
            <div className="cb-cards-grid-4" style={{ marginBottom: "22px" }}>
              {popularFoods.map((food) => (
                <FoodCard
                  key={food._id}
                  food={food}
                  onViewDetails={(item) => setDetailModal({ item, type: "food" })}
                />
              ))}
            </div>
          ) : (
            <div className="cb-empty-inline" style={{ marginBottom: "22px" }}>
              No popular dishes match your current cuisine, search, or{" "}
              {dietaryPreference.replace("-", " ")} filter.{" "}
              <Link to="/campus-cravings">Request it on CampusCravings →</Link>
            </div>
          )}

          {filteredRestaurants.length > 0 ? (
            <div className="cb-cards-grid-4">
              {filteredRestaurants.map((restaurant) => (
                <RestaurantCard
                  key={restaurant._id}
                  restaurant={restaurant}
                  onViewRestaurant={(item) => setDetailModal({ item, type: "restaurant" })}
                />
              ))}
            </div>
          ) : (
            <div className="cb-empty-inline">
              No campus restaurants match your current search, cuisine, and dietary filter.{" "}
              <button
                type="button"
                className="cb-link-btn"
                onClick={() => {
                  setActiveCuisine("All");
                  setSearchQuery("");
                }}
              >
                Reset search &amp; cuisine
              </button>
            </div>
          )}
        </section>

        {/* Section 6: Discover What Your Campus Wants */}
        <section className="cb-dash-block cb-cravings-spotlight" aria-labelledby="dash-cravings">
          <div className="cb-cravings-grid">
            <div>
              <span className="cb-eyebrow-pill">Unmet Food Demand</span>
              <h2 id="dash-cravings">Discover What Your Campus Wants</h2>
              <p>
                Can&apos;t find the cuisine or dish you want near {profile?.campus}? Submit
                a request or vote on CampusCravings, coordinate a GroupBite order with
                friends, or view aggregated campus demand insights.
              </p>

              {isLoadingCravings && (
                <p className="cb-field-hint" style={{ marginTop: "12px" }}>
                  Loading live CampusCravings requests...
                </p>
              )}

              {!isLoadingCravings && cravingsError && (
                <div className="cb-alert cb-alert-error" role="alert" style={{ marginTop: "14px", marginBottom: 0 }}>
                  <span>{cravingsError}</span>{" "}
                  <button
                    type="button"
                    className="cb-link-btn"
                    onClick={() => loadCravings(profile?.campus)}
                    disabled={isLoadingCravings}
                  >
                    Retry
                  </button>
                </div>
              )}

              {!isLoadingCravings && !cravingsError && cravingsOnline && cravings.length > 0 && (
                <div className="cb-craving-live-list">
                  <strong>Live CampusCravings requests:</strong>
                  <ul>
                    {cravings.map((reqItem) => (
                      <li key={reqItem._id}>
                        <span>
                          {reqItem.dish || reqItem.cuisine} ({reqItem.cuisine})
                        </span>
                        <span>{reqItem.voteCount || 0} votes</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="cb-cravings-actions">
              <Link to="/campus-cravings" className="cb-btn cb-btn-primary">
                Open CampusCravings
              </Link>
              <Link to="/groupbite" className="cb-btn cb-btn-ghost">
                Plan a GroupBite Meal
              </Link>
              <Link to="/demand-insights" className="cb-btn cb-btn-ghost">
                View Demand Insights
              </Link>
            </div>
          </div>
        </section>
      </div>

      <DetailModal
        item={detailModal.item}
        type={detailModal.type}
        relatedFoods={
          detailModal.type === "restaurant" && detailModal.item
            ? filteredFoods.filter((food) => {
                const restId = typeof food.restaurant === "object" ? food.restaurant?._id : null;
                const restName = getRestaurantName(food);
                return (
                  (detailModal.item._id && restId === detailModal.item._id) ||
                  restName.toLowerCase() === detailModal.item.name.toLowerCase()
                );
              })
            : []
        }
        onClose={() => setDetailModal({ item: null, type: "food" })}
      />
    </section>
  );
}
