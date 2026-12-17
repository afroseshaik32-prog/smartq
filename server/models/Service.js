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
});
module.exports = mongoose.model("Service", serviceSchema);
