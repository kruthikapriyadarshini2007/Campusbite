import mongoose from "mongoose";
import CuisineRequest from "../models/CuisineRequest.js";

const ALLOWED_STATUSES = ["open", "reviewed", "closed"];
const MAX_PAGE_LIMIT = 100;
const DEFAULT_PAGE_LIMIT = 20;

const SORT_OPTIONS = {
  votes: { voteCount: -1, createdAt: -1 },
  newest: { createdAt: -1 },
  budget_asc: { preferredBudget: 1, createdAt: -1 },
  budget_desc: { preferredBudget: -1, createdAt: -1 }
};

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildRequestFilter(query) {
  const filter = {};

  if (typeof query.campus === "string" && query.campus.trim()) {
    filter.campus = new RegExp(`^${escapeRegex(query.campus.trim())}$`, "i");
  }

  if (typeof query.cuisine === "string" && query.cuisine.trim()) {
    filter.cuisine = new RegExp(`^${escapeRegex(query.cuisine.trim())}$`, "i");
  }

  if (query.status !== undefined) {
    const normalizedStatus = String(query.status).trim().toLowerCase();
    if (!ALLOWED_STATUSES.includes(normalizedStatus)) {
      return {
        error: `Invalid status filter. Allowed values: ${ALLOWED_STATUSES.join(", ")}.`
      };
    }
    filter.status = normalizedStatus;
  }

  return { filter };
}

function parsePagination(query) {
  const rawPage = query.page !== undefined ? Number(query.page) : 1;
  const rawLimit = query.limit !== undefined ? Number(query.limit) : DEFAULT_PAGE_LIMIT;

  if (!Number.isInteger(rawPage) || rawPage < 1) {
    return { error: "page must be a positive integer." };
  }
  if (!Number.isInteger(rawLimit) || rawLimit < 1) {
    return { error: "limit must be a positive integer." };
  }

  const limit = Math.min(rawLimit, MAX_PAGE_LIMIT);
  const skip = (rawPage - 1) * limit;

  return { page: rawPage, limit, skip };
}

/**
 * List cuisine requests with optional campus, cuisine, and status filters, sorting, and pagination.
 */
export async function listCuisineRequests(req, res) {
  try {
    const { filter, error: filterError } = buildRequestFilter(req.query);
    if (filterError) {
      return res.status(400).json({ message: filterError });
    }

    const { page, limit, skip, error: pageError } = parsePagination(req.query);
    if (pageError) {
      return res.status(400).json({ message: pageError });
    }

    const sortKey = typeof req.query.sort === "string" ? req.query.sort.trim() : "votes";
    const sortOption = SORT_OPTIONS[sortKey];
    if (!sortOption) {
      return res.status(400).json({
        message: `Invalid sort option. Allowed values: ${Object.keys(SORT_OPTIONS).join(", ")}.`
      });
    }

    const [requests, total] = await Promise.all([
      CuisineRequest.find(filter)
        .populate("student", "name campus")
        .sort(sortOption)
        .skip(skip)
        .limit(limit)
        .lean(),
      CuisineRequest.countDocuments(filter)
    ]);

    return res.status(200).json({
      requests,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1
      }
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not fetch cuisine requests." });
  }
}

/**
 * Fetch a single cuisine request by its MongoDB ObjectId.
 */
export async function getCuisineRequestById(req, res) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid cuisine request ID." });
    }

    const request = await CuisineRequest.findById(id)
      .populate("student", "name campus")
      .lean();

    if (!request) {
      return res.status(404).json({ message: "Cuisine request not found." });
    }

    return res.status(200).json({ request });
  } catch (error) {
    return res.status(500).json({ message: "Could not fetch cuisine request." });
  }
}

/**
 * Create a new cuisine request for the authenticated student (derived from req.user).
 */
export async function createCuisineRequest(req, res) {
  try {
    // Student identity must come from Member 2's auth middleware (req.user), never req.body.
    const authenticatedStudentId = req.user?._id || req.user?.id;
    if (!authenticatedStudentId || !mongoose.isValidObjectId(authenticatedStudentId)) {
      return res.status(401).json({
        message: "Authentication required. Please log in to submit a cuisine request."
      });
    }

    const { campus, cuisine, dish, preferredBudget, note } = req.body || {};

    if (typeof campus !== "string" || !campus.trim()) {
      return res.status(400).json({ message: "campus is required and must be a non-empty string." });
    }
    if (typeof cuisine !== "string" || !cuisine.trim()) {
      return res.status(400).json({ message: "cuisine is required and must be a non-empty string." });
    }

    const budget = typeof preferredBudget === "string" && preferredBudget.trim() === ""
      ? NaN
      : Number(preferredBudget);
    if (
      preferredBudget === undefined ||
      preferredBudget === null ||
      typeof preferredBudget === "boolean" ||
      !Number.isFinite(budget) ||
      budget <= 0
    ) {
      return res.status(400).json({
        message: "preferredBudget is required and must be a positive number."
      });
    }

    if (dish !== undefined && dish !== null && typeof dish !== "string") {
      return res.status(400).json({ message: "dish must be a string." });
    }
    if (note !== undefined && note !== null && typeof note !== "string") {
      return res.status(400).json({ message: "note must be a string." });
    }

    const request = await CuisineRequest.create({
      student: authenticatedStudentId,
      campus: campus.trim(),
      cuisine: cuisine.trim(),
      dish: typeof dish === "string" && dish.trim() ? dish.trim() : undefined,
      preferredBudget: budget,
      note: typeof note === "string" && note.trim() ? note.trim() : undefined
    });

    return res.status(201).json({ message: "Cuisine request submitted.", request });
  } catch (error) {
    if (error.name === "ValidationError") {
      const messages = Object.values(error.errors).map((err) => err.message);
      return res.status(400).json({ message: messages[0] || "Invalid cuisine request data." });
    }
    return res.status(500).json({ message: "Could not create cuisine request." });
  }
}
