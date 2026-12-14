require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("./models/User");

async function seed() {
  await mongoose.connect(process.env.MONGO_URI);
  const password = await bcrypt.hash(process.env.SUPERADMIN_PASSWORD, 10);
  await User.findOneAndUpdate(
    { phone: process.env.SUPERADMIN_PHONE },
    { name: "Super Admin", password, role: "superadmin" },
    { upsert: true }
  );
  console.log("Super Admin ready");
  await mongoose.disconnect();
}
seed();