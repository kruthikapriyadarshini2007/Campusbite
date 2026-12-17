import mongoose from "mongoose";

const memberPreferenceSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
  preferredCuisines: [{ type: String, trim: true }],
  dietaryPreference: {
    type: String,
    enum: ["vegetarian", "non-vegetarian", "vegan", "no-preference"],
    default: "no-preference"
  },
  budget: { type: Number, min: 0, default: 0 },
  note: { type: String, trim: true, maxlength: 200, default: "" },
  joinedAt: { type: Date, default: Date.now }
}, { _id: false });

const groupSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  campus: { type: String, required: true, trim: true },
  inviteCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
  members: [{ type: mongoose.Schema.Types.ObjectId, ref: "Student" }],
  memberPreferences: [memberPreferenceSchema],
  combinedBudget: { type: Number, min: 0, default: 0 },
  mealTime: { type: String, trim: true, default: "" },
  status: { type: String, enum: ["open", "closed"], default: "open" }
}, { timestamps: true });

groupSchema.index({ members: 1 });
groupSchema.index({ campus: 1, status: 1 });

groupSchema.methods.recalculateCombinedBudget = function recalculateCombinedBudget() {
  const total = (this.memberPreferences || []).reduce((sum, pref) => {
    const budget = Number(pref.budget);
    return Number.isFinite(budget) && budget >= 0 ? sum + budget : sum;
  }, 0);
  this.combinedBudget = Math.round(total * 100) / 100;
  return this.combinedBudget;
};

export default mongoose.model("Group", groupSchema);
