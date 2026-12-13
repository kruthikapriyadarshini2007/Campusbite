import mongoose from "mongoose";

const foodSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  restaurant: { type: mongoose.Schema.Types.ObjectId, ref: "Restaurant" },
  cuisine: { type: String, required: true, trim: true },
  price: { type: Number, required: true, min: 0 },
  dietaryType: { type: String, enum: ["vegetarian", "non-vegetarian", "vegan", "other"], default: "other" },
  isAvailable: { type: Boolean, default: true },
  isDemoData: { type: Boolean, default: true }
}, { timestamps: true });

export default mongoose.model("Food", foodSchema);
