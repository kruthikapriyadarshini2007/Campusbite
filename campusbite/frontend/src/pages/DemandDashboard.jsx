import { useCallback, useEffect, useMemo, useState } from "react";
import CuisineChart from "../components/CuisineChart.jsx";
import DemandCard from "../components/DemandCard.jsx";
import {
  getCampusDemandInsights,
  getCuisineRequests
} from "../services/api.js";
import "../styles/demand.css";

const DEMO_REQUESTS = [
  {
    _id: "demo-req-1",
    campus: "SR University",
    cuisine: "Chinese",
    dish: "Momos & Schezwan Noodles",
    preferredBudget: 140,
    voteCount: 38,
    status: "open",
    createdAt: "2026-12-08T10:00:00.000Z"
  },
  {
    _id: "demo-req-2",
    campus: "SR University",
    cuisine: "Korean",
    dish: "Ramen Bowl",
    preferredBudget: 210,
    voteCount: 29,
    status: "open",
    createdAt: "2026-12-09T11:30:00.000Z"
  },
  {
    _id: "demo-req-3",
    campus: "SR University",
    cuisine: "Healthy Bowls",
    dish: "High-Protein Salad & Millet Bowl",
    preferredBudget: 160,
    voteCount: 24,
    status: "open",
    createdAt: "2026-12-10T12:15:00.000Z"
  },
  {
    _id: "demo-req-4",
    campus: "SR University",
    cuisine: "South Indian",
    dish: "Late-Evening Millet Dosa",
    preferredBudget: 85,
    voteCount: 19,
    status: "open",
    createdAt: "2026-12-11T16:45:00.000Z"
  },
  {
    _id: "demo-req-5",
    campus: "SR University",
    cuisine: "Mexican",
    dish: "Veg Burrito Bowl",
    preferredBudget: 180,
    voteCount: 15,
    status: "reviewed",
    createdAt: "2026-12-12T13:20:00.000Z"
  }
];

function formatBudgetBucketLabel(bucketId) {
  if (bucketId === "300+" || Number(bucketId) >= 300) return "₹300+";
  const num = Number(bucketId);
  if (num === 0) return "Under ₹100";
  if (num === 100) return "₹100 – ₹149";
  if (num === 150) return "₹150 – ₹199";
  if (num === 200) return "₹200 – ₹299";
  return `₹${bucketId}`;
}

function deriveBudgetBucketsFromRequests(requests) {
  const buckets = [
    { label: "Under ₹100", count: 0 },
    { label: "₹100 – ₹149", count: 0 },
    { label: "₹150 – ₹199", count: 0 },
    { label: "₹200 – ₹299", count: 0 },
    { label: "₹300+", count: 0 }
  ];

  requests.forEach((req) => {
    const budget = Number(req.preferredBudget);
    if (!Number.isFinite(budget)) return;
    if (budget < 100) buckets[0].count += 1;
    else if (budget < 150) buckets[1].count += 1;
    else if (budget < 200) buckets[2].count += 1;
    else if (budget < 300) buckets[3].count += 1;
    else buckets[4].count += 1;
  });

  return buckets.map((b) => ({
    label: b.label,
    primaryValue: b.count,
    metricText: `${b.count} request${b.count === 1 ? "" : "s"}`
  }));
}

function inferFoodCategory(req) {
  if (req.mealType) return req.mealType;
  if (req.category) return req.category;
  const text = `${req.cuisine || ""} ${req.dish || ""}`.toLowerCase();
  if (text.includes("breakfast") || text.includes("idli") || text.includes("dosa")) {
    return "Breakfast & Tiffin";
  }
  if (text.includes("snack") || text.includes("momo") || text.includes("chai") || text.includes("roll")) {
    return "Quick Snacks";
  }
  if (text.includes("salad") || text.includes("healthy") || text.includes("millet") || text.includes("protein")) {
    return "Healthy & Bowls";
  }
  return "Full Meals & Bowls";
}

export default function DemandDashboard() {
  const [campusFilter, setCampusFilter] = useState("");
  const [summaryData, setSummaryData] = useState(null);
  const [requests, setRequests] = useState([]);
  const [dataSource, setDataSource] = useState("api");
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const loadAnalytics = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage("");
    const activeCampus = campusFilter.trim();

    try {
      const [summaryRes, requestsRes] = await Promise.all([
        getCampusDemandInsights(activeCampus),
        getCuisineRequests(activeCampus)
      ]);

      const reqList = Array.isArray(requestsRes)
        ? requestsRes
        : requestsRes?.requests || requestsRes?.cuisines || [];

      setSummaryData(summaryRes);
      setRequests(reqList);
      setDataSource("api");
    } catch (error) {
      const filteredDemo = activeCampus
        ? DEMO_REQUESTS.filter((r) =>
            r.campus.toLowerCase().includes(activeCampus.toLowerCase())
          )
        : DEMO_REQUESTS;

      setSummaryData(null);
      setRequests(filteredDemo);
      setDataSource("demo");
      setErrorMessage(
        `${error.message} Showing Demo Preview data until Developer 4's CampusCravings backend is running.`
      );
    } finally {
      setIsLoading(false);
    }
  }, [campusFilter]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const topCuisineChartItems = useMemo(() => {
    const apiTop = summaryData?.topCuisines || summaryData?.cuisines;
    if (Array.isArray(apiTop) && apiTop.length > 0) {
      return apiTop.map((item) => ({
        label: item._id || item.cuisine || "Unknown",
        primaryValue: Number(item.votes ?? item.totalVotes ?? 0),
        secondaryValue: Number(item.requests ?? item.totalRequests ?? 0)
      }));
    }

    const grouped = new Map();
    requests.forEach((req) => {
      const key = req.cuisine || "Other";
      const existing = grouped.get(key) || { label: key, primaryValue: 0, secondaryValue: 0 };
      existing.primaryValue += Number(req.voteCount || 0);
      existing.secondaryValue += 1;
      grouped.set(key, existing);
    });

    return Array.from(grouped.values()).sort(
      (a, b) => b.primaryValue - a.primaryValue || b.secondaryValue - a.secondaryValue
    );
  }, [summaryData, requests]);

  const budgetChartItems = useMemo(() => {
    const apiBuckets = summaryData?.budgetRanges || summaryData?.budgetDistribution;
    if (Array.isArray(apiBuckets) && apiBuckets.length > 0) {
      return apiBuckets.map((bucket) => {
        const count = Number(bucket.requests ?? bucket.count ?? 0);
        return {
          label: bucket.label || formatBudgetBucketLabel(bucket._id),
          primaryValue: count,
          metricText: `${count} request${count === 1 ? "" : "s"}`
        };
      });
    }
    return deriveBudgetBucketsFromRequests(requests);
  }, [summaryData, requests]);

  const categoryChartItems = useMemo(() => {
    const apiCategories = summaryData?.byMealType || summaryData?.categories;
    if (Array.isArray(apiCategories) && apiCategories.length > 0) {
      return apiCategories.map((cat) => {
        const count = Number(cat.requests ?? cat.count ?? 0);
        const votes = Number(cat.votes ?? 0);
        return {
          label: cat._id || cat.mealType || cat.category || "General",
          primaryValue: count,
          metricText: `${count} requests · ${votes} votes`
        };
      });
    }

    const grouped = new Map();
    requests.forEach((req) => {
      const label = inferFoodCategory(req);
      const curr = grouped.get(label) || { label, count: 0, votes: 0 };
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
    const apiTrends = summaryData?.trends || summaryData?.votingTrends;
    if (Array.isArray(apiTrends) && apiTrends.length > 0) {
      return apiTrends.map((t) => ({
        label: t.label || t._id || t.date,
        primaryValue: Number(t.votes ?? 0),
        secondaryValue: Number(t.requests ?? 0)
      }));
    }

    const byDate = new Map();
    requests.forEach((req) => {
      const dateStr = req.createdAt
        ? new Date(req.createdAt).toLocaleDateString("en-IN", { month: "short", day: "numeric" })
        : "Recent";
      const curr = byDate.get(dateStr) || { label: dateStr, primaryValue: 0, secondaryValue: 0 };
      curr.primaryValue += Number(req.voteCount || 0);
      curr.secondaryValue += 1;
      byDate.set(dateStr, curr);
    });

    return Array.from(byDate.values()).slice(-7);
  }, [summaryData, requests]);

  const kpis = useMemo(() => {
    const totalRequests = summaryData?.totalRequests ?? requests.length;
    const totalVotes =
      summaryData?.totalVotes ??
      requests.reduce((sum, r) => sum + Number(r.voteCount || 0), 0);

    const budgets = requests
      .map((r) => Number(r.preferredBudget))
      .filter((n) => Number.isFinite(n) && n >= 0);
    const avgBudget =
      summaryData?.averageBudget ??
      (budgets.length > 0
        ? Math.round(budgets.reduce((a, b) => a + b, 0) / budgets.length)
        : 0);

    const topCuisine = topCuisineChartItems[0]?.label || "No data";
    const topCuisineVotes = topCuisineChartItems[0]?.primaryValue || 0;

    return {
      totalRequests,
      totalVotes,
      avgBudget,
      topCuisine,
      topCuisineVotes
    };
  }, [summaryData, requests, topCuisineChartItems]);

  return (
    <main className="dm-page">
      <header className="dm-hero">
        <div>
          <span className="dm-eyebrow">DEVELOPER 3 · CAMPUS DEMAND INTELLIGENCE</span>
          <h1>Campus Cuisine Demand Dashboard</h1>
          <p className="dm-muted">
            Aggregated student cuisine requests, voting momentum, and affordable budget bands for campus food insights.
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
              <option value="SR University">SR University</option>
            </select>
          </label>

          <button type="button" className="dm-btn" onClick={loadAnalytics} disabled={isLoading}>
            {isLoading ? "Refreshing..." : "Refresh Data"}
          </button>

          <span className={`dm-source-pill ${dataSource === "api" ? "live" : "demo"}`}>
            {dataSource === "api" ? "Live CampusCravings API" : "Demo Preview"}
          </span>
        </div>
      </header>

      {errorMessage && (
        <div className="dm-alert dm-alert-warn" role="status">
          {errorMessage}
        </div>
      )}

      <section className="dm-kpi-grid" aria-label="Campus demand summary">
        <DemandCard
          title="Total Cuisine Requests"
          value={kpis.totalRequests}
          subtitle="Unmet cravings submitted by students"
          accent="navy"
        />
        <DemandCard
          title="Total Student Votes"
          value={kpis.totalVotes}
          subtitle="Combined community demand upvotes"
          accent="orange"
        />
        <DemandCard
          title="Avg Preferred Budget"
          value={`₹${kpis.avgBudget}`}
          subtitle="Target student price point per meal"
          accent="navy"
        />
        <DemandCard
          title="Top Requested Cuisine"
          value={kpis.topCuisine}
          subtitle={`${kpis.topCuisineVotes} votes recorded`}
          badge="#1 Demand"
          accent="orange"
        />
      </section>

      {isLoading ? (
        <p className="dm-muted">Loading campus demand analytics...</p>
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
              title="Budget Distribution"
              subtitle="Student willingness-to-pay across price bands"
              items={budgetChartItems}
              variant="single-navy"
              emptyMessage="No budget distribution data yet."
            />

            <CuisineChart
              title="Popular Food Categories"
              subtitle="Demand breakdown by meal category"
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

          <section className="dm-card" aria-labelledby="dm-table-heading">
            <div className="dm-card-header">
              <div>
                <h2 id="dm-table-heading">Cuisine Requests &amp; Voting Leaderboard</h2>
                <p className="dm-muted">
                  Live student requests sorted by demand signals ({requests.length} shown).
                </p>
              </div>
            </div>

            {requests.length === 0 ? (
              <p className="dm-empty">
                No cuisine requests have been submitted for this filter yet.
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
                    {requests.map((req) => (
                      <tr key={req._id || `${req.cuisine}-${req.dish}`}>
                        <td><strong>{req.cuisine}</strong></td>
                        <td>{req.dish || "—"}</td>
                        <td>{req.campus}</td>
                        <td>₹{req.preferredBudget}</td>
                        <td>
                          <span className="dm-votes-pill">{req.voteCount ?? 0}</span>
                        </td>
                        <td>
                          <span className="dm-status-tag">{req.status || "open"}</span>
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
              CampusBite surfaces verified student requests, vote totals, and target meal budgets—helping Swiggy spot underserved cuisines (like {kpis.topCuisine} around ₹{kpis.avgBudget}) for future restaurant onboarding and campus-specific promos.
            </p>
          </aside>
        </>
      )}
    </main>
  );
}
