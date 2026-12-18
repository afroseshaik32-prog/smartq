const router = require("express").Router();
const User = require("../models/User");
const Token = require("../models/Token");
const Appointment = require("../models/Appointment");
const mongoose = require("mongoose");
const { sendSMS } = require("../sms");
const { sendEmail } = require("../email");
const { protect, allow } = require("../middleware/auth");

router.use(protect, allow("staff"));
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

async function getStaff(req) {
  return User.findById(req.user.id).populate({ path: "service", select: "name organization", populate: { path: "organization", select: "name" } });
}
function publish(req, serviceId) {
  req.app.get("io").to(`service:${serviceId}`).emit("queue-updated");
}

router.get("/queue", async (req, res) => {
  const staff = await getStaff(req);
  if (!staff?.service) return res.status(404).json({ message: "Staff service not found" });
  const filter = { service: staff.service._id, date: today() };
  const [current, waiting, skipped] = await Promise.all([
    Token.findOne({ ...filter, status: "serving", servedBy: staff._id }).populate("customer", "name"),
    Token.find({ ...filter, status: "waiting" }).sort({ number: 1 }).populate("customer", "name"),
    Token.find({ ...filter, status: "skipped" }).sort({ number: 1 }).populate("customer", "name"),
  ]);
  res.json({ service: staff.service.name, current, waiting, skipped });
});

router.post("/check-in", async (req, res) => {
  const staff = await getStaff(req);
  let { kind, id } = req.body || {};
  if (req.body?.code || typeof id === "string") {
    const rawCode = String(req.body.code || id).trim();
    try {
      const parsed = JSON.parse(rawCode);
      if (parsed && parsed.id && parsed.kind) { kind = parsed.kind; id = parsed.id; }
    } catch { /* QR contents are normally the printed TOKEN:<id> code. */ }
    const match = /^(?:SMARTQ\s*[:\-]\s*)?(TOKEN|APPOINTMENT)\s*[:#\-]\s*([a-f\d]{24})$/i.exec(rawCode);
    if (match) { kind = match[1].toLowerCase() === "token" ? "token" : "appointment"; id = match[2]; }
    else if (/^[a-f\d]{24}$/i.test(rawCode)) id = rawCode;
  }
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid booking code. Enter the booking ID shown below the QR." });
  if (!staff?.service) return res.status(403).json({ message: "Your staff account is not assigned to a service" });
  let record;
  if (kind === "appointment") {
    record = await Appointment.findOneAndUpdate({ _id: id, service: staff.service._id, status: "booked" }, { checkedIn: true }, { new: true });
  } else if (kind === "token") {
    record = await Token.findOneAndUpdate({ _id: id, service: staff.service._id, status: { $in: ["waiting", "serving"] } }, { checkedIn: true }, { new: true });
  } else {
    record = await Token.findOneAndUpdate({ _id: id, service: staff.service._id, status: { $in: ["waiting", "serving"] } }, { checkedIn: true }, { new: true });
    if (record) kind = "token";
    else {
      record = await Appointment.findOneAndUpdate({ _id: id, service: staff.service._id, status: "booked" }, { checkedIn: true }, { new: true });
      if (record) kind = "appointment";
    }
  }
  if (!record) return res.status(404).json({ message: "Active booking not found for your service" });
  publish(req, staff.service._id);
  res.json({ message: `Checked in ${kind} successfully` });
});

router.get("/appointments", async (req, res) => {
  const staff = await getStaff(req);
  const appointments = await Appointment.find({ service: staff.service._id, status: { $in: ["booked", "serving"] }, date: { $gte: today() } }).populate("customer", "name phone").sort({ date: 1, time: 1 });
  res.json(appointments);
});
router.patch("/appointments/:id/start", async (req, res) => {
  const staff = await getStaff(req);
  const appointment = await Appointment.findOneAndUpdate({ _id: req.params.id, service: staff.service._id, status: "booked" }, { status: "serving", startedBy: staff._id, serviceStartedAt: new Date() }, { new: true });
  if (!appointment) return res.status(404).json({ message: "Appointment not found or already started" });
  publish(req, staff.service._id);
  res.json({ message: "Appointment service started" });
});
router.patch("/appointments/:id/complete", async (req, res) => {
  const staff = await getStaff(req);
  const appointment = await Appointment.findOneAndUpdate({ _id: req.params.id, service: staff.service._id, status: "serving" }, { status: "completed", completedBy: staff._id, serviceCompletedAt: new Date() }, { new: true });
  if (!appointment) return res.status(404).json({ message: "Appointment not found" });
  publish(req, staff.service._id);
  res.json({ message: "Appointment completed" });
});
router.patch("/appointments/:id/cancel", async (req, res) => {
  const staff = await getStaff(req);
  const appointment = await Appointment.findOneAndUpdate({ _id: req.params.id, service: staff.service._id, status: { $in: ["booked", "serving"] } }, { status: "cancelled", cancelledBy: staff._id }, { new: true });
  if (!appointment) return res.status(404).json({ message: "Appointment not found" });
  publish(req, staff.service._id);
  res.json({ message: "Appointment cancelled" });
});
router.patch("/appointments/:id/no-show", async (req, res) => {
  const staff = await getStaff(req);
  const appointment = await Appointment.findOneAndUpdate({ _id: req.params.id, service: staff.service._id, status: "booked" }, { status: "no-show", noShowBy: staff._id }, { new: true });
  if (!appointment) return res.status(404).json({ message: "Appointment not found" });
  publish(req, staff.service._id);
  res.json({ message: "Appointment marked no-show" });
});

router.post("/next", async (req, res) => {
  const staff = await getStaff(req);
  const filter = { service: staff.service._id, date: today(), status: "serving", servedBy: staff._id };
  const current = await Token.findOne(filter);
  if (current) return res.status(409).json({ message: current.serviceStarted ? "Complete or mark this customer as a no-show first" : "Start or skip this customer first" });
  const next = await Token.findOneAndUpdate(
    { service: staff.service._id, date: today(), status: "waiting" },
    { status: "serving", servedBy: staff._id, serviceStarted: false, serviceStartedAt: null, serviceCompletedAt: null },
    { sort: { number: 1 }, returnDocument: "after" }
  ).populate("customer", "phone email name");
  if (!next) return res.json({ message: "No one is waiting" });
  const place = `${staff.service.organization.name} - ${staff.service.name}`;
  sendSMS(next.customer.phone, `Your token ${next.number} is next at ${place}. Please go to the counter.`);
  void sendEmail(next.customer.email, "SmartQ: your turn is now", `Hello ${next.customer.name}, token ${next.number} for ${place} has been called. Please go to the counter now.`);
  const upcoming = await Token.findOne({ service: staff.service._id, date: today(), status: "waiting" }).sort({ number: 1 }).populate("customer", "email name");
  if (upcoming) void sendEmail(upcoming.customer.email, "SmartQ: your turn is near", `Hello ${upcoming.customer.name}, your token ${upcoming.number} for ${place} is next. Please get ready.`);
  publish(req, staff.service._id);
  res.json({ message: `Called token ${next.number}` });
});

router.post("/start", async (req, res) => {
  const staff = await getStaff(req);
  const token = await Token.findOneAndUpdate(
    { service: staff.service._id, date: today(), status: "serving", servedBy: staff._id, serviceStarted: false },
    { serviceStarted: true, serviceStartedAt: new Date() }, { new: true }
  );
  if (!token) return res.status(409).json({ message: "No called customer is ready to start" });
  publish(req, staff.service._id);
  res.json({ message: `Service started for token ${token.number}` });
});

router.post("/complete", async (req, res) => {
  const staff = await getStaff(req);
  const token = await Token.findOneAndUpdate(
    { service: staff.service._id, date: today(), status: "serving", servedBy: staff._id, serviceStarted: true },
    { status: "done", serviceStarted: false, serviceCompletedAt: new Date() }
  );
  if (!token) return res.status(409).json({ message: "Start the service before completing it" });
  publish(req, staff.service._id);
  res.json({ message: `Token ${token.number} completed` });
});

router.post("/skip", async (req, res) => {
  const staff = await getStaff(req);
  const token = await Token.findOneAndUpdate(
    { service: staff.service._id, date: today(), status: "serving", servedBy: staff._id },
    { status: "skipped", serviceStarted: false }
  ).populate("customer", "phone email name");
  if (!token) return res.status(409).json({ message: "There is no current customer to skip" });
  const place = `${staff.service.organization.name} - ${staff.service.name}`;
  sendSMS(token.customer.phone, `Token ${token.number} at ${place} was marked no-show. Please contact staff if you are present.`);
  void sendEmail(token.customer.email, "SmartQ token marked no-show", `Hello ${token.customer.name}, token ${token.number} at ${place} was marked no-show. Please contact the staff if you are present.`);
  publish(req, staff.service._id);
  res.json({ message: `Token ${token.number} marked no-show` });
});

router.post("/recall/:id", async (req, res) => {
  const staff = await getStaff(req);
  const token = await Token.findOneAndUpdate(
    { _id: req.params.id, service: staff.service._id, date: today(), status: "skipped" },
    { status: "waiting", servedBy: undefined, serviceStarted: false, serviceStartedAt: null, serviceCompletedAt: null }
  );
  if (!token) return res.status(404).json({ message: "Skipped token not found" });
  publish(req, staff.service._id);
  res.json({ message: `Token ${token.number} recalled to the waiting list` });
});

module.exports = router;
