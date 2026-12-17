import mongoose from "mongoose";
import CuisineRequest from "../models/CuisineRequest.js";
import Vote from "../models/Vote.js";

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function getAuthenticatedStudentId(req) {
  // Student identity must come from Member 2's auth middleware (req.user), never req.body.
  const studentId = req.user?._id || req.user?.id;
  if (!studentId || !mongoose.isValidObjectId(studentId)) {
    return null;
  }
  return studentId;
}

function isTransactionUnsupportedError(error) {
  return (
    error?.code === 20 ||
    error?.codeName === "IllegalOperation" ||
    /Transaction numbers are only allowed on a replica set/i.test(error?.message || "")
  );
}

/**
 * Run a database operation inside a MongoDB transaction when supported (e.g., MongoDB Atlas).
 * Falls back to sequential writes with compensating cleanup on standalone local MongoDB servers.
 */
async function runWithOptionalTransaction(work) {
  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (error) {
    if (isTransactionUnsupportedError(error)) {
      return work(null);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

async function executeAddVote(requestId, studentId, session) {
  const sessionOpts = session ? { session } : {};

  const cuisineRequest = await CuisineRequest.findById(requestId).session(session);
  if (!cuisineRequest) {
    throw new HttpError(404, "Cuisine request not found.");
  }
  if (cuisineRequest.status === "closed") {
    throw new HttpError(400, "Cannot vote on a closed cuisine request.");
  }

  // Unique index { request: 1, student: 1 } on Vote prevents duplicate votes (error code 11000).
  const [createdVote] = await Vote.create([{ request: requestId, student: studentId }], sessionOpts);

  try {
    const updatedRequest = await CuisineRequest.findOneAndUpdate(
      { _id: requestId, status: { $ne: "closed" } },
      { $inc: { voteCount: 1 } },
      { new: true, ...sessionOpts }
    );

    if (!updatedRequest) {
      throw new HttpError(409, "Cuisine request can no longer accept votes.");
    }

    return updatedRequest.voteCount;
  } catch (error) {
    // Compensating cleanup only when running without a transaction.
    if (!session) {
      await Vote.deleteOne({ _id: createdVote._id }).catch(() => {});
    }
    throw error;
  }
}

async function executeRemoveVote(requestId, studentId, session) {
  const sessionOpts = session ? { session } : {};

  const cuisineRequest = await CuisineRequest.findById(requestId).session(session);
  if (!cuisineRequest) {
    throw new HttpError(404, "Cuisine request not found.");
  }

  // Filter by both request and authenticated student so students can remove only their own votes.
  const deletedVote = await Vote.findOneAndDelete(
    { request: requestId, student: studentId },
    sessionOpts
  );

  if (!deletedVote) {
    throw new HttpError(404, "You have not voted on this cuisine request.");
  }

  try {
    // Guard voteCount > 0 so voteCount never becomes negative.
    let updatedRequest = await CuisineRequest.findOneAndUpdate(
      { _id: requestId, voteCount: { $gt: 0 } },
      { $inc: { voteCount: -1 } },
      { new: true, ...sessionOpts }
    );

    if (!updatedRequest) {
      updatedRequest = await CuisineRequest.findById(requestId).session(session);
    }

    return updatedRequest ? updatedRequest.voteCount : 0;
  } catch (error) {
    // Compensating restore only when running without a transaction.
    if (!session) {
      await Vote.create({ request: requestId, student: studentId }).catch(() => {});
    }
    throw error;
  }
}

/**
 * Record a vote from the authenticated student on a cuisine request.
 */
export async function addVote(req, res) {
  try {
    const studentId = getAuthenticatedStudentId(req);
    if (!studentId) {
      return res.status(401).json({
        message: "Authentication required. Please log in to vote."
      });
    }

    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid cuisine request ID." });
    }

    const voteCount = await runWithOptionalTransaction((session) =>
      executeAddVote(id, studentId, session)
    );

    return res.status(201).json({
      message: "Vote recorded.",
      requestId: id,
      voteCount
    });
  } catch (error) {
    if (error instanceof HttpError) {
      return res.status(error.status).json({ message: error.message });
    }
    if (error?.code === 11000) {
      return res.status(409).json({
        message: "You have already voted on this cuisine request."
      });
    }
    return res.status(500).json({ message: "Could not record vote." });
  }
}

/**
 * Remove the authenticated student's own vote from a cuisine request.
 */
export async function removeVote(req, res) {
  try {
    const studentId = getAuthenticatedStudentId(req);
    if (!studentId) {
      return res.status(401).json({
        message: "Authentication required. Please log in to remove your vote."
      });
    }

    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid cuisine request ID." });
    }

    const voteCount = await runWithOptionalTransaction((session) =>
      executeRemoveVote(id, studentId, session)
    );

    return res.status(200).json({
      message: "Vote removed.",
      requestId: id,
      voteCount
    });
  } catch (error) {
    if (error instanceof HttpError) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({ message: "Could not remove vote." });
  }
}

