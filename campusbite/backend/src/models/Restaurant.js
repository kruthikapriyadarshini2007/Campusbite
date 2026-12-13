import mongoose from "mongoose";

const restaurantSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  campus: { type: String, required: true, trim: true },
  cuisines: [{ type: String, trim: true }],
  address: { type: String, trim: true },
  isDemoData: { type: Boolean, default: true }
}, { timestamps: true });

export default mongoose.model("Restaurant", restaurantSchema);
