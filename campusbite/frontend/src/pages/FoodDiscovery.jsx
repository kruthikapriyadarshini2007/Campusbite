import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import BudgetFilter from "../components/BudgetFilter.jsx";
import DetailModal from "../components/DetailModal.jsx";
import FoodCard from "../components/FoodCard.jsx";
import RestaurantCard from "../components/RestaurantCard.jsx";
import { getCurrentSession } from "../services/authService.js";
import {
  beginSwiggyOAuth,
  buildAvailableCuisines,
  checkSwiggyMcpStatus,
  disconnectSwiggySession,
  fetchSwiggyAddresses,
  fetchSwiggyPartnerInsights,
  getFoods,
  getRestaurants,
  loadDiscoveryCatalog,
  searchLiveSwiggyRestaurants
} from "../services/foodService.js";
import { mergeUniqueById } from "../utils/cravingsHelpers.js";
import {
  DIET_FILTER_OPTIONS,
  filterFoods,
  filterRestaurants,
  mergeDiscoveryCuisines,
  parseValidBudgetCap,
  resolveUrlCuisineSelection
} from "../utils/foodFilters.js";
import {
  classifySwiggyError,
  deriveSwiggyConnectionState,
  formatSwiggyAddressLabel,
  getRelatedFoodsForRestaurantModal,
  isSafeAuthorizeRedirectUrl,
  parseSwiggyOAuthCallbackParams,
  parseValidCoordinates,
  resolveDefaultSwiggyAddressId
} from "../utils/swiggyHelpers.js";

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

const CATALOG_SOURCE_META = {
  api: {
    label: "CampusBite Database",
    badgeClass: "source-db"
  },
  demo: {
    label: "Static Demo Preview",
    badgeClass: "source-demo"
  }
};

const SWIGGY_STATE_BADGES = {
  loading: { label: "Checking Swiggy...", className: "state-muted" },
  connecting: { label: "Connecting...", className: "state-muted" },
  connected: { label: "Connected · Live Swiggy MCP", className: "state-connected" },
  expired: { label: "Swiggy Session Expired", className: "state-warn" },
  error: { label: "Connection Error", className: "state-error" },
  disconnected: { label: "Disconnected", className: "state-muted" }
};

const OPPORTUNITY_LABELS = {
  high_unmet_demand: { label: "High Unmet Demand", className: "opp-high" },
  moderate_opportunity: { label: "Moderate Opportunity", className: "opp-moderate" },
  covered: { label: "Covered Locally", className: "opp-covered" }
};

export default function FoodDiscovery() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [session, setSession] = useState(() => getCurrentSession());
  const isAuthenticated = Boolean(session?.token);
  const urlCuisineParam = (searchParams.get("cuisine") || "").trim();

  const [searchQuery, setSearchQuery] = useState(() => searchParams.get("q") || "");
  const [selectedCuisine, setSelectedCuisine] = useState(() =>
    resolveUrlCuisineSelection(urlCuisineParam)
  );
  const [dietFilter, setDietFilter] = useState("all");
  const [maxPrice, setMaxPrice] = useState("");
  const [viewMode, setViewMode] = useState("all");

  const [foods, setFoods] = useState([]);
  const [restaurants, setRestaurants] = useState([]);
  const [foodsPagination, setFoodsPagination] = useState(INITIAL_PAGINATION);
  const [restaurantsPagination, setRestaurantsPagination] = useState(INITIAL_PAGINATION);
  const [dataSource, setDataSource] = useState("loading");
  const [mcpStatus, setMcpStatus] = useState({ checked: false, available: false, details: null, error: "" });

  // Isolated Swiggy Food MCP state (never populated from MongoDB or demo records)
  const [swiggyStatusLoading, setSwiggyStatusLoading] = useState(true);
  const [isConnectingSwiggy, setIsConnectingSwiggy] = useState(false);
  const [isDisconnectingSwiggy, setIsDisconnectingSwiggy] = useState(false);
  const [swiggyAuthExpired, setSwiggyAuthExpired] = useState(false);
  const [swiggyFeedback, setSwiggyFeedback] = useState(null);

  const [swiggyAddresses, setSwiggyAddresses] = useState([]);
  const [swiggyAddressesLoading, setSwiggyAddressesLoading] = useState(false);
  const [swiggyAddressesError, setSwiggyAddressesError] = useState("");
  const [selectedAddressId, setSelectedAddressId] = useState("");

  const [swiggyQuery, setSwiggyQuery] = useState("");
  const [coordLat, setCoordLat] = useState("");
  const [coordLng, setCoordLng] = useState("");
  const [liveSwiggyRestaurants, setLiveSwiggyRestaurants] = useState([]);
  const [swiggySearching, setSwiggySearching] = useState(false);
  const [swiggySearchError, setSwiggySearchError] = useState("");
  const [hasSearchedSwiggy, setHasSearchedSwiggy] = useState(false);
  const [lastSwiggyQuery, setLastSwiggyQuery] = useState("");

  // Partner insights (CampusBite Demand Database — separate from live Swiggy search)
  const [partnerInsights, setPartnerInsights] = useState(null);
  const [partnerInsightsLoading, setPartnerInsightsLoading] = useState(true);
  const [partnerInsightsError, setPartnerInsightsError] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMoreFoods, setIsLoadingMoreFoods] = useState(false);
  const [isLoadingMoreRestaurants, setIsLoadingMoreRestaurants] = useState(false);
  const [foodsError, setFoodsError] = useState("");
  const [restaurantsError, setRestaurantsError] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [loadMoreError, setLoadMoreError] = useState("");
  const [detailModal, setDetailModal] = useState({ item: null, type: "food" });

  const abortControllerRef = useRef(null);
  const requestIdRef = useRef(0);
  const moreFoodsAbortRef = useRef(null);
  const moreRestAbortRef = useRef(null);
  const swiggyStatusAbortRef = useRef(null);
  const swiggyStatusReqIdRef = useRef(0);
  const swiggyAddressesAbortRef = useRef(null);
  const swiggyAddressesReqIdRef = useRef(0);
  const swiggySearchAbortRef = useRef(null);
  const swiggySearchReqIdRef = useRef(0);
  const insightsAbortRef = useRef(null);
  const insightsReqIdRef = useRef(0);
  const lastAuthTokenRef = useRef(session?.token || null);

  const cuisineOptions = useMemo(() => {
    const discovered = buildAvailableCuisines(foods, restaurants);
    return mergeDiscoveryCuisines(
      mergeDiscoveryCuisines(discovered, urlCuisineParam),
      selectedCuisine
    );
  }, [foods, restaurants, urlCuisineParam, selectedCuisine]);

  useEffect(() => {
    const urlQuery = searchParams.get("q") || "";
    const nextUrlCuisine = (searchParams.get("cuisine") || "").trim();
    setSearchQuery(urlQuery);
    setSelectedCuisine(resolveUrlCuisineSelection(nextUrlCuisine));

    const callbackFeedback = parseSwiggyOAuthCallbackParams(searchParams);
    if (callbackFeedback) {
      setSwiggyFeedback({ type: callbackFeedback.type, text: callbackFeedback.message });
      if (callbackFeedback.status === "connected") {
        setSwiggyAuthExpired(false);
      }

      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("swiggy");
      nextParams.delete("code");
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const refreshSwiggyStatus = useCallback(async () => {
    swiggyStatusAbortRef.current?.abort();
    const controller = new AbortController();
    swiggyStatusAbortRef.current = controller;
    const reqId = ++swiggyStatusReqIdRef.current;

    setSwiggyStatusLoading(true);
    try {
      const mcpRes = await checkSwiggyMcpStatus({ signal: controller.signal });
      if (reqId !== swiggyStatusReqIdRef.current) return;
      setMcpStatus({
        checked: true,
        available: mcpRes.available,
        details: mcpRes.details,
        error: mcpRes.error || ""
      });
      if (mcpRes.details?.connectedForUser || mcpRes.available) {
        setSwiggyAuthExpired(false);
      }
    } catch (error) {
      if (reqId !== swiggyStatusReqIdRef.current || error?.name === "AbortError") return;
      setMcpStatus({
        checked: true,
        available: false,
        details: null,
        error: error?.message || "Unable to check Swiggy MCP connection status."
      });
    } finally {
      if (reqId === swiggyStatusReqIdRef.current) {
        setSwiggyStatusLoading(false);
      }
    }
  }, []);

  const loadSwiggyAddresses = useCallback(async () => {
    if (!isAuthenticated) return;
    swiggyAddressesAbortRef.current?.abort();
    const controller = new AbortController();
    swiggyAddressesAbortRef.current = controller;
    const reqId = ++swiggyAddressesReqIdRef.current;

    setSwiggyAddressesLoading(true);
    setSwiggyAddressesError("");
    try {
      const data = await fetchSwiggyAddresses({ page: 1, pageSize: 10, signal: controller.signal });
      if (reqId !== swiggyAddressesReqIdRef.current) return;

      const list = Array.isArray(data?.addresses) ? data.addresses : [];
      setSwiggyAddresses(list);
      setSwiggyAuthExpired(false);

      const defaultId = resolveDefaultSwiggyAddressId(data);
      setSelectedAddressId((prev) => {
        if (prev && list.some((addr) => addr.id === prev)) return prev;
        return defaultId || list[0]?.id || "";
      });
    } catch (error) {
      if (reqId !== swiggyAddressesReqIdRef.current || error?.name === "AbortError") return;
      const classified = classifySwiggyError(error);
      if (classified.kind === "swiggy_auth_required") {
        setSwiggyAuthExpired(true);
        setSwiggyAddresses([]);
        setSelectedAddressId("");
        setSwiggyFeedback({ type: "error", text: classified.message });
      } else {
        setSwiggyAddressesError(classified.message);
      }
    } finally {
      if (reqId === swiggyAddressesReqIdRef.current) {
        setSwiggyAddressesLoading(false);
      }
    }
  }, [isAuthenticated]);

  const loadPartnerInsights = useCallback(async (campusName) => {
    insightsAbortRef.current?.abort();
    const controller = new AbortController();
    insightsAbortRef.current = controller;
    const reqId = ++insightsReqIdRef.current;

    setPartnerInsightsLoading(true);
    setPartnerInsightsError("");
    try {
      const data = await fetchSwiggyPartnerInsights({
        campus: campusName || "SR University",
        signal: controller.signal
      });
      if (reqId !== insightsReqIdRef.current) return;
      setPartnerInsights(data);
    } catch (error) {
      if (reqId !== insightsReqIdRef.current || error?.name === "AbortError") return;
      setPartnerInsightsError(error?.message || "Could not load campus partner insights.");
    } finally {
      if (reqId === insightsReqIdRef.current) {
        setPartnerInsightsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    function syncAuth() {
      const nextSession = getCurrentSession();
      const nextToken = nextSession?.token || null;
      setSession(nextSession);

      if (nextToken !== lastAuthTokenRef.current) {
        lastAuthTokenRef.current = nextToken;
        if (!nextToken) {
          swiggyAddressesAbortRef.current?.abort();
          swiggySearchAbortRef.current?.abort();
          setSwiggyAddresses([]);
          setSelectedAddressId("");
          setSwiggyAddressesError("");
          setLiveSwiggyRestaurants([]);
          setHasSearchedSwiggy(false);
          setSwiggySearchError("");
          setSwiggyAuthExpired(false);
          setSwiggyFeedback(null);
        }
        refreshSwiggyStatus();
      }
    }

    window.addEventListener("campusbite-auth-change", syncAuth);
    window.addEventListener("storage", syncAuth);
    return () => {
      window.removeEventListener("campusbite-auth-change", syncAuth);
      window.removeEventListener("storage", syncAuth);
    };
  }, [refreshSwiggyStatus]);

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
    setFoodsError("");
    setRestaurantsError("");
    setErrorMessage("");
    setLoadMoreError("");
    try {
      const catalog = await loadDiscoveryCatalog({ page: 1, signal: controller.signal });
      if (reqId !== requestIdRef.current) return;

      if (catalog.foodsRes) {
        setFoods(catalog.foodsRes.items);
        setFoodsPagination(catalog.foodsRes.pagination || INITIAL_PAGINATION);
      } else {
        setFoods([]);
        setFoodsPagination(INITIAL_PAGINATION);
      }

      if (catalog.restRes) {
        setRestaurants(catalog.restRes.items);
        setRestaurantsPagination(catalog.restRes.pagination || INITIAL_PAGINATION);
      } else {
        setRestaurants([]);
        setRestaurantsPagination(INITIAL_PAGINATION);
      }

      setFoodsError(catalog.foodsError);
      setRestaurantsError(catalog.restaurantsError);
      setErrorMessage(catalog.errorMessage);
      setDataSource(catalog.dataSource);
    } catch (error) {
      if (reqId !== requestIdRef.current || error?.name === "AbortError") return;
      setFoodsError(error.message || "Unable to load campus dishes.");
      setRestaurantsError(error.message || "Unable to load campus restaurants.");
      setErrorMessage(error.message || "Unable to load campus food discovery data.");
      setDataSource("error");
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadDiscoveryData();
    refreshSwiggyStatus();
    return () => {
      requestIdRef.current += 1;
      swiggyStatusReqIdRef.current += 1;
      swiggyAddressesReqIdRef.current += 1;
      swiggySearchReqIdRef.current += 1;
      insightsReqIdRef.current += 1;
      abortControllerRef.current?.abort();
      moreFoodsAbortRef.current?.abort();
      moreRestAbortRef.current?.abort();
      swiggyStatusAbortRef.current?.abort();
      swiggyAddressesAbortRef.current?.abort();
      swiggySearchAbortRef.current?.abort();
      insightsAbortRef.current?.abort();
    };
  }, [loadDiscoveryData, refreshSwiggyStatus]);

  useEffect(() => {
    loadPartnerInsights(session?.student?.campus || "SR University");
  }, [loadPartnerInsights, session?.student?.campus]);

  const isSwiggyConnectedForUser = Boolean(
    isAuthenticated && (mcpStatus.details?.connectedForUser || mcpStatus.available) && !swiggyAuthExpired
  );

  useEffect(() => {
    if (isSwiggyConnectedForUser) {
      loadSwiggyAddresses();
    }
  }, [isSwiggyConnectedForUser, loadSwiggyAddresses]);

  async function handleConnectSwiggy() {
    if (!isAuthenticated || isConnectingSwiggy) return;
    setIsConnectingSwiggy(true);
    setSwiggyFeedback(null);
    setSwiggySearchError("");

    try {
      const data = await beginSwiggyOAuth();
      if (!isSafeAuthorizeRedirectUrl(data?.authorizeUrl)) {
        setSwiggyFeedback({
          type: "error",
          text: "Invalid Swiggy authorization redirect URL returned by the server."
        });
        setIsConnectingSwiggy(false);
        return;
      }
      window.location.assign(data.authorizeUrl);
    } catch (error) {
      const classified = classifySwiggyError(error);
      setSwiggyFeedback({ type: "error", text: classified.message });
      setIsConnectingSwiggy(false);
    }
  }

  async function handleDisconnectSwiggy() {
    if (!isAuthenticated || isDisconnectingSwiggy) return;
    setIsDisconnectingSwiggy(true);
    setSwiggyFeedback(null);

    try {
      const result = await disconnectSwiggySession();
      swiggyAddressesAbortRef.current?.abort();
      swiggySearchAbortRef.current?.abort();
      setSwiggyAddresses([]);
      setSelectedAddressId("");
      setSwiggyAddressesError("");
      setLiveSwiggyRestaurants([]);
      setHasSearchedSwiggy(false);
      setSwiggySearchError("");
      setSwiggyAuthExpired(false);
      setMcpStatus((prev) => ({
        ...prev,
        checked: true,
        available: false,
        details: prev.details
          ? {
              ...prev.details,
              liveAvailable: false,
              connectedForUser: false,
              mode: "unavailable_using_local_fallback"
            }
          : null
      }));
      setSwiggyFeedback({
        type: "success",
        text: result?.message || "Swiggy account disconnected."
      });
    } catch (error) {
      const classified = classifySwiggyError(error);
      setSwiggyFeedback({ type: "error", text: classified.message });
    } finally {
      setIsDisconnectingSwiggy(false);
    }
  }

  async function handleSwiggySearchSubmit(event) {
    event.preventDefault();
    if (!isAuthenticated) {
      setSwiggySearchError("Please log in to CampusBite to search live Swiggy restaurants.");
      return;
    }

    const trimmedQuery = swiggyQuery.trim();
    if (!trimmedQuery) {
      setSwiggySearchError("Enter a dish, cuisine, or restaurant name to search live Swiggy listings.");
      return;
    }

    const trimmedAddressId = selectedAddressId.trim();
    const coordCheck = parseValidCoordinates(coordLat, coordLng);

    if (!trimmedAddressId) {
      if (!coordCheck.empty && !coordCheck.valid) {
        setSwiggySearchError(coordCheck.error);
        return;
      }
      if (coordCheck.empty && swiggyAddresses.length === 0 && !swiggyAddressesLoading) {
        setSwiggySearchError(
          "No saved Swiggy address is available. Enter valid latitude and longitude to search."
        );
        return;
      }
      if (coordCheck.empty && swiggyAddresses.length > 0) {
        setSwiggySearchError("Select a saved Swiggy address or enter valid latitude and longitude.");
        return;
      }
    }

    swiggySearchAbortRef.current?.abort();
    const controller = new AbortController();
    swiggySearchAbortRef.current = controller;
    const reqId = ++swiggySearchReqIdRef.current;

    setSwiggySearching(true);
    setSwiggySearchError("");
    setSwiggyFeedback(null);

    try {
      const searchRes = await searchLiveSwiggyRestaurants({
        query: trimmedQuery,
        addressId: trimmedAddressId || undefined,
        latitude: !trimmedAddressId && coordCheck.valid ? coordCheck.coordinates.latitude : undefined,
        longitude: !trimmedAddressId && coordCheck.valid ? coordCheck.coordinates.longitude : undefined,
        signal: controller.signal
      });
      if (reqId !== swiggySearchReqIdRef.current) return;

      setLiveSwiggyRestaurants(searchRes.restaurants);
      setHasSearchedSwiggy(true);
      setLastSwiggyQuery(searchRes.query || trimmedQuery);
      setSwiggyAuthExpired(false);
    } catch (error) {
      if (reqId !== swiggySearchReqIdRef.current || error?.name === "AbortError") return;
      const classified = classifySwiggyError(error);
      if (classified.kind === "swiggy_auth_required") {
        setSwiggyAuthExpired(true);
        setLiveSwiggyRestaurants([]);
        setHasSearchedSwiggy(false);
        setSwiggySearchError(classified.message);
        setSwiggyFeedback({ type: "error", text: classified.message });
      } else {
        setSwiggySearchError(classified.message);
      }
    } finally {
      if (reqId === swiggySearchReqIdRef.current) {
        setSwiggySearching(false);
      }
    }
  }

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
    return getRelatedFoodsForRestaurantModal(detailModal.item, filteredFoods);
  }, [detailModal, filteredFoods]);

  const showFoods = viewMode === "all" || viewMode === "foods";
  const showRestaurants = viewMode === "all" || viewMode === "restaurants";
  const catalogSource = CATALOG_SOURCE_META[dataSource] || null;
  const swiggyConnectionState = deriveSwiggyConnectionState({
    isAuthenticated,
    isLoadingStatus: swiggyStatusLoading,
    isConnecting: isConnectingSwiggy,
    statusError: mcpStatus.error,
    swiggyAuthExpired,
    mcpStatus
  });
  const swiggyStateBadge =
    SWIGGY_STATE_BADGES[swiggyConnectionState] || SWIGGY_STATE_BADGES.disconnected;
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
            <strong>Static Demo Preview:</strong> Could not reach the live CampusBite database
            endpoints (<code>GET /api/food</code>, <code>GET /api/restaurants</code>) or no
            backend server is responding. Showing clearly labelled static demo items.
          </div>
        )}

        {mcpStatus.checked && (
          <div className="cb-mcp-status-bar" role="status">
            <div>
              <strong>Swiggy MCP Integration:</strong>{" "}
              {mcpStatus.error
                ? `Could not verify Swiggy MCP status (${mcpStatus.error}). CampusBite catalog remains available below.`
                : isSwiggyConnectedForUser
                  ? "Connected via Swiggy Food MCP — search live Swiggy restaurants in the Live Swiggy Restaurants section below."
                  : mcpStatus.details?.mode === "unavailable_using_local_fallback"
                    ? "Swiggy account is not connected yet — CampusBite Database records remain separate below."
                    : "Live Swiggy MCP service is disconnected — CampusBite catalog is shown separately below."}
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

        {/* Invalid Budget State */}
        {!isLoading && !errorMessage && isBudgetInvalid && (
          <div className="cb-empty-state-card" role="alert">
            <h2>Invalid budget amount</h2>
            <p>
              Budget values cannot be negative. Enter ₹0 or higher, or clear the budget filter
              to view available campus dishes and restaurants.
            </p>
            <div className="cb-placeholder-actions">
              <button
                type="button"
                className="cb-btn cb-btn-primary"
                onClick={() => setMaxPrice("")}
              >
                Clear Budget Filter
              </button>
              {hasActiveFilters && (
                <button
                  type="button"
                  className="cb-btn cb-btn-secondary"
                  onClick={clearFilters}
                >
                  Clear All Filters
                </button>
              )}
            </div>
          </div>
        )}

        {/* Empty State -> CampusCravings Journey */}
        {!isLoading && !errorMessage && !isBudgetInvalid && totalVisible === 0 && (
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
        {!isLoading && !foodsError && !isBudgetInvalid && showFoods && filteredFoods.length > 0 && (
          <section className="cb-dash-block" aria-labelledby="discover-dishes-heading">
            <div className="cb-dash-head">
              <div>
                <h2 id="discover-dishes-heading">Dishes Around Campus ({filteredFoods.length})</h2>
                <p>Click View Details on any meal card for full dish info</p>
              </div>
              {catalogSource && (
                <span className={`cb-source-badge ${catalogSource.badgeClass}`}>
                  {catalogSource.label}
                </span>
              )}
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
        {!isLoading && !restaurantsError && !isBudgetInvalid && showRestaurants && filteredRestaurants.length > 0 && (
          <section className="cb-dash-block" aria-labelledby="discover-restaurants-heading">
            <div className="cb-dash-head">
              <div>
                <h2 id="discover-restaurants-heading">
                  Campus Restaurants ({filteredRestaurants.length})
                </h2>
                <p>Explore cuisines, price ranges, and menus near your campus</p>
              </div>
              {catalogSource && (
                <span className={`cb-source-badge ${catalogSource.badgeClass}`}>
                  {catalogSource.label}
                </span>
              )}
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

        {/* Separate Live Swiggy Restaurants Section (Swiggy Food MCP OAuth 2.1 + PKCE) */}
        {showRestaurants && (
          <section
            className="cb-dash-block cb-swiggy-section"
            aria-labelledby="discover-swiggy-heading"
          >
            <div className="cb-dash-head">
              <div>
                <h2 id="discover-swiggy-heading">Live Swiggy Restaurants</h2>
                <p>
                  Real-time restaurant search via Swiggy Food MCP (kept strictly separate from
                  CampusBite Database and Static Demo Preview)
                </p>
              </div>
              <div className="cb-swiggy-badges">
                <span className="cb-source-badge source-swiggy">Live Swiggy MCP</span>
                <span className={`cb-swiggy-state-pill ${swiggyStateBadge.className}`}>
                  {swiggyStateBadge.label}
                </span>
              </div>
            </div>

            {swiggyFeedback && (
              <div
                className={`cb-alert ${
                  swiggyFeedback.type === "error" ? "cb-alert-error" : "cb-alert-success"
                }`}
                role="status"
                style={{ marginBottom: "16px" }}
              >
                {swiggyFeedback.text}
              </div>
            )}

            {!isAuthenticated ? (
              <div className="cb-swiggy-unavailable-card" role="status">
                <p className="cb-swiggy-unavailable-msg">
                  Sign in to your CampusBite student account to connect Swiggy and search live
                  Swiggy restaurants near your delivery address.
                </p>
                <div className="cb-swiggy-unavailable-meta">
                  <div className="cb-placeholder-actions">
                    <Link
                      to="/login"
                      state={{ from: "/discover" }}
                      className="cb-btn cb-btn-primary cb-btn-sm"
                    >
                      Log In to Connect Swiggy
                    </Link>
                    <Link to="/signup" className="cb-btn cb-btn-secondary cb-btn-sm">
                      Join CampusBite
                    </Link>
                  </div>
                </div>
              </div>
            ) : swiggyConnectionState === "loading" ? (
              <div className="cb-loading-card">Checking Swiggy MCP connection status...</div>
            ) : !isSwiggyConnectedForUser ? (
              <div className="cb-swiggy-unavailable-card" role="status">
                <p className="cb-swiggy-unavailable-msg">
                  {swiggyAuthExpired
                    ? "Your Swiggy session has expired or was disconnected. Reconnect your Swiggy account to search live restaurants (your CampusBite login remains active)."
                    : swiggyConnectionState === "error"
                      ? `Could not verify Swiggy connection status (${mcpStatus.error}). Try retrying status check or connecting your Swiggy account.`
                      : "Your Swiggy account is not connected yet. Connect with Swiggy OAuth 2.1 to search live Swiggy restaurants."}
                </p>
                <div className="cb-swiggy-unavailable-meta">
                  <div className="cb-placeholder-actions">
                    <button
                      type="button"
                      className="cb-btn cb-btn-primary cb-btn-sm"
                      onClick={handleConnectSwiggy}
                      disabled={isConnectingSwiggy}
                    >
                      {isConnectingSwiggy
                        ? "Redirecting to Swiggy..."
                        : swiggyAuthExpired
                          ? "Reconnect Swiggy"
                          : "Connect Swiggy Account"}
                    </button>
                    {swiggyConnectionState === "error" && (
                      <button
                        type="button"
                        className="cb-btn cb-btn-secondary cb-btn-sm"
                        onClick={refreshSwiggyStatus}
                        disabled={swiggyStatusLoading}
                      >
                        Retry Status
                      </button>
                    )}
                  </div>
                  {mcpStatus.details?.mcpEndpoint && (
                    <span className="cb-swiggy-endpoint-chip">
                      Target MCP: <code>{mcpStatus.details.mcpEndpoint}</code>
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="cb-swiggy-connected-panel">
                <div className="cb-swiggy-toolbar">
                  <div className="cb-swiggy-address-block">
                    <label className="cb-label" htmlFor="swiggy-address-select">
                      Saved Swiggy Delivery Address
                    </label>
                    {swiggyAddressesLoading ? (
                      <p className="cb-field-hint">Loading saved Swiggy addresses...</p>
                    ) : swiggyAddressesError ? (
                      <div className="cb-alert cb-alert-error" role="alert">
                        <span>{swiggyAddressesError}</span>{" "}
                        <button
                          type="button"
                          className="cb-link-btn"
                          onClick={loadSwiggyAddresses}
                        >
                          Retry Addresses
                        </button>
                      </div>
                    ) : swiggyAddresses.length > 0 ? (
                      <select
                        id="swiggy-address-select"
                        className="cb-select"
                        value={selectedAddressId}
                        onChange={(event) => setSelectedAddressId(event.target.value)}
                      >
                        {swiggyAddresses.map((addr) => (
                          <option key={addr.id} value={addr.id}>
                            {formatSwiggyAddressLabel(addr)}
                          </option>
                        ))}
                        <option value="">Use custom coordinates instead</option>
                      </select>
                    ) : (
                      <p className="cb-field-hint">
                        No saved Swiggy addresses found. Enter latitude and longitude below to
                        search.
                      </p>
                    )}
                  </div>

                  <div className="cb-swiggy-toolbar-actions">
                    <button
                      type="button"
                      className="cb-btn cb-btn-secondary cb-btn-sm"
                      onClick={loadSwiggyAddresses}
                      disabled={swiggyAddressesLoading}
                    >
                      Refresh Addresses
                    </button>
                    <button
                      type="button"
                      className="cb-btn cb-btn-ghost cb-btn-sm"
                      onClick={handleDisconnectSwiggy}
                      disabled={isDisconnectingSwiggy}
                    >
                      {isDisconnectingSwiggy ? "Disconnecting..." : "Disconnect Swiggy"}
                    </button>
                  </div>
                </div>

                {!selectedAddressId && (
                  <div className="cb-swiggy-coords-row">
                    <div className="cb-filter-group">
                      <label className="cb-label" htmlFor="swiggy-coord-lat">
                        Latitude
                      </label>
                      <input
                        id="swiggy-coord-lat"
                        type="number"
                        step="any"
                        className="cb-input"
                        placeholder="e.g. 17.385"
                        value={coordLat}
                        onChange={(event) => setCoordLat(event.target.value)}
                      />
                    </div>
                    <div className="cb-filter-group">
                      <label className="cb-label" htmlFor="swiggy-coord-lng">
                        Longitude
                      </label>
                      <input
                        id="swiggy-coord-lng"
                        type="number"
                        step="any"
                        className="cb-input"
                        placeholder="e.g. 78.4867"
                        value={coordLng}
                        onChange={(event) => setCoordLng(event.target.value)}
                      />
                    </div>
                  </div>
                )}

                <form className="cb-swiggy-search-form" onSubmit={handleSwiggySearchSubmit}>
                  <input
                    type="search"
                    className="cb-input"
                    placeholder="Search live Swiggy restaurants (e.g. biryani, dosa, bowls)..."
                    value={swiggyQuery}
                    onChange={(event) => setSwiggyQuery(event.target.value)}
                    aria-label="Search live Swiggy restaurants"
                  />
                  <button
                    type="submit"
                    className="cb-btn cb-btn-primary"
                    disabled={swiggySearching}
                  >
                    {swiggySearching ? "Searching Swiggy..." : "Search Swiggy"}
                  </button>
                </form>

                {swiggySearchError && (
                  <div className="cb-alert cb-alert-error" role="alert">
                    <span>{swiggySearchError}</span>
                  </div>
                )}

                {swiggySearching && (
                  <div className="cb-loading-card">
                    Searching live Swiggy Food MCP restaurants...
                  </div>
                )}

                {!swiggySearching &&
                  !swiggySearchError &&
                  hasSearchedSwiggy &&
                  liveSwiggyRestaurants.length === 0 && (
                    <div className="cb-empty-state-card">
                      <h3>No live Swiggy restaurants found</h3>
                      <p>
                        No live Swiggy listings matched &ldquo;{lastSwiggyQuery}&rdquo; for your
                        selected location. Try another dish/cuisine or request missing campus
                        options on CampusCravings.
                      </p>
                    </div>
                  )}

                {!swiggySearching && liveSwiggyRestaurants.length > 0 && (
                  <div className="cb-cards-grid-4">
                    {liveSwiggyRestaurants.map((restaurant) => (
                      <RestaurantCard
                        key={restaurant._id || restaurant.id}
                        restaurant={restaurant}
                        onViewRestaurant={(item) => setDetailModal({ item, type: "restaurant" })}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Campus Partner Opportunity Insights (CampusBite Demand Database — separate from live Swiggy search) */}
        <section
          className="cb-dash-block cb-insights-panel"
          aria-labelledby="discover-partner-insights-heading"
        >
          <div className="cb-dash-head">
            <div>
              <h2 id="discover-partner-insights-heading">Campus Partner Insights</h2>
              <p>
                {partnerInsights?.note ||
                  "Unmet cuisine demand signals derived from CampusCravings requests and local Restaurant records (not live Swiggy feeds)"}
              </p>
            </div>
            <span className="cb-source-badge source-db">CampusBite Demand Database</span>
          </div>

          {partnerInsightsLoading ? (
            <div className="cb-loading-card">Loading campus partner insights...</div>
          ) : partnerInsightsError ? (
            <div className="cb-alert cb-alert-error" role="alert">
              <span>{partnerInsightsError}</span>{" "}
              <button
                type="button"
                className="cb-link-btn"
                onClick={() => loadPartnerInsights(session?.student?.campus || "SR University")}
              >
                Retry
              </button>
            </div>
          ) : Array.isArray(partnerInsights?.partnerOpportunities) &&
            partnerInsights.partnerOpportunities.length > 0 ? (
            <div className="cb-insights-grid">
              {partnerInsights.partnerOpportunities.slice(0, 6).map((opp) => {
                const badge = OPPORTUNITY_LABELS[opp.opportunityStatus] || {
                  label: opp.opportunityStatus || "Signal",
                  className: "opp-moderate"
                };
                return (
                  <article key={opp.cuisine} className="cb-insight-card">
                    <div className="cb-insight-top">
                      <strong>{opp.cuisine}</strong>
                      <span className={`cb-opp-pill ${badge.className}`}>{badge.label}</span>
                    </div>
                    <p className="cb-insight-stats">
                      <strong>{opp.totalVotes}</strong> votes across{" "}
                      <strong>{opp.requestCount}</strong> request
                      {opp.requestCount === 1 ? "" : "s"} · {opp.localRestaurantCount} local
                      supply match{opp.localRestaurantCount === 1 ? "" : "es"}
                    </p>
                    {opp.avgPreferredBudget > 0 && (
                      <span className="cb-field-hint">
                        Avg target budget: ₹{opp.avgPreferredBudget}
                      </span>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="cb-swiggy-unavailable-card">
              <p className="cb-swiggy-unavailable-msg">
                No CampusCravings demand signals recorded for{" "}
                {partnerInsights?.campus || session?.student?.campus || "SR University"} yet.
              </p>
            </div>
          )}
        </section>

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
