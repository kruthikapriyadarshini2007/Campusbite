import CuisineRequest from "../models/CuisineRequest.js";

const DEFAULT_TOP_LIMIT = 10;
const MAX_TOP_LIMIT = 50;

const BUDGET_RANGES = [
  { bucketId: 0, range: "Under 100" },
  { bucketId: 100, range: "100-150" },
  { bucketId: 150, range: "150-200" },
  { bucketId: 200, range: "200-300" },
  { bucketId: "300+", range: "300+" }
];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildCampusMatch(campus) {
  if (typeof campus !== "string" || !campus.trim()) {
    return { filter: {}, campusLabel: "all" };
  }

  const trimmedCampus = campus.trim();
  return {
    filter: { campus: new RegExp(`^${escapeRegex(trimmedCampus)}$`, "i") },
    campusLabel: trimmedCampus
  };
}

function normalizeTopLimit(limit) {
  const parsed = Number(limit);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return DEFAULT_TOP_LIMIT;
  }
  return Math.min(parsed, MAX_TOP_LIMIT);
}

function formatBudgetDistribution(rawBuckets = []) {
  const bucketMap = new Map(
    rawBuckets.map((bucket) => [
      bucket._id,
      { requests: bucket.requests || 0, votes: bucket.votes || 0 }
    ])
  );

  return BUDGET_RANGES.map(({ bucketId, range }) => {
    const counts = bucketMap.get(bucketId) || { requests: 0, votes: 0 };
    return {
      range,
      requests: counts.requests,
      votes: counts.votes
    };
  });
}

/**
 * Aggregate campus demand statistics directly from CuisineRequest documents.
 * Aggregating on CuisineRequest without $lookup/$unwind on Vote avoids vote/request double-counting.
 */
export async function getDemandAnalytics({ campus, limit } = {}) {
  const { filter, campusLabel } = buildCampusMatch(campus);
  const topLimit = normalizeTopLimit(limit);

  const [aggregated] = await CuisineRequest.aggregate([
    { $match: filter },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              totalRequests: { $sum: 1 },
              totalVotes: { $sum: "$voteCount" },
              averageBudget: { $avg: "$preferredBudget" }
            }
          }
        ],
        topCuisines: [
          {
            $group: {
              _id: { $toLower: "$cuisine" },
              cuisine: { $first: "$cuisine" },
              requests: { $sum: 1 },
              votes: { $sum: "$voteCount" }
            }
          },
          { $sort: { votes: -1, requests: -1, cuisine: 1 } },
          { $limit: topLimit },
          {
            $project: {
              _id: 0,
              cuisine: 1,
              requests: 1,
              votes: 1
            }
          }
        ],
        topDishes: [
          { $match: { dish: { $type: "string", $ne: "" } } },
          {
            $group: {
              _id: {
                dish: { $toLower: "$dish" },
                cuisine: { $toLower: "$cuisine" }
              },
              dish: { $first: "$dish" },
              cuisine: { $first: "$cuisine" },
              requests: { $sum: 1 },
              votes: { $sum: "$voteCount" }
            }
          },
          { $sort: { votes: -1, requests: -1, dish: 1 } },
          { $limit: topLimit },
          {
            $project: {
              _id: 0,
              dish: 1,
              cuisine: 1,
              requests: 1,
              votes: 1
            }
          }
        ],
        budgetBuckets: [
          {
            $bucket: {
              groupBy: "$preferredBudget",
              boundaries: [0, 100, 150, 200, 300],
              default: "300+",
              output: {
                requests: { $sum: 1 },
                votes: { $sum: "$voteCount" }
              }
            }
          }
        ],
        campusBreakdown: [
          {
            $group: {
              _id: { $toLower: "$campus" },
              campus: { $first: "$campus" },
              requests: { $sum: 1 },
              votes: { $sum: "$voteCount" }
            }
          },
          { $sort: { votes: -1, requests: -1, campus: 1 } },
          {
            $project: {
              _id: 0,
              campus: 1,
              requests: 1,
              votes: 1
            }
          }
        ]
      }
    }
  ]);

  const summary = aggregated?.summary?.[0] || {
    totalRequests: 0,
    totalVotes: 0,
    averageBudget: 0
  };
  const averageBudget =
    typeof summary.averageBudget === "number" && Number.isFinite(summary.averageBudget)
      ? Math.round(summary.averageBudget * 100) / 100
      : 0;

  return {
    campus: campusLabel,
    totalRequests: summary.totalRequests,
    totalVotes: summary.totalVotes,
    averageBudget,
    topCuisines: aggregated?.topCuisines || [],
    topDishes: aggregated?.topDishes || [],
    budgetDistribution: formatBudgetDistribution(aggregated?.budgetBuckets),
    campusBreakdown: aggregated?.campusBreakdown || []
  };
}

