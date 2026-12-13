import CuisineRequest from "../models/CuisineRequest.js";

// Member 4: extend this endpoint with budget bands, campus filters and trends.
export async function getDemandAnalytics(req, res) {
  try {
    const match = {};
    if (req.query.campus) match.campus = req.query.campus;

    const [topCuisines, budgetRanges, totalRequests] = await Promise.all([
      CuisineRequest.aggregate([
        { $match: match },
        { $group: { _id: "$cuisine", requests: { $sum: 1 }, votes: { $sum: "$voteCount" } } },
        { $sort: { votes: -1, requests: -1 } },
        { $limit: 10 }
      ]),
      CuisineRequest.aggregate([
        { $match: match },
        { $bucket: {
          groupBy: "$preferredBudget",
          boundaries: [0, 100, 150, 200, 300, 1000],
          default: "300+",
          output: { requests: { $sum: 1 } }
        }}
      ]),
      CuisineRequest.countDocuments(match)
    ]);

    res.json({ campus: req.query.campus || "all", totalRequests, topCuisines, budgetRanges });
  } catch (error) {
    res.status(500).json({ message: "Could not calculate demand analytics." });
  }
}
