const mongoose = require("mongoose");

const organizationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true },
    type: {
      type: String,
      enum: ["hospital", "clinic", "dental", "laboratory", "bank", "government", "office", "salon", "corporate", "automobile", "other"],
      required: true,
    },
    address: { type: String, required: true },
    status: { type: String, enum: ["pending", "approved", "rejected", "suspended"], default: "approved" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Organization", organizationSchema);
