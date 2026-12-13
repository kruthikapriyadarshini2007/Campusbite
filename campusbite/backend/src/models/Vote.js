import mongoose from "mongoose";

const voteSchema = new mongoose.Schema({
  request: { type: mongoose.Schema.Types.ObjectId, ref: "CuisineRequest", required: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true }
}, { timestamps: true });

// Database-level guard against the same student voting twice on one request.
voteSchema.index({ request: 1, student: 1 }, { unique: true });

export default mongoose.model("Vote", voteSchema);
