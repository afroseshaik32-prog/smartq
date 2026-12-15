const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  phone: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: {
    type: String,
    enum: ["superadmin", "orgadmin", "staff", "customer"],
    default: "customer",
  },
    service: { type: mongoose.Schema.Types.ObjectId, ref: "Service" },
    organization: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Organization",
  },
});


module.exports = mongoose.model("User", userSchema);