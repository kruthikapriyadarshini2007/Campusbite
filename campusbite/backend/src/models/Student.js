import mongoose from "mongoose";

const studentSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  email: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
  passwordHash: { type: String, select: false },
  role: { type: String, enum: ["student", "restaurant_owner", "admin"], default: "student" },
  college: { type: String, trim: true, default: "SR University" },
  campus: { type: String, trim: true, default: "SR University" },
  preferredCuisines: [{ type: String, trim: true }],
  dietaryPreference: {
    type: String,
    enum: ["vegetarian", "non-vegetarian", "vegan", "no-preference"],
    default: "no-preference"
  },
  usualBudget: { type: Number, min: 0 }
}, {
  timestamps: true,
  toJSON: {
    transform(_doc, ret) {
      delete ret.passwordHash;
      delete ret.__v;
      return ret;
    }
  },
  toObject: {
    transform(_doc, ret) {
      delete ret.passwordHash;
      delete ret.__v;
      return ret;
    }
  }
});

export default mongoose.model("Student", studentSchema);
