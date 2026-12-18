const router = require("express").Router();
const Organization = require("../models/Organization");
const Service = require("../models/Service");
const Token = require("../models/Token");
const { protect, allow } = require("../middleware/auth");
const User = require("../models/User");
const { sendSMS } = require("../sms");
const { sendEmail, isEmailConfigured } = require("../email");
const Appointment = require("../models/Appointment");
const Branch = require("../models/Branch");
const Department = require("../models/Department");

router.use(protect, allow("customer"));

router.get("/profile/email", async (req, res) => {
  const customer = await User.findById(req.user.id).select("email");
  res.json({ email: customer?.email || "" });
});
router.put("/profile/email", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: "Enter a valid email address" });
  await User.findByIdAndUpdate(req.user.id, { email });
  res.json({ message: email ? "Email address saved" : "Email address removed", email });
});
router.post("/profile/email/test", async (req, res) => {
  if (!isEmailConfigured()) return res.status(503).json({ message: "Email is not configured. Add GMAIL_USER and GMAIL_APP_PASSWORD to server/.env, then restart the server." });
  const customer = await User.findById(req.user.id).select("name email");
  if (!customer?.email) return res.status(400).json({ message: "Save your email address before sending a test." });
  const sent = await sendEmail(customer.email, "SmartQ email test", `Hello ${customer.name}, this test confirms SmartQ can send email to this address. Booking confirmations, reminders, and turn alerts will arrive here.`);
  if (!sent) return res.status(502).json({ message: "SmartQ could not send the test email. Check the Gmail App Password and server log, then try again." });
  res.json({ message: `Test email sent to ${customer.email}. Check your inbox and spam folder.` });
});

// today's date in India, like 2026-12-15
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const weekday = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });

router.get("/organizations/:id/branches", async (req, res) => res.json(await Branch.find({ organization: req.params.id }).sort({ name: 1 })));
router.get("/branches/:id/departments", async (req, res) => res.json(await Department.find({ branch: req.params.id }).sort({ name: 1 })));
router.get("/departments/:id/services", async (req, res) => res.json(await Service.find({ department: req.params.id }).sort({ name: 1 })));
router.get("/services/:id/context", async (req, res) => {
  const service = await Service.findById(req.params.id).populate("branch", "name").populate("department", "name");
  if (!service) return res.status(404).json({ message: "Service not found" });
  const organization = await Organization.findOne({ _id: service.organization, $or: [{ status: "approved" }, { status: { $exists: false } }] });
  if (!organization) return res.status(404).json({ message: "Organization not found" });
  res.json({ service, organizationId: organization._id, branchId: service.branch?._id, departmentId: service.department?._id });
});

async function availableSlots(service, date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "") || date < today() || !service.availableDays.includes(weekday(date))) return [];
  const [sh, sm] = service.openingTime.split(":").map(Number);
  const [eh, em] = service.closingTime.split(":").map(Number);
  const slots = []; let minute = sh * 60 + sm; const end = eh * 60 + em;
  while (minute + service.slotMinutes <= end) {
    slots.push(`${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`);
    minute += service.slotMinutes;
  }
  const booked = await Appointment.find({ service: service._id, date, status: { $in: ["booked", "serving", "completed"] } }).select("time");
  return slots.filter((slot) => !booked.some((item) => item.time === slot));
}

router.get("/services/:id/availability", async (req, res) => {
  const service = await Service.findById(req.params.id);
  if (!service || service.bookingMode !== "time-slot") return res.status(404).json({ message: "Time-slot service not found" });
  res.json({ slots: await availableSlots(service, req.query.date) });
});
router.get("/appointments", async (req, res) => {
  const list = await Appointment.find({ customer: req.user.id }).populate({ path: "service", select: "name organization branch department", populate: { path: "organization", select: "name" } }).sort({ date: 1, time: 1 });
  res.json(list.map((a) => ({ id: a._id, date: a.date, time: a.time, status: a.status, serviceId: a.service._id, branchId: a.service.branch, departmentId: a.service.department, organizationId: a.service.organization?._id, service: a.service.name, organization: a.service.organization?.name })));
});
router.post("/appointments", async (req, res) => {
  const { serviceId, date, time } = req.body || {};
  const service = await Service.findById(serviceId);
  if (!service || service.bookingMode !== "time-slot") return res.status(400).json({ message: "Choose a time-slot appointment service" });
  const org = await Organization.findOne({ _id: service.organization, $or: [{ status: "approved" }, { status: { $exists: false } }] });
  if (!org) return res.status(403).json({ message: "This organization is not accepting bookings" });
  if (!(await availableSlots(service, date)).includes(time)) return res.status(400).json({ message: "That date or time is unavailable" });
  try {
    const appointment = await Appointment.create({ service: service._id, customer: req.user.id, date, time });
    const customer = await User.findById(req.user.id);
    void sendEmail(customer.email, "SmartQ appointment confirmed", `Hello ${customer.name}, your ${service.name} appointment is booked for ${date} at ${time}.`);
    req.app.get("io").to(`service:${service._id}`).emit("queue-updated");
    res.status(201).json({ message: "Appointment booked", id: appointment._id });
  } catch (err) { if (err.code === 11000) return res.status(409).json({ message: "That slot was just booked. Choose another time." }); throw err; }
});
router.post("/appointments/:id/cancel", async (req, res) => {
  const appointment = await Appointment.findOneAndUpdate({ _id: req.params.id, customer: req.user.id, status: "booked" }, { status: "cancelled" }, { new: true });
  if (!appointment) return res.status(404).json({ message: "Appointment not found" });
  const service = await Service.findById(appointment.service);
  const customer = await User.findById(req.user.id);
  void sendEmail(customer.email, "SmartQ appointment cancelled", `Your ${service.name} appointment for ${appointment.date} at ${appointment.time} has been cancelled.`);
  req.app.get("io").to(`service:${appointment.service}`).emit("queue-updated");
  res.json({ message: "Appointment cancelled" });
});
router.put("/appointments/:id/reschedule", async (req, res) => {
  const appointment = await Appointment.findOne({ _id: req.params.id, customer: req.user.id, status: "booked" });
  if (!appointment) return res.status(404).json({ message: "Appointment not found" });
  const service = await Service.findById(appointment.service);
  if (!(await availableSlots(service, req.body.date)).includes(req.body.time)) return res.status(400).json({ message: "That date or time is unavailable" });
  try { appointment.date = req.body.date; appointment.time = req.body.time; await appointment.save(); const customer = await User.findById(req.user.id); void sendEmail(customer.email, "SmartQ appointment rescheduled", `Your ${service.name} appointment is now booked for ${appointment.date} at ${appointment.time}.`); req.app.get("io").to(`service:${appointment.service}`).emit("queue-updated"); res.json({ message: "Appointment rescheduled" }); }
  catch (err) { if (err.code === 11000) return res.status(409).json({ message: "That slot was just booked. Choose another time." }); throw err; }
});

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
      void sendEmail(me.email, "SmartQ token confirmed", `Hello ${me.name}, token ${token.number} for ${service.name} is booked. There are ${ahead} people ahead of you, with an estimated wait of ${wait} minutes.`);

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
