import mongoose from "mongoose";

const foodSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  description: { type: String, trim: true, default: "" },
  restaurant: { type: mongoose.Schema.Types.ObjectId, ref: "Restaurant" },
  campus: { type: String, trim: true, default: "SR University" },
  cuisine: { type: String, required: true, trim: true },
  price: { type: Number, required: true, min: 0 },
  dietaryType: {
    type: String,
    enum: ["vegetarian", "non-vegetarian", "vegan", "other"],
    default: "other"
  },
  isAvailable: { type: Boolean, default: true },
  imageUrl: { type: String, trim: true, default: "" },
  preparationTimeMins: { type: Number, min: 0 },
  tags: [{ type: String, trim: true }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "Student" },
  isDemoData: { type: Boolean, default: true }
}, { timestamps: true });

foodSchema.index({ cuisine: 1, price: 1 });
foodSchema.index({ restaurant: 1 });
foodSchema.index({ dietaryType: 1 });
foodSchema.index({ campus: 1, isAvailable: 1 });

export default mongoose.model("Food", foodSchema);
