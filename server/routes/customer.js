const router = require("express").Router();
const Organization = require("../models/Organization");
const Service = require("../models/Service");
const Token = require("../models/Token");
const { protect, allow } = require("../middleware/auth");
const User = require("../models/User");
const { sendSMS } = require("../sms");

router.use(protect, allow("customer"));

// today's date in India, like 2026-12-15
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

router.get("/organizations", async (req, res) => {
  res.json(await Organization.find({ $or: [{ status: "approved" }, { status: { $exists: false } }] }));
});

router.get("/organizations/:id/services", async (req, res) => {
  const organization = await Organization.findOne({ _id: req.params.id, $or: [{ status: "approved" }, { status: { $exists: false } }] });
  if (!organization) return res.status(404).json({ message: "Organization not found" });
  res.json(await Service.find({ organization: organization._id }));
});

router.post("/tokens", async (req, res) => {
  const service = await Service.findById(req.body?.serviceId);
  if (!service) return res.status(400).json({ message: "Select a service" });
  const organization = await Organization.findOne({ _id: service.organization, $or: [{ status: "approved" }, { status: { $exists: false } }] });
  if (!organization) return res.status(403).json({ message: "This organization is not accepting bookings" });

  const date = today();
  const already = await Token.findOne({
    service: service._id,
    customer: req.user.id,
    date,
    status: { $in: ["waiting", "serving"] },
  });
  if (already)
    return res.status(400).json({ message: `You already have token ${already.number}` });

  // if two people book at the same moment, the database rejects the duplicate
  // number (error 11000) and we try again with the next number
  for (let attempt = 0; attempt < 5; attempt++) {
    const last = await Token.findOne({ service: service._id, date }).sort({ number: -1 });
    try {
      const token = await Token.create({
        number: last ? last.number + 1 : 1,
        date,
        service: service._id,
        customer: req.user.id,
      });
      req.app.get("io").to(`service:${service._id}`).emit("queue-updated");

      // 1. how many people are ahead of me
      const ahead = await Token.countDocuments({
        service: service._id,
        date,
        status: { $in: ["waiting", "serving"] },
        number: { $lt: token.number },
      });
      const wait = ahead * service.avgMinutes;

      // 2. send the simulated SMS
      const me = await User.findById(req.user.id);
      sendSMS(me.phone, `Token ${token.number} booked for ${service.name}. ${ahead} ahead, estimated wait ${wait} minutes.`);

      // 3. reply to the screen
      return res.status(201).json({
        message: `Booked! Your token number is ${token.number}. ${ahead} ahead, estimated wait ${wait} minutes`,
      });
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
  }
  res.status(503).json({ message: "Too busy, please try again" });
});
// my tokens for today, with the live position in the queue
router.get("/tokens", async (req, res) => {
  const date = today();
  const tokens = await Token.find({ customer: req.user.id, date })
    .sort({ number: 1 })
    .populate({ path: "service", select: "name avgMinutes organization", populate: { path: "organization", select: "name" } });

  const result = await Promise.all(
    tokens.map(async (t) => {
      // people in front of me = waiting or serving tokens with a smaller number
      const ahead =
        t.status === "waiting"
          ? await Token.countDocuments({
              service: t.service._id,
              date,
              status: { $in: ["waiting", "serving"] },
              number: { $lt: t.number },
            })
          : 0;
      return {
        id: t._id,
        number: t.number,
        status: t.status,
        serviceStarted: t.serviceStarted,
        serviceId: String(t.service._id),
        statusMessage: t.status === "serving"
          ? (t.serviceStarted ? "Your service is in progress" : "You have been called. Please go to the counter")
          : t.status === "skipped" ? "Marked as no-show. Please speak with staff if you are present"
          : t.status === "done" ? "Service completed" : undefined,
        service: t.service.name,
        organization: t.service.organization?.name,
        ahead,
        waitMinutes: ahead * t.service.avgMinutes,
        nowServing: (await Token.findOne({ service: t.service._id, date, status: "serving" }).select("number"))?.number ?? null,
      };
    })
  );
  res.json(result);
});

// cancel my token (only while it is still waiting)
router.post("/tokens/:id/cancel", async (req, res) => {
  const token = await Token.findOneAndUpdate(
    { _id: req.params.id, customer: req.user.id, status: "waiting" },
    { status: "cancelled" }
  );
  if (!token) return res.status(400).json({ message: "Cannot cancel this token" });
  req.app.get("io").to(`service:${token.service}`).emit("queue-updated");
  req.app.get("io").to(`customer:${req.user.id}`).emit("queue-updated");
  res.json({ message: "Token cancelled" });
});

module.exports = router;
