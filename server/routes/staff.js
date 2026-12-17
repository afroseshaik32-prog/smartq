const router = require("express").Router();
const User = require("../models/User");
const Token = require("../models/Token");
const { sendSMS } = require("../sms");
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

router.post("/next", async (req, res) => {
  const staff = await getStaff(req);
  const filter = { service: staff.service._id, date: today(), status: "serving", servedBy: staff._id };
  const current = await Token.findOne(filter);
  if (current) return res.status(409).json({ message: current.serviceStarted ? "Complete or mark this customer as a no-show first" : "Start or skip this customer first" });
  const next = await Token.findOneAndUpdate(
    { service: staff.service._id, date: today(), status: "waiting" },
    { status: "serving", servedBy: staff._id, serviceStarted: false },
    { sort: { number: 1 }, returnDocument: "after" }
  ).populate("customer", "phone");
  if (!next) return res.json({ message: "No one is waiting" });
  const place = `${staff.service.organization.name} - ${staff.service.name}`;
  sendSMS(next.customer.phone, `Your token ${next.number} is next at ${place}. Please go to the counter.`);
  publish(req, staff.service._id);
  res.json({ message: `Called token ${next.number}` });
});

router.post("/start", async (req, res) => {
  const staff = await getStaff(req);
  const token = await Token.findOneAndUpdate(
    { service: staff.service._id, date: today(), status: "serving", servedBy: staff._id, serviceStarted: false },
    { serviceStarted: true }, { new: true }
  );
  if (!token) return res.status(409).json({ message: "No called customer is ready to start" });
  publish(req, staff.service._id);
  res.json({ message: `Service started for token ${token.number}` });
});

router.post("/complete", async (req, res) => {
  const staff = await getStaff(req);
  const token = await Token.findOneAndUpdate(
    { service: staff.service._id, date: today(), status: "serving", servedBy: staff._id, serviceStarted: true },
    { status: "done", serviceStarted: false }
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
  ).populate("customer", "phone");
  if (!token) return res.status(409).json({ message: "There is no current customer to skip" });
  const place = `${staff.service.organization.name} - ${staff.service.name}`;
  sendSMS(token.customer.phone, `Token ${token.number} at ${place} was marked no-show. Please contact staff if you are present.`);
  publish(req, staff.service._id);
  res.json({ message: `Token ${token.number} marked no-show` });
});

router.post("/recall/:id", async (req, res) => {
  const staff = await getStaff(req);
  const token = await Token.findOneAndUpdate(
    { _id: req.params.id, service: staff.service._id, date: today(), status: "skipped" },
    { status: "waiting", servedBy: undefined, serviceStarted: false }
  );
  if (!token) return res.status(404).json({ message: "Skipped token not found" });
  publish(req, staff.service._id);
  res.json({ message: `Token ${token.number} recalled to the waiting list` });
});

module.exports = router;
