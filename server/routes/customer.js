const router = require("express").Router();
const Organization = require("../models/Organization");
const Service = require("../models/Service");
const Token = require("../models/Token");
const { protect, allow } = require("../middleware/auth");

router.use(protect, allow("customer"));

// today's date in India, like 2026-12-14
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

router.get("/organizations", async (req, res) => {
  res.json(await Organization.find());
});

router.get("/organizations/:id/services", async (req, res) => {
  res.json(await Service.find({ organization: req.params.id }));
});

router.post("/tokens", async (req, res) => {
  const service = await Service.findById(req.body?.serviceId);
  if (!service) return res.status(400).json({ message: "Select a service" });

  const date = today();
  const already = await Token.findOne({
    service: service._id,
    customer: req.user.id,
    date,
    status: { $in: ["waiting", "serving"] },
  });
  if (already)
    return res.status(400).json({ message: `You already have token ${already.number}` });

  const number = (await Token.countDocuments({ service: service._id, date })) + 1;
  const ahead = await Token.countDocuments({ service: service._id, date, status: "waiting" });
  await Token.create({ number, date, service: service._id, customer: req.user.id });

  res.status(201).json({
    message: `Your token is ${number}. Estimated wait: ${ahead * service.avgMinutes} minutes`,
  });
});

module.exports = router;