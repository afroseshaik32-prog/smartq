const router = require("express").Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Organization = require("../models/Organization");

router.post("/register", async (req, res) => {
  const { name, phone, password, email } = req.body || {};
  if (!name || !phone || !password)
    return res.status(400).json({ message: "All fields are required" });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: "Enter a valid email address" });
  if (await User.findOne({ phone }))
    return res.status(400).json({ message: "Phone already registered" });

  const hashed = await bcrypt.hash(password, 10);
  await User.create({ name, phone, email: email || "", password: hashed });
  res.status(201).json({ message: "Registered successfully" });
});

router.post("/login", async (req, res) => {
  const { phone, password } = req.body || {};
  const user = await User.findOne({ phone });
  if (!user || !(await bcrypt.compare(password || "", user.password)))
    return res.status(401).json({ message: "Wrong phone or password" });
  if (user.role === "orgadmin" && user.organization) {
    const organization = await Organization.findById(user.organization);
    if (!organization || (organization.status && organization.status !== "approved"))
      return res.status(403).json({ message: `Organization ${organization?.status || "unavailable"}. Contact SmartQ support.` });
  }

  const token = jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "1d" }
  );
  res.json({ token, name: user.name, role: user.role });
});

router.post("/organization-register", async (req, res) => {
  const { name, type, address, adminName, adminPhone, adminPassword } = req.body || {};
  if (!name || !type || !address || !adminName || !adminPhone || !adminPassword)
    return res.status(400).json({ message: "All organization and admin fields are required" });
  if (await Organization.findOne({ name })) return res.status(400).json({ message: "Organization already exists" });
  if (await User.findOne({ phone: adminPhone })) return res.status(400).json({ message: "Phone already registered" });
  const organization = await Organization.create({ name, type, address, status: "pending" });
  await User.create({ name: adminName, phone: adminPhone, password: await bcrypt.hash(adminPassword, 10), role: "orgadmin", organization: organization._id });
  res.status(201).json({ message: "Registration submitted. Your organization is pending approval." });
});

module.exports = router;
