import mongoose from "mongoose";

const cuisineRequestSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Student",
    required: [true, "Student reference is required."]
  },
  campus: {
    type: String,
    required: [true, "Campus name is required."],
    trim: true,
    minlength: [2, "Campus name must be at least 2 characters."],
    maxlength: [100, "Campus name cannot exceed 100 characters."]
  },
  cuisine: {
    type: String,
    required: [true, "Cuisine name is required."],
    trim: true,
    minlength: [2, "Cuisine name must be at least 2 characters."],
    maxlength: [60, "Cuisine name cannot exceed 60 characters."]
  },
  dish: {
    type: String,
    trim: true,
    maxlength: [80, "Dish name cannot exceed 80 characters."]
  },
  preferredBudget: {
    type: Number,
    required: [true, "Preferred budget is required."],
    validate: {
      validator: (value) => typeof value === "number" && Number.isFinite(value) && value > 0,
      message: "Preferred budget must be a positive number."
    }
  },
  note: {
    type: String,
    trim: true,
    maxlength: [300, "Note cannot exceed 300 characters."]
  },
  voteCount: {
    type: Number,
    default: 0,
    min: [0, "Vote count cannot be negative."],
    validate: {
      validator: Number.isInteger,
      message: "Vote count must be an integer."
    }
  },
  status: {
    type: String,
    enum: {
      values: ["open", "reviewed", "closed"],
      message: "Status must be open, reviewed, or closed."
    },
    default: "open"
  }
}, { timestamps: true });

// Speed up common listing, filtering, and analytics queries.
cuisineRequestSchema.index({ campus: 1, voteCount: -1, createdAt: -1 });
cuisineRequestSchema.index({ campus: 1, cuisine: 1 });
cuisineRequestSchema.index({ student: 1, createdAt: -1 });

export default mongoose.model("CuisineRequest", cuisineRequestSchema);
