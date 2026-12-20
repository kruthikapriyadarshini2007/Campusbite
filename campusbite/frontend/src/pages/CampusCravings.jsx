import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  createCuisineRequest,
  getCuisineRequestById,
  getCuisineRequests,
  removeVoteForCuisineRequest,
  voteForCuisineRequest
} from "../services/api.js";
import { getCurrentSession } from "../services/authService.js";
import { CUISINE_OPTIONS } from "../services/profileService.js";
import {
  applyRefreshedCuisineRequest,
  applyRequestVoteCount,
  CRAVINGS_SORT_OPTIONS,
  CRAVINGS_STATUS_OPTIONS,
  extractCuisineRequestsPayload,
  mergeCampusOptions,
  mergeUniqueById,
  performCuisineCreate,
  performCuisineUnvote,
  performCuisineVote,
  readStudentVotedIds,
  resolveLoadMorePage,
  resolveStudentHasVoted,
  writeStudentVotedIds
} from "../utils/cravingsHelpers.js";

const PAGE_LIMIT = 12;

const INITIAL_PAGINATION = {
  total: 0,
  page: 1,
  limit: PAGE_LIMIT,
  totalPages: 1,
  hasMore: false
};

function createInitialForm(student) {
  return {
    campus: student?.campus || "SR University",
    cuisine: "",
    dish: "",
    preferredBudget: String(student?.usualBudget ?? 150),
    note: ""
  };
}

export default function CampusCravings() {
  const [session, setSession] = useState(() => getCurrentSession());
  const isAuthenticated = Boolean(session?.token);
  const currentStudentId = session?.student?._id || session?.student?.id || null;

  const [requests, setRequests] = useState([]);
  const [pagination, setPagination] = useState(INITIAL_PAGINATION);
  const [votedIds, setVotedIds] = useState(() => readStudentVotedIds(currentStudentId));
  const [discoveredCampuses, setDiscoveredCampuses] = useState(() =>
    mergeCampusOptions(["SR University"], [session?.student?.campus])
  );

  const [campusFilter, setCampusFilter] = useState("");
  const [cuisineFilter, setCuisineFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortBy, setSortBy] = useState("votes");

  const [form, setForm] = useState(() => createInitialForm(session?.student));
  const [formErrors, setFormErrors] = useState({});

  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingVoteIds, setPendingVoteIds] = useState(() => new Set());

  const [loadError, setLoadError] = useState("");
  const [loadMoreError, setLoadMoreError] = useState("");
  const [failedLoadMorePage, setFailedLoadMorePage] = useState(null);
  const [actionFeedback, setActionFeedback] = useState(null);

  const abortControllerRef = useRef(null);
  const requestIdRef = useRef(0);
  const lastStudentIdRef = useRef(currentStudentId);

  useEffect(() => {
    function syncAuth() {
      const nextSession = getCurrentSession();
      const nextStudentId = nextSession?.student?._id || nextSession?.student?.id || null;
      setSession(nextSession);
      setVotedIds(readStudentVotedIds(nextStudentId));
      setDiscoveredCampuses((prev) =>
        mergeCampusOptions(prev, [nextSession?.student?.campus])
      );

      if (nextSession?.student && nextStudentId !== lastStudentIdRef.current) {
        setForm((prev) => ({
          ...prev,
          campus: nextSession.student.campus || prev.campus || "SR University",
          preferredBudget: String(nextSession.student.usualBudget ?? 150)
        }));
      }

      lastStudentIdRef.current = nextStudentId;
    }

    window.addEventListener("campusbite-auth-change", syncAuth);
    window.addEventListener("storage", syncAuth);
    return () => {
      window.removeEventListener("campusbite-auth-change", syncAuth);
      window.removeEventListener("storage", syncAuth);
    };
  }, []);

  const loadRequests = useCallback(
    async ({ page = 1, append = false } = {}) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const reqSeq = ++requestIdRef.current;

      if (append) {
        setIsLoadingMore(true);
        setLoadMoreError("");
        setFailedLoadMorePage(null);
      } else {
        setIsLoading(true);
        setLoadError("");
        setLoadMoreError("");
        setFailedLoadMorePage(null);
      }

      try {
        const response = await getCuisineRequests(campusFilter, {
          cuisine: cuisineFilter !== "All" ? cuisineFilter : undefined,
          status: statusFilter || undefined,
          sort: sortBy,
          page,
          limit: PAGE_LIMIT,
          signal: controller.signal
        });

        if (reqSeq !== requestIdRef.current) return;

        const parsed = extractCuisineRequestsPayload(response, page, PAGE_LIMIT);
        setRequests((prev) =>
          append ? mergeUniqueById(prev, parsed.requests) : parsed.requests
        );
        setPagination(parsed.pagination);
        setDiscoveredCampuses((prev) =>
          mergeCampusOptions(
            prev,
            parsed.requests.map((item) => item?.campus)
          )
        );
      } catch (error) {
        if (reqSeq !== requestIdRef.current || error?.name === "AbortError") {
          return;
        }
        if (append) {
          setLoadMoreError(
            error.message || "Could not load more CampusCravings requests. Please try again."
          );
          setFailedLoadMorePage(page);
        } else {
          setLoadError(
            error.message || "Could not load CampusCravings requests from the backend."
          );
        }
      } finally {
        if (reqSeq === requestIdRef.current) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [campusFilter, cuisineFilter, statusFilter, sortBy]
  );

  useEffect(() => {
    loadRequests({ page: 1, append: false });
    return () => {
      requestIdRef.current += 1;
      abortControllerRef.current?.abort();
    };
  }, [loadRequests]);

  const campusOptions = useMemo(
    () => mergeCampusOptions(discoveredCampuses, [campusFilter]),
    [discoveredCampuses, campusFilter]
  );

  const cuisineFilterOptions = useMemo(() => {
    const names = new Set(CUISINE_OPTIONS);
    requests.forEach((item) => {
      if (item?.cuisine?.trim()) {
        names.add(item.cuisine.trim());
      }
    });
    return ["All", ...Array.from(names)];
  }, [requests]);

  function updateFormField(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
    setFormErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
    if (actionFeedback) setActionFeedback(null);
  }

  function handleFormChange(event) {
    const { name, value } = event.target;
    updateFormField(name, value);
  }

  async function handleCreateSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;

    setActionFeedback(null);
    setIsSubmitting(true);
    try {
      const outcome = await performCuisineCreate({
        form,
        isAuthenticated,
        createFn: createCuisineRequest
      });

      if (outcome.validationErrors) {
        setFormErrors(outcome.validationErrors);
        return;
      }

      if (outcome.feedback) {
        setActionFeedback(outcome.feedback);
      }

      if (outcome.ok) {
        setDiscoveredCampuses((prev) =>
          mergeCampusOptions(prev, [outcome.payload?.campus])
        );
        setForm((prev) => ({
          ...createInitialForm(session?.student),
          campus: prev.campus || session?.student?.campus || "SR University",
          preferredBudget: prev.preferredBudget || String(session?.student?.usualBudget ?? 150)
        }));
        setFormErrors({});
        await loadRequests({ page: 1, append: false });
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function updateLocalVoteSet(targetId, hasVoted) {
    setVotedIds((prev) => {
      const next = new Set(prev);
      if (hasVoted) {
        next.add(String(targetId));
      } else {
        next.delete(String(targetId));
      }
      writeStudentVotedIds(currentStudentId, next);
      return next;
    });
  }

  function applyVoteOutcome(targetId, outcome) {
    if (outcome.ok) {
      setRequests((prev) => applyRequestVoteCount(prev, targetId, outcome.voteCount));
    } else if (outcome.removeIfMissing) {
      setRequests((prev) =>
        applyRefreshedCuisineRequest(prev, targetId, null, { removeIfMissing: true })
      );
      setPagination((prev) => ({
        ...prev,
        total: Math.max(0, prev.total - 1)
      }));
    } else if (outcome.refreshedRequest) {
      setRequests((prev) =>
        applyRefreshedCuisineRequest(prev, targetId, outcome.refreshedRequest)
      );
    }

    if (typeof outcome.syncHasVoted === "boolean") {
      updateLocalVoteSet(targetId, outcome.syncHasVoted);
    }
    if (outcome.feedback) {
      setActionFeedback(outcome.feedback);
    }
  }

  async function runVoteAction(requestItem, actionFn) {
    const id = String(requestItem?._id ?? "");
    if (!id || pendingVoteIds.has(id)) return;

    setActionFeedback(null);
    setPendingVoteIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });

    try {
      const outcome = await actionFn();
      applyVoteOutcome(id, outcome);
    } finally {
      setPendingVoteIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  function handleVote(requestItem) {
    if (requestItem?.status === "closed") return;
    return runVoteAction(requestItem, () =>
      performCuisineVote({
        requestItem,
        isAuthenticated,
        voteFn: voteForCuisineRequest,
        fetchRequestByIdFn: getCuisineRequestById
      })
    );
  }

  function handleUnvote(requestItem) {
    return runVoteAction(requestItem, () =>
      performCuisineUnvote({
        requestItem,
        isAuthenticated,
        unvoteFn: removeVoteForCuisineRequest,
        fetchRequestByIdFn: getCuisineRequestById
      })
    );
  }

  function clearFilters() {
    setCampusFilter("");
    setCuisineFilter("All");
    setStatusFilter("");
    setSortBy("votes");
  }

  const hasActiveFilters =
    Boolean(campusFilter) || cuisineFilter !== "All" || Boolean(statusFilter) || sortBy !== "votes";

  return (
    <section className="cb-page-section">
      <div className="cb-container">
        <div className="cb-page-header">
          <div>
            <span className="cb-section-label">CampusCravings Community</span>
            <h1>Request missing food &amp; vote for what your campus wants</h1>
            <p>
              Can&apos;t find the cuisine or dish you crave near campus? Submit a request or
              upvote existing campus cravings so Swiggy and partners know what students want.
            </p>
          </div>
          <div className="cb-cravings-header-actions">
            <Link to="/discover" className="cb-btn cb-btn-secondary cb-btn-sm">
              ← Food Discovery
            </Link>
            <Link to="/demand-insights" className="cb-btn cb-btn-navy cb-btn-sm">
              View Demand Insights
            </Link>
          </div>
        </div>

        {actionFeedback && (
          <div
            className={`cb-alert ${
              actionFeedback.type === "error" ? "cb-alert-error" : "cb-alert-success"
            }`}
            role="status"
          >
            {actionFeedback.text}
          </div>
        )}

        <div className="cb-cravings-layout">
          {/* Request Submission Form */}
          <aside className="cb-cravings-form-card" aria-labelledby="cravings-form-heading">
            <h2 id="cravings-form-heading">Request a Missing Cuisine or Dish</h2>
            <p className="cb-cravings-sub">
              Tell us what is missing around your campus and what budget works for you.
            </p>

            {!isAuthenticated ? (
              <div className="cb-cravings-auth-box">
                <p>
                  Browsing requests is open to everyone. Sign in with your student account to
                  submit a new craving or vote on requests.
                </p>
                <div className="cb-placeholder-actions">
                  <Link
                    to="/login"
                    state={{ from: "/campus-cravings" }}
                    className="cb-btn cb-btn-primary cb-btn-sm"
                  >
                    Log In to Participate
                  </Link>
                  <Link to="/signup" className="cb-btn cb-btn-secondary cb-btn-sm">
                    Join CampusBite
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateSubmit} noValidate>
                <div className="cb-form-group">
                  <label className="cb-label" htmlFor="craving-campus">
                    Campus Location *
                  </label>
                  <input
                    id="craving-campus"
                    name="campus"
                    type="text"
                    className={`cb-input${formErrors.campus ? " is-invalid" : ""}`}
                    placeholder="e.g. SR University"
                    value={form.campus}
                    onChange={handleFormChange}
                    maxLength={100}
                    required
                  />
                  {formErrors.campus && (
                    <span className="cb-field-error">{formErrors.campus}</span>
                  )}
                </div>

                <div className="cb-form-group">
                  <label className="cb-label" htmlFor="craving-cuisine">
                    Cuisine *
                  </label>
                  <input
                    id="craving-cuisine"
                    name="cuisine"
                    type="text"
                    list="cb-craving-cuisine-suggestions"
                    className={`cb-input${formErrors.cuisine ? " is-invalid" : ""}`}
                    placeholder="e.g. Korean, South Indian, Mexican"
                    value={form.cuisine}
                    onChange={handleFormChange}
                    maxLength={60}
                    required
                  />
                  <datalist id="cb-craving-cuisine-suggestions">
                    {CUISINE_OPTIONS.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                  <div className="cb-quick-chip-row" aria-label="Popular cuisine shortcuts">
                    {CUISINE_OPTIONS.slice(0, 5).map((cuisine) => (
                      <button
                        key={cuisine}
                        type="button"
                        className={`cb-choice-pill cb-pill-compact${
                          form.cuisine === cuisine ? " selected" : ""
                        }`}
                        onClick={() => updateFormField("cuisine", cuisine)}
                      >
                        {cuisine}
                      </button>
                    ))}
                  </div>
                  {formErrors.cuisine && (
                    <span className="cb-field-error">{formErrors.cuisine}</span>
                  )}
                </div>

                <div className="cb-form-group">
                  <label className="cb-label" htmlFor="craving-dish">
                    Specific Dish (optional)
                  </label>
                  <input
                    id="craving-dish"
                    name="dish"
                    type="text"
                    className={`cb-input${formErrors.dish ? " is-invalid" : ""}`}
                    placeholder="e.g. Ramen Bowl, Masala Dosa, Burrito"
                    value={form.dish}
                    onChange={handleFormChange}
                    maxLength={80}
                  />
                  {formErrors.dish && <span className="cb-field-error">{formErrors.dish}</span>}
                </div>

                <div className="cb-form-group">
                  <label className="cb-label" htmlFor="craving-budget">
                    Preferred Budget (₹) *
                  </label>
                  <input
                    id="craving-budget"
                    name="preferredBudget"
                    type="number"
                    min="1"
                    step="5"
                    className={`cb-input${formErrors.preferredBudget ? " is-invalid" : ""}`}
                    placeholder="e.g. 150"
                    value={form.preferredBudget}
                    onChange={handleFormChange}
                    required
                  />
                  {formErrors.preferredBudget && (
                    <span className="cb-field-error">{formErrors.preferredBudget}</span>
                  )}
                </div>

                <div className="cb-form-group">
                  <label className="cb-label" htmlFor="craving-note">
                    Why do students want this? (optional)
                  </label>
                  <textarea
                    id="craving-note"
                    name="note"
                    rows={3}
                    className={`cb-input cb-textarea${formErrors.note ? " is-invalid" : ""}`}
                    placeholder="e.g. No late-evening options near hostel block under ₹150."
                    value={form.note}
                    onChange={handleFormChange}
                    maxLength={300}
                  />
                  {formErrors.note && <span className="cb-field-error">{formErrors.note}</span>}
                </div>

                <button
                  type="submit"
                  className="cb-btn cb-btn-primary cb-btn-block"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? "Submitting Request..." : "Submit Cuisine Request"}
                </button>
              </form>
            )}
          </aside>

          {/* Existing Requests & Voting Feed */}
          <div className="cb-cravings-feed">
            <div className="cb-filter-panel">
              <div className="cb-cravings-filter-grid">
                <div className="cb-filter-group">
                  <label className="cb-label" htmlFor="cravings-campus-filter">
                    Campus
                  </label>
                  <select
                    id="cravings-campus-filter"
                    className="cb-select"
                    value={campusFilter}
                    onChange={(event) => setCampusFilter(event.target.value)}
                  >
                    <option value="">All Campuses</option>
                    {campusOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="cb-filter-group">
                  <label className="cb-label" htmlFor="cravings-cuisine-filter">
                    Cuisine
                  </label>
                  <select
                    id="cravings-cuisine-filter"
                    className="cb-select"
                    value={cuisineFilter}
                    onChange={(event) => setCuisineFilter(event.target.value)}
                  >
                    {cuisineFilterOptions.map((c) => (
                      <option key={c} value={c}>
                        {c === "All" ? "All Cuisines" : c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="cb-filter-group">
                  <label className="cb-label" htmlFor="cravings-status-filter">
                    Status
                  </label>
                  <select
                    id="cravings-status-filter"
                    className="cb-select"
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                  >
                    {CRAVINGS_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value || "all"} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="cb-filter-group">
                  <label className="cb-label" htmlFor="cravings-sort-select">
                    Sort By
                  </label>
                  <select
                    id="cravings-sort-select"
                    className="cb-select"
                    value={sortBy}
                    onChange={(event) => setSortBy(event.target.value)}
                  >
                    {CRAVINGS_SORT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="cb-filter-footer">
                <span className="cb-results-count">
                  Showing <strong>{requests.length}</strong> of{" "}
                  <strong>{pagination.total}</strong> campus requests
                  {pagination.totalPages > 1 &&
                    ` (page ${pagination.page} of ${pagination.totalPages})`}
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

            {isLoading && (
              <div className="cb-loading-card">Loading campus cuisine requests...</div>
            )}

            {!isLoading && loadError && (
              <div className="cb-alert cb-alert-error" role="alert">
                <span>{loadError}</span>{" "}
                <button
                  type="button"
                  className="cb-link-btn"
                  onClick={() => loadRequests({ page: 1, append: false })}
                >
                  Retry
                </button>
              </div>
            )}

            {!isLoading && !loadError && requests.length === 0 && (
              <div className="cb-empty-state-card">
                <h2>No cuisine requests found</h2>
                <p>
                  {hasActiveFilters
                    ? "No CampusCravings requests match your selected filters."
                    : "Be the first student to request a missing cuisine or dish around your campus!"}
                </p>
                {hasActiveFilters && (
                  <div className="cb-placeholder-actions">
                    <button
                      type="button"
                      className="cb-btn cb-btn-secondary"
                      onClick={clearFilters}
                    >
                      Clear Filters
                    </button>
                  </div>
                )}
              </div>
            )}

            {!isLoading && !loadError && requests.length > 0 && (
              <>
                <div className="cb-cravings-list">
                  {requests.map((reqItem) => {
                    const itemId = String(reqItem._id);
                    const hasVoted = isAuthenticated && resolveStudentHasVoted(reqItem, votedIds);
                    const isVotePending = pendingVoteIds.has(itemId);
                    const isClosed = reqItem.status === "closed";

                    return (
                      <article key={itemId} className="cb-craving-card">
                        <div className="cb-craving-card-main">
                          <div className="cb-craving-card-top">
                            <div className="cb-craving-badges">
                              <span className="cb-cuisine-chip">{reqItem.cuisine}</span>
                              {reqItem.status && (
                                <span className={`cb-craving-status status-${reqItem.status}`}>
                                  {reqItem.status}
                                </span>
                              )}
                              {hasVoted && (
                                <span className="cb-badge-success">Your Vote Recorded</span>
                              )}
                            </div>
                            <span className="cb-craving-budget">
                              Target ₹{reqItem.preferredBudget}
                            </span>
                          </div>

                          <h3 className="cb-craving-title">
                            {reqItem.dish || `${reqItem.cuisine} options`}
                          </h3>

                          {reqItem.note && <p className="cb-craving-note">{reqItem.note}</p>}

                          <div className="cb-craving-meta">
                            <span>{reqItem.campus}</span>
                            {reqItem.student?.name && (
                              <span>Requested by {reqItem.student.name}</span>
                            )}
                          </div>
                        </div>

                        <div className="cb-craving-vote-col">
                          <div className="cb-vote-counter">
                            <strong>{reqItem.voteCount ?? 0}</strong>
                            <span>{(reqItem.voteCount ?? 0) === 1 ? "vote" : "votes"}</span>
                          </div>

                          {!isAuthenticated ? (
                            <Link
                              to="/login"
                              state={{ from: "/campus-cravings" }}
                              className="cb-btn cb-btn-secondary cb-btn-sm"
                            >
                              Sign in to Vote
                            </Link>
                          ) : isClosed ? (
                            <button
                              type="button"
                              className="cb-btn cb-btn-secondary cb-btn-sm"
                              disabled
                            >
                              Voting Closed
                            </button>
                          ) : hasVoted ? (
                            <button
                              type="button"
                              className="cb-btn cb-btn-secondary cb-btn-sm"
                              onClick={() => handleUnvote(reqItem)}
                              disabled={isVotePending}
                            >
                              {isVotePending ? "Removing..." : "Unvote"}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="cb-btn cb-btn-primary cb-btn-sm"
                              onClick={() => handleVote(reqItem)}
                              disabled={isVotePending}
                            >
                              {isVotePending ? "Voting..." : "Vote (+1)"}
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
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
                        loadRequests({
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

                {pagination.hasMore && (
                  <div className="cb-placeholder-actions" style={{ marginTop: "20px" }}>
                    <button
                      type="button"
                      className="cb-btn cb-btn-secondary"
                      disabled={isLoadingMore}
                      onClick={() =>
                        loadRequests({
                          page: resolveLoadMorePage(pagination, failedLoadMorePage),
                          append: true
                        })
                      }
                    >
                      {isLoadingMore
                        ? "Loading more requests..."
                        : `Load More Requests (${requests.length} of ${pagination.total})`}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
