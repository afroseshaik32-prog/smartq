const mongoose = require("mongoose");

const tokenSchema = new mongoose.Schema(
  {
    number: { type: Number, required: true },
    date: { type: String, required: true },
    status: {
      type: String,
      enum: ["waiting", "serving", "done", "cancelled"],
      default: "waiting",
    },
    service: { type: mongoose.Schema.Types.ObjectId, ref: "Service", required: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Token", tokenSchema);