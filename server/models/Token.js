const mongoose = require("mongoose");

const tokenSchema = new mongoose.Schema(
  {
    number: { type: Number, required: true },
    date: { type: String, required: true },
    status: {
      type: String,
            enum: ["waiting", "serving", "done", "cancelled", "skipped"],
      default: "waiting",
    },
    service: { type: mongoose.Schema.Types.ObjectId, ref: "Service", required: true },
    servedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    serviceStarted: { type: Boolean, default: false },
    serviceStartedAt: { type: Date, default: null },
    serviceCompletedAt: { type: Date, default: null },
    checkedIn: { type: Boolean, default: false },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

// Two tokens can never get the same number for a service on the same day
tokenSchema.index({ service: 1, date: 1, number: 1 }, { unique: true });

module.exports = mongoose.model("Token", tokenSchema);
