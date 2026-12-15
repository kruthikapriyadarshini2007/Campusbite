import { getDemandAnalytics as computeDemandAnalytics } from "../services/demandService.js";

const MAX_LIMIT = 50;
const MAX_CAMPUS_LENGTH = 100;

function parseAnalyticsQuery(query) {
  let campus;
  let limit;

  if (query.campus !== undefined) {
    if (typeof query.campus !== "string" || !query.campus.trim()) {
      return { error: "campus query parameter must be a non-empty string." };
    }
    const trimmedCampus = query.campus.trim();
    if (trimmedCampus.length > MAX_CAMPUS_LENGTH) {
      return { error: `campus query parameter cannot exceed ${MAX_CAMPUS_LENGTH} characters.` };
    }
    campus = trimmedCampus;
  }

  if (query.limit !== undefined) {
    if (typeof query.limit !== "string" || !query.limit.trim()) {
      return { error: `limit must be an integer between 1 and ${MAX_LIMIT}.` };
    }
    const parsedLimit = Number(query.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > MAX_LIMIT) {
      return { error: `limit must be an integer between 1 and ${MAX_LIMIT}.` };
    }
    limit = parsedLimit;
  }

  return { campus, limit };
}

/**
 * Return aggregated campus demand analytics for the dashboard.
 */
export async function getDemandAnalytics(req, res) {
  try {
    const { campus, limit, error } = parseAnalyticsQuery(req.query);
    if (error) {
      return res.status(400).json({ message: error });
    }

    const analytics = await computeDemandAnalytics({ campus, limit });
    return res.status(200).json(analytics);
  } catch (error) {
    return res.status(500).json({ message: "Could not calculate demand analytics." });
  }
}
