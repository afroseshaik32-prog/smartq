const router = require("express").Router();
const User = require("../models/User");
const Token = require("../models/Token");
const { sendSMS } = require("../sms");
const { protect, allow } = require("../middleware/auth");

// every route here is only for Staff
router.use(protect, allow("staff"));

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

router.get("/queue", async (req, res) => {
  const staff = await User.findById(req.user.id).populate("service", "name");
  const filter = { service: staff.service._id, date: today() };

  const current = await Token.findOne({ ...filter, status: "serving", servedBy: staff._id })
    .populate("customer", "name");
  const waiting = await Token.find({ ...filter, status: "waiting" })
    .sort({ number: 1 })
    .populate("customer", "name");

  res.json({ service: staff.service.name, current, waiting });
});

// finish the current customer (done, or skipped if they did not come),
// call the next one, and send SMS messages
async function callNext(req, res, finishAs) {
  const staff = await User.findById(req.user.id).populate({
    path: "service",
    select: "name organization",
    populate: { path: "organization", select: "name" },
  });
  const date = today();
  const place = `${staff.service.organization.name} - ${staff.service.name}`;

  // tell a skipped customer why
  if (finishAs === "skipped") {
    const missed = await Token.findOne({ servedBy: staff._id, date, status: "serving" }).populate("customer", "phone");
    if (missed)
      sendSMS(missed.customer.phone, `Token ${missed.number} at ${place} was skipped because you were not present. Please book again.`);
  }

  await Token.updateMany({ servedBy: staff._id, date, status: "serving" }, { status: finishAs });

  // find and update in one step, so two staff never get the same token
  const next = await Token.findOneAndUpdate(
    { service: staff.service._id, date, status: "waiting" },
    { status: "serving", servedBy: staff._id },
    { sort: { number: 1 }, returnDocument: "after" }
  );

  if (next) {
    const customer = await User.findById(next.customer);
    sendSMS(customer.phone, `Your token ${next.number} is now being served at ${place}. Please go to the counter.`);

    // tell the person after them to get ready
    const upcoming = await Token.findOne({ service: staff.service._id, date, status: "waiting" })
      .sort({ number: 1 })
      .populate("customer", "phone");
    if (upcoming)
      sendSMS(upcoming.customer.phone, `Your token ${upcoming.number} at ${place} is next. Please be ready.`);
  }

  res.json({ message: next ? `Now serving token ${next.number}` : "No one is waiting" });
}

router.post("/next", (req, res) => callNext(req, res, "done"));
router.post("/skip", (req, res) => callNext(req, res, "skipped"));

module.exports = router;