import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  createCuisineRequest,
  getCuisineRequests,
  removeVoteForCuisineRequest,
  voteForCuisineRequest
} from "../services/api.js";
import { getCurrentSession } from "../services/authService.js";
import { CUISINE_OPTIONS } from "../services/profileService.js";
import {
  applyRequestVoteCount,
  buildCuisineRequestPayload,
  CRAVINGS_SORT_OPTIONS,
  CRAVINGS_STATUS_OPTIONS,
  extractCuisineRequestsPayload,
  mergeUniqueById,
  readStudentVotedIds,
  resolveStudentHasVoted,
  validateCuisineRequestForm,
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
      } else {
        setIsLoading(true);
      }
      setLoadError("");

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
      } catch (error) {
        if (reqSeq !== requestIdRef.current || error?.name === "AbortError") {
          return;
        }
        setLoadError(
          error.message || "Could not load CampusCravings requests from the backend."
        );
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

  const campusOptions = useMemo(() => {
    const names = new Set(["SR University"]);
    if (session?.student?.campus?.trim()) {
      names.add(session.student.campus.trim());
    }
    requests.forEach((item) => {
      if (item?.campus?.trim()) {
        names.add(item.campus.trim());
      }
    });
    return Array.from(names);
  }, [requests, session?.student?.campus]);

  const cuisineFilterOptions = useMemo(() => {
    const names = new Set(CUISINE_OPTIONS);
    requests.forEach((item) => {
      if (item?.cuisine?.trim()) {
        names.add(item.cuisine.trim());
      }
    });
    return ["All", ...Array.from(names)];
  }, [requests]);

  function handleFormChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setFormErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
    if (actionFeedback) setActionFeedback(null);
  }

  async function handleCreateSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;

    setActionFeedback(null);
    if (!isAuthenticated) {
      setActionFeedback({
        type: "error",
        text: "Please log in to submit a CampusCravings request."
      });
      return;
    }

    const validationErrors = validateCuisineRequestForm(form);
    if (Object.keys(validationErrors).length > 0) {
      setFormErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = buildCuisineRequestPayload(form);
      const result = await createCuisineRequest(payload);
      setActionFeedback({
        type: "success",
        text:
          result?.message ||
          `Submitted your ${payload.dish || payload.cuisine} craving to CampusCravings!`
      });
      setForm((prev) => ({
        ...createInitialForm(session?.student),
        campus: prev.campus || session?.student?.campus || "SR University",
        preferredBudget: prev.preferredBudget || String(session?.student?.usualBudget ?? 150)
      }));
      setFormErrors({});
      await loadRequests({ page: 1, append: false });
    } catch (error) {
      setActionFeedback({
        type: "error",
        text: error.message || "Could not submit your cuisine request. Please try again."
      });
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

  async function handleVote(requestItem) {
    const id = String(requestItem._id);
    if (pendingVoteIds.has(id) || requestItem.status === "closed") return;

    setActionFeedback(null);
    if (!isAuthenticated) {
      setActionFeedback({
        type: "error",
        text: "Please log in to vote on CampusCravings requests."
      });
      return;
    }

    setPendingVoteIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });

    try {
      const data = await voteForCuisineRequest(id);
      setRequests((prev) => applyRequestVoteCount(prev, id, data?.voteCount));
      updateLocalVoteSet(id, true);
      setActionFeedback({
        type: "success",
        text: data?.message || `Upvoted ${requestItem.dish || requestItem.cuisine}.`
      });
    } catch (error) {
      if (error?.status === 409) {
        updateLocalVoteSet(id, true);
      }
      setActionFeedback({
        type: "error",
        text: error.message || "Could not record your vote. Please try again."
      });
    } finally {
      setPendingVoteIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  async function handleUnvote(requestItem) {
    const id = String(requestItem._id);
    if (pendingVoteIds.has(id)) return;

    setActionFeedback(null);
    if (!isAuthenticated) {
      setActionFeedback({
        type: "error",
        text: "Please log in to manage your CampusCravings votes."
      });
      return;
    }

    setPendingVoteIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });

    try {
      const data = await removeVoteForCuisineRequest(id);
      setRequests((prev) => applyRequestVoteCount(prev, id, data?.voteCount));
      updateLocalVoteSet(id, false);
      setActionFeedback({
        type: "success",
        text: data?.message || `Removed your vote from ${requestItem.dish || requestItem.cuisine}.`
      });
    } catch (error) {
      if (error?.status === 404) {
        updateLocalVoteSet(id, false);
      }
      setActionFeedback({
        type: "error",
        text: error.message || "Could not remove your vote. Please try again."
      });
    } finally {
      setPendingVoteIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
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
                        onClick={() => {
                          setForm((prev) => ({ ...prev, cuisine }));
                          setFormErrors((prev) => {
                            if (!prev.cuisine) return prev;
                            const next = { ...prev };
                            delete next.cuisine;
                            return next;
                          });
                        }}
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

                {pagination.hasMore && (
                  <div className="cb-placeholder-actions" style={{ marginTop: "20px" }}>
                    <button
                      type="button"
                      className="cb-btn cb-btn-secondary"
                      disabled={isLoadingMore}
                      onClick={() =>
                        loadRequests({ page: pagination.page + 1, append: true })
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
