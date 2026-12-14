const router = require("express").Router();
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Organization = require("../models/Organization");
const { protect, allow } = require("../middleware/auth");

router.get("/users", protect, allow("superadmin"), async (req, res) => {
  res.json(await User.find().select("-password"));
});

router.post("/organizations", protect, allow("superadmin"), async (req, res) => {
  const { name, type, address, adminName, adminPhone, adminPassword } = req.body || {};
  if (!name || !type || !address || !adminName || !adminPhone || !adminPassword)
    return res.status(400).json({ message: "All fields are required" });

  if (await Organization.findOne({ name }))
    return res.status(400).json({ message: "Organization already exists" });
  if (await User.findOne({ phone: adminPhone }))
    return res.status(400).json({ message: "Phone already registered" });

  const org = await Organization.create({ name, type, address });
  await User.create({
    name: adminName,
    phone: adminPhone,
    password: await bcrypt.hash(adminPassword, 10),
    role: "orgadmin",
    organization: org._id,
  });
  res.status(201).json({ message: "Organization created" });
});

router.get("/organizations", protect, allow("superadmin"), async (req, res) => {
  res.json(await Organization.find());
});

module.exports = router;