const router = require("express").Router();
const Organization = require("../models/Organization");
const Service = require("../models/Service");

// Public directory: visitors can explore before creating an account.
router.get("/organizations", async (req, res) => {
  const organizations = await Organization.find().sort({ name: 1 }).select("name type address");
  res.json(organizations);
});

router.get("/organizations/:id/services", async (req, res) => {
  const organization = await Organization.findById(req.params.id).select("_id");
  if (!organization) return res.status(404).json({ message: "Organization not found" });
  const services = await Service.find({ organization: organization._id }).sort({ name: 1 }).select("name avgMinutes");
  res.json(services);
});

module.exports = router;
