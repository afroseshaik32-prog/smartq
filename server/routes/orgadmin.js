const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const router = require("express").Router();
const User = require("../models/User");
const Service = require("../models/Service");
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
router.post("/staff", async (req, res) => {
  const { name, phone, password, serviceId } = req.body || {};
  if (!name || !phone || !password || !mongoose.isValidObjectId(serviceId))
    return res.status(400).json({ message: "All fields are required" });
  if (await User.findOne({ phone }))
    return res.status(400).json({ message: "Phone already registered" });

  // the service must belong to this admin's organization
  const admin = await User.findById(req.user.id);
  const service = await Service.findOne({ _id: serviceId, organization: admin.organization });
  if (!service) return res.status(404).json({ message: "Service not found" });

  await User.create({
    name,
    phone,
    password: await bcrypt.hash(password, 10),
    role: "staff",
    organization: admin.organization,
    service: service._id,
  });
  res.status(201).json({ message: "Staff added" });
});

router.get("/staff", async (req, res) => {
  const admin = await User.findById(req.user.id);
  res.json(
    await User.find({ organization: admin.organization, role: "staff" })
      .select("name phone service")
      .populate("service", "name")
  );
});

module.exports = router;