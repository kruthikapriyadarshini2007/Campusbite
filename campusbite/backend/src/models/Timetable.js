import mongoose from "mongoose";

const timetableSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
  entries: [{
    day: { type: String, required: true },
    subject: { type: String, trim: true },
    startTime: { type: String, required: true }, // HH:mm
    endTime: { type: String, required: true }   // HH:mm
  }]
}, { timestamps: true });

export default mongoose.model("Timetable", timetableSchema);
