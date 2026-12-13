import mongoose from "mongoose";

const cuisineRequestSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
  campus: { type: String, required: true, trim: true },
  cuisine: { type: String, required: true, trim: true },
  dish: { type: String, trim: true },
  preferredBudget: { type: Number, required: true, min: 0 },
  note: { type: String, trim: true, maxlength: 300 },
  voteCount: { type: Number, default: 0, min: 0 },
  status: { type: String, enum: ["open", "reviewed", "closed"], default: "open" }
}, { timestamps: true });

export default mongoose.model("CuisineRequest", cuisineRequestSchema);
