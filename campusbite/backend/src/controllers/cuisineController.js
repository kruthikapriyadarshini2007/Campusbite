import mongoose from "mongoose";
import CuisineRequest from "../models/CuisineRequest.js";
import Vote from "../models/Vote.js";

export async function listCuisineRequests(req, res) {
  try {
    const filter = {};
    if (req.query.campus) filter.campus = req.query.campus;
    const requests = await CuisineRequest.find(filter)
      .sort({ voteCount: -1, createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ requests });
  } catch (error) {
    res.status(500).json({ message: "Could not fetch cuisine requests." });
  }
}

export async function createCuisineRequest(req, res) {
  try {
    const { studentId, campus, cuisine, dish, preferredBudget, note } = req.body;

    if (!mongoose.isValidObjectId(studentId)) {
      return res.status(400).json({ message: "A valid studentId is required." });
    }
    if (!campus?.trim() || !cuisine?.trim() || preferredBudget === undefined ||
        !Number.isFinite(Number(preferredBudget)) || Number(preferredBudget) < 0) {
      return res.status(400).json({
        message: "campus, cuisine and a non-negative preferredBudget are required."
      });
    }

    const request = await CuisineRequest.create({
      student: studentId,
      campus: campus.trim(),
      cuisine: cuisine.trim(),
      dish: dish?.trim(),
      preferredBudget: Number(preferredBudget),
      note: note?.trim()
    });

    res.status(201).json({ message: "Cuisine request submitted.", request });
  } catch (error) {
    res.status(500).json({ message: "Could not create cuisine request." });
  }
}

export async function voteForCuisineRequest(req, res) {
  try {
    const { id } = req.params;
    const { studentId } = req.body;

    if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(studentId)) {
      return res.status(400).json({ message: "Valid request id and studentId are required." });
    }

    const request = await CuisineRequest.findById(id);
    if (!request) return res.status(404).json({ message: "Cuisine request not found." });

    await Vote.create({ request: id, student: studentId });
    request.voteCount += 1;
    await request.save();

    res.status(201).json({ message: "Vote recorded.", voteCount: request.voteCount });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "This student has already voted on this request." });
    }
    res.status(500).json({ message: "Could not record vote." });
  }
}
