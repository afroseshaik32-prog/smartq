const router = require("express").Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

router.post("/register", async (req, res) => {
  const { name, phone, password } = req.body || {};
  if (!name || !phone || !password)
    return res.status(400).json({ message: "All fields are required" });
  if (await User.findOne({ phone }))
    return res.status(400).json({ message: "Phone already registered" });

  const hashed = await bcrypt.hash(password, 10);
  await User.create({ name, phone, password: hashed });
  res.status(201).json({ message: "Registered successfully" });
});

router.post("/login", async (req, res) => {
  const { phone, password } = req.body || {};
  const user = await User.findOne({ phone });
  if (!user || !(await bcrypt.compare(password || "", user.password)))
    return res.status(401).json({ message: "Wrong phone or password" });

  const token = jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "1d" }
  );
  res.json({ token, name: user.name, role: user.role });
});

module.exports = router;