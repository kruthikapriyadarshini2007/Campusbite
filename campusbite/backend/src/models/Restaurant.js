import mongoose from "mongoose";

const restaurantSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  description: { type: String, trim: true, default: "" },
  campus: { type: String, required: true, trim: true },
  cuisines: [{ type: String, trim: true }],
  address: { type: String, trim: true, default: "" },
  location: { type: String, trim: true, default: "" },
  rating: { type: Number, min: 0, max: 5, default: null },
  isAvailable: { type: Boolean, default: true },
  imageUrl: { type: String, trim: true, default: "" },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "Student" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "Student" },
  isDemoData: { type: Boolean, default: true }
}, { timestamps: true });

restaurantSchema.index({ campus: 1, isAvailable: 1 });
restaurantSchema.index({ cuisines: 1 });
restaurantSchema.index({ owner: 1 });

export default mongoose.model("Restaurant", restaurantSchema);
