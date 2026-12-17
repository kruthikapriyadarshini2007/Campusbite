import mongoose from "mongoose";

const voteSchema = new mongoose.Schema({
  request: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "CuisineRequest",
    required: [true, "Cuisine request reference is required."]
  },
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Student",
    required: [true, "Student reference is required."]
  }
}, { timestamps: true });

// Database-level guard against the same student voting twice on one request.
voteSchema.index({ request: 1, student: 1 }, { unique: true });

// Speed up lookups for all votes cast by a specific student.
voteSchema.index({ student: 1 });

export default mongoose.model("Vote", voteSchema);
