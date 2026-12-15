const router = require("express").Router();
const User = require("../models/User");
const Token = require("../models/Token");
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

// finish the current customer and call the next one
router.post("/next", async (req, res) => {
  const staff = await User.findById(req.user.id);
  const date = today();

  await Token.updateMany({ servedBy: staff._id, date, status: "serving" }, { status: "done" });

  // find and update in one step, so two staff never get the same token
  const next = await Token.findOneAndUpdate(
    { service: staff.service, date, status: "waiting" },
    { status: "serving", servedBy: staff._id },
    { sort: { number: 1 }, returnDocument: "after" }
  );
  res.json({ message: next ? `Now serving token ${next.number}` : "No one is waiting" });
});

module.exports = router;