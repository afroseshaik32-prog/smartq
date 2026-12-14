const router = require("express").Router();
const User = require("../models/User");
const Service = require("../models/Services");
const { protect, allow } = require("../middleware/auth");

// every route here is only for Org Admin
router.use(protect, allow("orgadmin"));

router.post("/services", async (req, res) => {
  const { name, avgMinutes } = req.body || {};
  if (!name) return res.status(400).json({ message: "Service name is required" });

  const admin = await User.findById(req.user.id);
  await Service.create({ name, avgMinutes: avgMinutes || undefined, organization: admin.organization });
  res.status(201).json({ message: "Service added" });
});

router.get("/services", async (req, res) => {
  const admin = await User.findById(req.user.id);
  res.json(await Service.find({ organization: admin.organization }));
});

module.exports = router;