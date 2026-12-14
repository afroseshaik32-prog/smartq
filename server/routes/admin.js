const router = require("express").Router();
const User = require("../models/User");
const { protect, allow } = require("../middleware/auth");

router.get("/users", protect, allow("superadmin"), async (req, res) => {
  res.json(await User.find().select("-password"));
});

module.exports = router;