const mongoose = require("mongoose");

const appointmentSchema = new mongoose.Schema({
  service: { type: mongoose.Schema.Types.ObjectId, ref: "Service", required: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  date: { type: String, required: true },
  time: { type: String, required: true },
  status: { type: String, enum: ["booked", "serving", "completed", "cancelled", "no-show"], default: "booked" },
  checkedIn: { type: Boolean, default: false },
  reminderSentAt: { type: Date, default: null },
  serviceStartedAt: { type: Date, default: null },
  serviceCompletedAt: { type: Date, default: null },
  startedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  completedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  noShowBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true });

appointmentSchema.index({ service: 1, date: 1, time: 1 }, { unique: true, name: "unique_active_appointment_slot_v2", partialFilterExpression: { status: { $in: ["booked", "serving", "completed"] } } });
module.exports = mongoose.model("Appointment", appointmentSchema);
