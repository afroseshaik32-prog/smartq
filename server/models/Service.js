const mongoose = require("mongoose");

const serviceSchema = new mongoose.Schema({
  name: { type: String, required: true },
  avgMinutes: { type: Number, default: 10 },
  organization: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Organization",
    required: true,
  },
  branch: { type: mongoose.Schema.Types.ObjectId, ref: "Branch" },
  department: { type: mongoose.Schema.Types.ObjectId, ref: "Department" },
  bookingMode: { type: String, enum: ["live-queue", "time-slot"], default: "live-queue" },
  availableDays: { type: [String], default: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"] },
  openingTime: { type: String, default: "09:00" },
  closingTime: { type: String, default: "17:00" },
  slotMinutes: { type: Number, default: 30, min: 5 },
});
module.exports = mongoose.model("Service", serviceSchema);
