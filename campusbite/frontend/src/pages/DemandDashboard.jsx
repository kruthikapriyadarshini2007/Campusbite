
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import CuisineChart from "../components/CuisineChart.jsx";
import DemandCard from "../components/DemandCard.jsx";
import {
  getAllCuisineRequests,
  getDemandAnalytics
} from "../services/api.js";
import "../styles/demand.css";

const ANALYTICS_MAX_LIMIT = 50;
const REQUESTS_PAGE_LIMIT = 100;
const BUDGET_BUCKET_ORDER = ["0", "100", "150", "200", "300+"];

function formatBudgetBucketLabel(bucketId) {
  if (bucketId === "300+" || Number(bucketId) >= 300) return "₹300+";
  const num = Number(bucketId);
  if (num === 0) return "Under ₹100";
  if (num === 100) return "₹100 – ₹149";
  if (num === 150) return "₹150 – ₹199";
  if (num === 200) return "₹200 – ₹299";
  return `₹${bucketId}`;
}

function inferFoodCategory(req) {
  if (req?.mealType) return req.mealType;
  if (req?.category) return req.category;

  const text = `${req?.cuisine || ""} ${req?.dish || ""}`.toLowerCase();

  if (
    text.includes("breakfast") ||
    text.includes("idli") ||
    text.includes("dosa") ||
    text.includes("poha") ||
    text.includes("upma")
  ) {
    return "Breakfast & Tiffin";
  }

  if (
    text.includes("snack") ||
    text.includes("momo") ||
    text.includes("chai") ||
    text.includes("coffee") ||
    text.includes("roll") ||
    text.includes("samosa") ||
    text.includes("punugulu") ||
    text.includes("sandwich") ||
    text.includes("burger") ||
    text.includes("fries")
  ) {
    return "Quick Snacks";
  }

  if (
    text.includes("salad") ||
    text.includes("healthy") ||
    text.includes("millet") ||
    text.includes("protein") ||
    text.includes("quinoa")
  ) {
    return "Healthy & Bowls";
  }

  return "Full Meals & Bowls";
}

function getTimestamp(value) {
  if (!value) return null;

  const timestamp = new Date(value).getTime();

  return Number.isFinite(timestamp) ? timestamp : null;
}

/**
 * Group all requests by UTC calendar day (createdAt), count daily requests,
 * sum voteCount per day, and sort chronologically in ascending order.
 */
export function aggregateRequestTrends(requests = []) {
  const byDate = new Map();

  requests.forEach((req) => {
    const timestamp = getTimestamp(req?.createdAt);
    if (timestamp === null) return;

    const date = new Date(timestamp);
    const dateKey = date.toISOString().slice(0, 10);
    const dayTimestamp = Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate()
    );

    const label = date.toLocaleDateString("en-IN", {
      month: "short",
      day: "numeric",
      timeZone: "UTC"
    });

    const curr = byDate.get(dateKey) || {
      dateKey,
      label,
      primaryValue: 0,
      secondaryValue: 0,
      timestamp: dayTimestamp
    };

    curr.primaryValue += Number(req.voteCount || 0);
    curr.secondaryValue += 1;

    byDate.set(dateKey, curr);
  });

  return Array.from(byDate.values())
    .sort((a, b) => a.timestamp - b.timestamp)
    .map(({ label, primaryValue, secondaryValue }) => ({
      label,
      primaryValue,
      secondaryValue
    }));
}

function getBudgetBucket(budget) {
  if (budget < 100) return "0";
  if (budget < 150) return "100";
  if (budget < 200) return "150";
  if (budget < 300) return "200";
  return "300+";
}

export function buildBudgetChartItems(summaryData, requests = []) {
  const apiBuckets =
    summaryData?.budgetDistribution || summaryData?.budgetRanges;

  if (Array.isArray(apiBuckets) && apiBuckets.length > 0) {
    const hasBudgetActivity = apiBuckets.some(
      (bucket) =>
        Number(bucket.requests ?? bucket.count ?? 0) > 0 ||
        Number(bucket.votes ?? 0) > 0
    );

    if (!hasBudgetActivity) {
      return [];
    }

    return apiBuckets.map((bucket) => {
      const count = Number(bucket.requests ?? bucket.count ?? 0);
      const votes = Number(bucket.votes ?? 0);

      return {
        label:
          bucket.range ||
          bucket.label ||
          formatBudgetBucketLabel(bucket._id),
        primaryValue: count,
        metricText: `${count} request${count === 1 ? "" : "s"} · ${votes} vote${votes === 1 ? "" : "s"}`
      };
    });
  }

  // Fallback: calculate budget distribution from fetched requests.
  const grouped = new Map();

  requests.forEach((req) => {
    const budget = Number(req.preferredBudget);

    if (!Number.isFinite(budget) || budget <= 0) return;

    const bucketId = getBudgetBucket(budget);
    grouped.set(bucketId, (grouped.get(bucketId) || 0) + 1);
  });

  return Array.from(grouped.entries())
    .sort((a, b) => {
      const idxA = BUDGET_BUCKET_ORDER.indexOf(a[0]);
      const idxB = BUDGET_BUCKET_ORDER.indexOf(b[0]);
      return (
        (idxA === -1 ? BUDGET_BUCKET_ORDER.length : idxA) -
        (idxB === -1 ? BUDGET_BUCKET_ORDER.length : idxB)
      );
    })
    .map(([bucketId, count]) => ({
      label: formatBudgetBucketLabel(bucketId),
      primaryValue: count,
      metricText: `${count} request${count === 1 ? "" : "s"}`
    }));
}

export default function DemandDashboard() {
  const [campusFilter, setCampusFilter] = useState("");
  const [knownCampuses, setKnownCampuses] = useState(["SR University"]);
  const [summaryData, setSummaryData] = useState(null);
  const [requests, setRequests] = useState([]);
  const [totalMatchingRequests, setTotalMatchingRequests] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const requestIdRef = useRef(0);
  const abortControllerRef = useRef(null);

  const loadAnalytics = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const requestId = ++requestIdRef.current;
    const activeCampus = campusFilter.trim();

    setIsLoading(true);
    setErrorMessage("");

    try {
      const [summaryRes, requestsRes] = await Promise.all([
        getDemandAnalytics(activeCampus, {
          limit: ANALYTICS_MAX_LIMIT,
          signal: controller.signal
        }),
        getAllCuisineRequests(activeCampus, {
          limit: REQUESTS_PAGE_LIMIT,
          signal: controller.signal
        })
      ]);

      // Ignore results belonging to an older request.
      if (requestId !== requestIdRef.current) return;

      const reqList = Array.isArray(requestsRes)
        ? requestsRes
        : requestsRes?.requests || requestsRes?.cuisines || [];

      const totalCount =
        requestsRes?.pagination?.total ??
        summaryRes?.totalRequests ??
        reqList.length;

      setSummaryData(summaryRes);
      setRequests(reqList);
      setTotalMatchingRequests(totalCount);

      const discoveredCampuses = (summaryRes?.campusBreakdown || [])
        .map((entry) => entry.campus?.trim())
        .filter(Boolean);

      if (discoveredCampuses.length > 0) {
        setKnownCampuses((prev) =>
          Array.from(new Set([...prev, ...discoveredCampuses]))
        );
      }
    } catch (error) {
      if (requestId !== requestIdRef.current || error?.name === "AbortError") {
        return;
      }

      setSummaryData(null);
      setRequests([]);
      setTotalMatchingRequests(0);

      setErrorMessage(
        error.message ||
        "Could not load campus demand analytics from the backend."
      );
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [campusFilter]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  // Invalidate and abort pending requests when this page unmounts.
  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      abortControllerRef.current?.abort();
    };
  }, []);

  const topCuisineChartItems = useMemo(() => {
    const apiTop = summaryData?.topCuisines || summaryData?.cuisines;

    if (Array.isArray(apiTop) && apiTop.length > 0) {
      return apiTop.map((item) => ({
        label: item._id || item.cuisine || "Unknown",
        primaryValue: Number(item.votes ?? item.totalVotes ?? 0),
        secondaryValue: Number(
          item.requests ?? item.totalRequests ?? 0
        )
      }));
    }

    const grouped = new Map();

    requests.forEach((req) => {
      const key = req.cuisine || "Other";
      const existing = grouped.get(key) || {
        label: key,
        primaryValue: 0,
        secondaryValue: 0
      };

      existing.primaryValue += Number(req.voteCount || 0);
      existing.secondaryValue += 1;
      grouped.set(key, existing);
    });

    return Array.from(grouped.values()).sort(
      (a, b) =>
        b.primaryValue - a.primaryValue ||
        b.secondaryValue - a.secondaryValue
    );
  }, [summaryData, requests]);

  const budgetChartItems = useMemo(
    () => buildBudgetChartItems(summaryData, requests),
    [summaryData, requests]
  );

  const topDishChartItems = useMemo(() => {
    const apiDishes = Array.isArray(summaryData?.topDishes)
      ? summaryData.topDishes
      : [];

    return apiDishes.map((item) => ({
      label: item.cuisine
        ? `${item.dish} (${item.cuisine})`
        : item.dish,
      primaryValue: Number(item.votes ?? 0),
      secondaryValue: Number(item.requests ?? 0)
    }));
  }, [summaryData]);

  const campusBreakdownItems = useMemo(() => {
    const apiCampuses = Array.isArray(summaryData?.campusBreakdown)
      ? summaryData.campusBreakdown
      : [];

    return apiCampuses.map((item) => ({
      label: item.campus || "Unknown",
      primaryValue: Number(item.votes ?? 0),
      secondaryValue: Number(item.requests ?? 0)
    }));
  }, [summaryData]);

  const categoryChartItems = useMemo(() => {
    const apiCategories =
      summaryData?.byMealType || summaryData?.categories;

    if (Array.isArray(apiCategories) && apiCategories.length > 0) {
      return apiCategories.map((cat) => {
        const count = Number(cat.requests ?? cat.count ?? 0);
        const votes = Number(cat.votes ?? 0);

        return {
          label:
            cat._id || cat.mealType || cat.category || "General",
          primaryValue: count,
          metricText: `${count} requests · ${votes} votes`
        };
      });
    }

    const grouped = new Map();

    requests.forEach((req) => {
      const label = inferFoodCategory(req);
      const curr = grouped.get(label) || {
        label,
        count: 0,
        votes: 0
      };

      curr.count += 1;
      curr.votes += Number(req.voteCount || 0);
      grouped.set(label, curr);
    });

    return Array.from(grouped.values())
      .sort((a, b) => b.count - a.count)
      .map((item) => ({
        label: item.label,
        primaryValue: item.count,
        metricText: `${item.count} requests · ${item.votes} votes`
      }));
  }, [summaryData, requests]);

  const trendChartItems = useMemo(() => {
    const apiTrends =
      summaryData?.trends || summaryData?.votingTrends;

    if (Array.isArray(apiTrends) && apiTrends.length > 0) {
      return apiTrends
        .map((t, index) => {
          const dateValue = t.date || t._id || t.label;

          return {
            label: t.label || t._id || t.date || "Unknown",
            primaryValue: Number(t.votes ?? 0),
            secondaryValue: Number(t.requests ?? 0),
            timestamp: getTimestamp(dateValue),
            originalIndex: index
          };
        })
        .sort((a, b) => {
          if (a.timestamp === null && b.timestamp === null) {
            return a.originalIndex - b.originalIndex;
          }

          if (a.timestamp === null) return 1;
          if (b.timestamp === null) return -1;

          return a.timestamp - b.timestamp;
        })
        .slice(-7)
        .map(({ label, primaryValue, secondaryValue }) => ({
          label,
          primaryValue,
          secondaryValue
        }));
    }

    return aggregateRequestTrends(requests).slice(-7);
  }, [summaryData, requests]);

  const kpis = useMemo(() => {
    if (isLoading) {
      return {
        totalRequests: "—",
        totalRequestsSubtitle: "Loading requests...",
        totalVotes: "—",
        totalVotesSubtitle: "Loading votes...",
        avgBudgetDisplay: "—",
        avgBudgetSubtitle: "Loading budget...",
        avgBudgetNumeric: null,
        topCuisine: "—",
        topCuisineSubtitle: "Loading demand...",
        topCuisineBadge: undefined
      };
    }

    if (errorMessage) {
      return {
        totalRequests: "—",
        totalRequestsSubtitle: "Unavailable due to API error",
        totalVotes: "—",
        totalVotesSubtitle: "Unavailable due to API error",
        avgBudgetDisplay: "—",
        avgBudgetSubtitle: "Unavailable due to API error",
        avgBudgetNumeric: null,
        topCuisine: "—",
        topCuisineSubtitle: "Unavailable due to API error",
        topCuisineBadge: undefined
      };
    }

    const totalRequests =
      summaryData?.totalRequests ?? requests.length;

    const totalVotes =
      summaryData?.totalVotes ??
      requests.reduce(
        (sum, r) => sum + Number(r.voteCount || 0),
        0
      );

    const hasBackendAvg =
      typeof summaryData?.averageBudget === "number" &&
      Number.isFinite(summaryData.averageBudget) &&
      summaryData.averageBudget > 0;

    const budgets = requests
      .map((r) => Number(r.preferredBudget))
      .filter((n) => Number.isFinite(n) && n > 0);

    const clientAvgBudget =
      budgets.length > 0
        ? Math.round(
          (budgets.reduce((a, b) => a + b, 0) /
            budgets.length) *
          100
        ) / 100
        : null;

    const avgBudgetNumeric = hasBackendAvg
      ? summaryData.averageBudget
      : clientAvgBudget;

    const avgBudgetSubtitle =
      totalRequests === 0
        ? "No requests submitted yet"
        : avgBudgetNumeric === null
          ? "Budget information not available"
          : hasBackendAvg
            ? "Average target price across all matching requests"
            : totalMatchingRequests > requests.length
              ? `Calculated from top ${requests.length} of ${totalMatchingRequests} requests`
              : `Calculated from ${budgets.length} requests with valid budgets`;

    const topCuisine =
      topCuisineChartItems[0]?.label || "No data";

    const topCuisineVotes =
      topCuisineChartItems[0]?.primaryValue || 0;

    return {
      totalRequests,
      totalRequestsSubtitle: "Unmet cravings submitted by students",
      totalVotes,
      totalVotesSubtitle: "Combined community demand upvotes",
      avgBudgetDisplay:
        avgBudgetNumeric === null
          ? "—"
          : `₹${avgBudgetNumeric}`,
      avgBudgetSubtitle,
      avgBudgetNumeric,
      topCuisine,
      topCuisineSubtitle:
        totalRequests === 0
          ? "No cuisine votes yet"
          : `${topCuisineVotes} votes recorded`,
      topCuisineBadge:
        totalRequests > 0 && topCuisineChartItems[0]
          ? "#1 Demand"
          : undefined
    };
  }, [
    isLoading,
    errorMessage,
    summaryData,
    requests,
    totalMatchingRequests,
    topCuisineChartItems
  ]);

  return (
    <main className="dm-page">
      <header className="dm-hero">
        <div>
          <span className="dm-eyebrow">
            DEVELOPER 3 · CAMPUS DEMAND INTELLIGENCE
          </span>
          <h1>Campus Cuisine Demand Dashboard</h1>
          <p className="dm-muted">
            Aggregated student cuisine requests, voting momentum, and
            affordable budget bands for campus food insights.
          </p>
        </div>

        <div className="dm-hero-controls">
          <label className="dm-field">
            <span>Filter by Campus</span>
            <select
              value={campusFilter}
              onChange={(e) => setCampusFilter(e.target.value)}
            >
              <option value="">All Campuses</option>
              {knownCampuses.map((campusName) => (
                <option key={campusName} value={campusName}>
                  {campusName}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className="dm-btn"
            onClick={loadAnalytics}
            disabled={isLoading}
          >
            {isLoading ? "Refreshing..." : "Refresh Data"}
          </button>

          <span
            className={`dm-source-pill ${isLoading
                ? "loading"
                : errorMessage
                  ? "error"
                  : "live"
              }`}
          >
            {isLoading
              ? "Loading..."
              : errorMessage
                ? "API Error"
                : "Live Demand API"}
          </span>
        </div>
      </header>

      {errorMessage && (
        <div className="dm-alert dm-alert-error" role="alert">
          <span>{errorMessage}</span>{" "}
          <button
            type="button"
            className="dm-btn"
            onClick={loadAnalytics}
            disabled={isLoading}
          >
            Retry
          </button>
        </div>
      )}

      <section
        className="dm-kpi-grid"
        aria-label="Campus demand summary"
      >
        <DemandCard
          title="Total Cuisine Requests"
          value={kpis.totalRequests}
          subtitle={kpis.totalRequestsSubtitle}
          accent="navy"
        />

        <DemandCard
          title="Total Student Votes"
          value={kpis.totalVotes}
          subtitle={kpis.totalVotesSubtitle}
          accent="orange"
        />

        <DemandCard
          title="Avg Preferred Budget"
          value={kpis.avgBudgetDisplay}
          subtitle={kpis.avgBudgetSubtitle}
          accent="navy"
        />

        <DemandCard
          title="Top Requested Cuisine"
          value={kpis.topCuisine}
          subtitle={kpis.topCuisineSubtitle}
          badge={kpis.topCuisineBadge}
          accent="orange"
        />
      </section>

      {isLoading ? (
        <p className="dm-muted">
          Loading campus demand analytics...
        </p>
      ) : errorMessage ? (
        <section className="dm-card">
          <p className="dm-empty">
            Demand analytics could not be loaded. Start the
            CampusBite backend and click Retry above.
          </p>
        </section>
      ) : (
        <>
          <div className="dm-charts-grid">
            <CuisineChart
              title="Most Requested Cuisines"
              subtitle="Ranked by total student votes and request volume"
              items={topCuisineChartItems}
              variant="dual-bar"
              emptyMessage="No cuisine requests recorded yet."
            />

            <CuisineChart
              title="Most Requested Dishes"
              subtitle="Specific dishes students want near campus"
              items={topDishChartItems}
              variant="dual-bar"
              emptyMessage="No dish-specific requests recorded yet."
            />

            <CuisineChart
              title="Budget Distribution"
              subtitle="Student willingness-to-pay across price bands"
              items={budgetChartItems}
              variant="single-navy"
              emptyMessage="No valid budget information has been submitted yet."
            />

            <CuisineChart
              title="Campus-Wise Demand Breakdown"
              subtitle="Aggregated requests and votes across campuses"
              items={campusBreakdownItems}
              variant="dual-bar"
              emptyMessage="No campus demand records yet."
            />

            <CuisineChart
              title="Popular Food Categories"
              subtitle={
                summaryData?.byMealType || summaryData?.categories
                  ? "Demand breakdown by meal category"
                  : "Derived from fetched cuisine & dish requests"
              }
              items={categoryChartItems}
              variant="single-orange"
              emptyMessage="No food category signals yet."
            />

            <CuisineChart
              title="Cuisine Requests & Voting Trends"
              subtitle="Votes (orange) vs requests (navy) over recent submissions"
              items={trendChartItems}
              variant="trend"
              emptyMessage="No trend history available yet."
            />
          </div>

          <section
            className="dm-card"
            aria-labelledby="dm-table-heading"
          >
            <div className="dm-card-header">
              <div>
                <h2 id="dm-table-heading">
                  Cuisine Requests &amp; Voting Leaderboard
                </h2>
                <p className="dm-muted">
                  Live student requests sorted by demand signals (
                  {requests.length} shown).
                </p>
              </div>
            </div>

            {requests.length === 0 ? (
              <p className="dm-empty">
                No cuisine requests have been submitted for this
                filter yet.
              </p>
            ) : (
              <div className="dm-table-wrap">
                <table className="dm-table">
                  <thead>
                    <tr>
                      <th>Cuisine</th>
                      <th>Requested Dish</th>
                      <th>Campus</th>
                      <th>Preferred Budget</th>
                      <th>Votes</th>
                      <th>Status</th>
                    </tr>
                  </thead>

                  <tbody>
                    {requests.map((req, idx) => (
                      <tr
                        key={
                          req._id ||
                          `${req.cuisine}-${req.dish}-${idx}`
                        }
                      >
                        <td>
                          <strong>{req.cuisine}</strong>
                        </td>
                        <td>{req.dish || "—"}</td>
                        <td>{req.campus}</td>
                        <td>
                          {Number(req.preferredBudget) > 0
                            ? `₹${req.preferredBudget}`
                            : "—"}
                        </td>
                        <td>
                          <span className="dm-votes-pill">
                            {req.voteCount ?? 0}
                          </span>
                        </td>
                        <td>
                          <span className="dm-status-tag">
                            {req.status || "open"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <aside className="dm-insight-banner">
            <h3>How Swiggy Can Use These Demand Signals</h3>
            <p>
              {kpis.totalRequests > 0
                ? `CampusBite surfaces student requests and vote totals, helping Swiggy identify underserved cuisines such as ${kpis.topCuisine} for potential restaurant partnerships and campus-specific promotions. ${kpis.avgBudgetNumeric !== null
                  ? `The average reported target budget is around ₹${kpis.avgBudgetNumeric}.`
                  : "Budget information is not yet available."
                }`
                : "CampusBite collects student cuisine requests and voting momentum to highlight underserved food categories and budget bands once campus requests are submitted."}
            </p>
          </aside>
        </>
      )}
    </main>
  );
}
