const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const router = require("express").Router();
const User = require("../models/User");
const Organization = require("../models/Organization");
const Branch = require("../models/Branch");
const Department = require("../models/Department");
const Service = require("../models/Service");
const Token = require("../models/Token");
const Appointment = require("../models/Appointment");
const { protect, allow } = require("../middleware/auth");

router.use(protect, allow("orgadmin"));
router.use(async (req, res, next) => {
  try {
    const admin = await User.findById(req.user.id);
    const organization = admin?.organization && await Organization.findById(admin.organization);
    if (!organization || (organization.status && organization.status !== "approved")) return res.status(403).json({ message: "Organization is not approved" });
    req.organizationId = organization._id;
    next();
  } catch (err) { next(err); }
});

// Existing services are assigned once to a default branch and department.
async function ensureDefaults(organizationId) {
  let branch = await Branch.findOne({ organization: organizationId, name: "Main Branch" });
  if (!branch) branch = await Branch.create({ organization: organizationId, name: "Main Branch" });
  let department = await Department.findOne({ organization: organizationId, branch: branch._id, name: "General" });
  if (!department) department = await Department.create({ organization: organizationId, branch: branch._id, name: "General" });
  await Service.updateMany({ organization: organizationId, $or: [{ branch: { $exists: false } }, { branch: null }, { department: { $exists: false } }, { department: null }] }, { $set: { branch: branch._id, department: department._id } });
  return { branch, department };
}
function validId(id) { return mongoose.isValidObjectId(id); }

router.get("/reports", async (req, res) => {
  const { startDate, endDate } = req.query;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate || "") || !/^\d{4}-\d{2}-\d{2}$/.test(endDate || "") || startDate > endDate)
    return res.status(400).json({ message: "Choose a valid start and end date" });

  const serviceIds = await Service.find({ organization: req.organizationId }).distinct("_id");
  const [tokens, appointments] = await Promise.all([
    Token.find({ service: { $in: serviceIds }, date: { $gte: startDate, $lte: endDate } }).populate("service", "name organization").populate("servedBy", "name"),
    Appointment.find({ service: { $in: serviceIds }, date: { $gte: startDate, $lte: endDate } }).populate("service", "name organization").populate("completedBy", "name").populate("cancelledBy", "name").populate("noShowBy", "name"),
  ]);
  const scopedTokens = tokens.filter((t) => String(t.service?.organization) === String(req.organizationId));
  const scopedAppointments = appointments.filter((a) => String(a.service?.organization) === String(req.organizationId));
  const makeRow = (key, name) => ({ key, name, tokens: 0, appointments: 0, completed: 0, cancelled: 0, skipped: 0, noShows: 0, durationTotal: 0, durationCount: 0, averageServiceMinutes: null });
  const total = makeRow("total", "Total");
  const services = new Map(); const staff = new Map();
  const get = (map, key, name) => { const id = String(key); if (!map.has(id)) map.set(id, makeRow(id, name)); return map.get(id); };
  const duration = (record) => record.serviceStartedAt && record.serviceCompletedAt ? Math.max(0, (record.serviceCompletedAt - record.serviceStartedAt) / 60000) : null;
  for (const token of scopedTokens) {
    const targets = [total, get(services, token.service._id, token.service.name)];
    if (token.servedBy?.name) targets.push(get(staff, token.servedBy._id, token.servedBy.name));
    for (const row of targets) {
      row.tokens++;
      if (token.status === "done") row.completed++;
      if (token.status === "cancelled") row.cancelled++;
      if (token.status === "skipped") { row.skipped++; row.noShows++; }
      const minutes = duration(token);
      if (minutes !== null && token.status === "done") { row.durationTotal += minutes; row.durationCount++; }
    }
  }
  for (const appointment of scopedAppointments) {
    const targets = [total, get(services, appointment.service._id, appointment.service.name)];
    const attributedStaff = appointment.completedBy || appointment.cancelledBy || appointment.noShowBy;
    if (attributedStaff?.name) targets.push(get(staff, attributedStaff._id, attributedStaff.name));
    for (const row of targets) {
      row.appointments++;
      if (appointment.status === "completed") row.completed++;
      if (appointment.status === "cancelled") row.cancelled++;
      if (appointment.status === "no-show") row.noShows++;
      const minutes = duration(appointment);
      if (minutes !== null && appointment.status === "completed") { row.durationTotal += minutes; row.durationCount++; }
    }
  }
  const finish = (row) => ({ ...row, averageServiceMinutes: row.durationCount ? Math.round((row.durationTotal / row.durationCount) * 10) / 10 : null, durationTotal: undefined, durationCount: undefined });
  res.json({ startDate, endDate, totals: finish(total), byService: [...services.values()].map(finish), byStaff: [...staff.values()].map(finish) });
});

router.get("/branches", async (req, res) => {
  try {
    await ensureDefaults(req.organizationId);
    res.json(await Branch.find({ organization: req.organizationId }).sort({ name: 1 }));
  } catch (err) { res.status(500).json({ message: "Could not load branches" }); }
});
router.post("/branches", async (req, res) => {
  try {
    const { name, address } = req.body || {};
    if (!name?.trim()) return res.status(400).json({ message: "Branch name is required" });
    const branch = await Branch.create({ name: name.trim(), address, organization: req.organizationId });
    res.status(201).json(branch);
  } catch (err) { res.status(500).json({ message: "Could not add branch" }); }
});
router.put("/branches/:id", async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid branch ID" });
  const branch = await Branch.findOneAndUpdate({ _id: req.params.id, organization: req.organizationId }, { name: req.body.name, address: req.body.address }, { new: true, runValidators: true });
  if (!branch) return res.status(404).json({ message: "Branch not found" });
  res.json(branch);
});
router.delete("/branches/:id", async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid branch ID" });
  const branch = await Branch.findOne({ _id: req.params.id, organization: req.organizationId });
  if (!branch) return res.status(404).json({ message: "Branch not found" });
  if (await Department.exists({ branch: branch._id })) return res.status(409).json({ message: "Delete this branch's departments and services first" });
  await branch.deleteOne(); res.json({ message: "Branch deleted" });
});

router.get("/departments", async (req, res) => {
  await ensureDefaults(req.organizationId);
  res.json(await Department.find({ organization: req.organizationId }).populate("branch", "name").sort({ name: 1 }));
});
router.post("/departments", async (req, res) => {
  const { name, branchId } = req.body || {};
  const branch = validId(branchId) && await Branch.findOne({ _id: branchId, organization: req.organizationId });
  if (!name || !branch) return res.status(400).json({ message: "Choose a branch and enter a department name" });
  res.status(201).json(await Department.create({ name, branch: branch._id, organization: req.organizationId }));
});
router.put("/departments/:id", async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid department ID" });
  const branch = validId(req.body.branchId) && await Branch.findOne({ _id: req.body.branchId, organization: req.organizationId });
  if (!branch || !req.body.name) return res.status(400).json({ message: "Choose a branch and enter a department name" });
  const department = await Department.findOneAndUpdate({ _id: req.params.id, organization: req.organizationId }, { name: req.body.name, branch: branch._id }, { new: true, runValidators: true });
  if (!department) return res.status(404).json({ message: "Department not found" });
  await Service.updateMany({ department: department._id }, { branch: branch._id });
  res.json(department);
});
router.delete("/departments/:id", async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid department ID" });
  const department = await Department.findOne({ _id: req.params.id, organization: req.organizationId });
  if (!department) return res.status(404).json({ message: "Department not found" });
  if (await Service.exists({ department: department._id })) return res.status(409).json({ message: "Move or delete this department's services first" });
  await department.deleteOne(); res.json({ message: "Department deleted" });
});

router.get("/services", async (req, res) => {
  await ensureDefaults(req.organizationId);
  res.json(await Service.find({ organization: req.organizationId }).populate("branch", "name").populate("department", "name").sort({ name: 1 }));
});
router.post("/services", async (req, res) => {
  const { name, avgMinutes, branchId, departmentId, bookingMode, availableDays, openingTime, closingTime, slotMinutes } = req.body || {};
  const branch = validId(branchId) && await Branch.findOne({ _id: branchId, organization: req.organizationId });
  const department = validId(departmentId) && await Department.findOne({ _id: departmentId, branch: branch?._id, organization: req.organizationId });
  if (!name || !branch || !department) return res.status(400).json({ message: "Enter a service name and choose a matching branch and department" });
  const service = await Service.create({ name, avgMinutes: avgMinutes || undefined, organization: req.organizationId, branch: branch._id, department: department._id, bookingMode, availableDays, openingTime, closingTime, slotMinutes });
  res.status(201).json({ message: "Service added", service });
});
router.put("/services/:id", async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid service ID" });
  const { name, avgMinutes, branchId, departmentId, bookingMode, availableDays, openingTime, closingTime, slotMinutes } = req.body || {};
  const branch = validId(branchId) && await Branch.findOne({ _id: branchId, organization: req.organizationId });
  const department = validId(departmentId) && await Department.findOne({ _id: departmentId, branch: branch?._id, organization: req.organizationId });
  if (!name || !branch || !department) return res.status(400).json({ message: "Enter a service name and choose a matching branch and department" });
  const service = await Service.findOneAndUpdate({ _id: req.params.id, organization: req.organizationId }, { name, avgMinutes, branch: branch._id, department: department._id, bookingMode, availableDays, openingTime, closingTime, slotMinutes }, { new: true, runValidators: true });
  if (!service) return res.status(404).json({ message: "Service not found" });
  res.json({ message: "Service updated", service });
});
router.delete("/services/:id", async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid service ID" });
  const service = await Service.findOne({ _id: req.params.id, organization: req.organizationId });
  if (!service) return res.status(404).json({ message: "Service not found" });
  if (await Token.exists({ service: service._id })) return res.status(409).json({ message: "This service has token history and cannot be deleted" });
  await User.updateMany({ service: service._id, role: "staff" }, { $unset: { service: 1 } });
  await service.deleteOne(); res.json({ message: "Service deleted" });
});

router.get("/staff", async (req, res) => res.json(await User.find({ organization: req.organizationId, role: "staff" }).select("name phone service").populate("service", "name")));
router.post("/staff", async (req, res) => {
  const { name, phone, password, serviceId } = req.body || {};
  if (!name || !phone || !password || !validId(serviceId)) return res.status(400).json({ message: "All fields are required" });
  if (await User.findOne({ phone })) return res.status(400).json({ message: "Phone already registered" });
  const service = await Service.findOne({ _id: serviceId, organization: req.organizationId });
  if (!service) return res.status(404).json({ message: "Service not found" });
  const user = await User.create({ name, phone, password: await bcrypt.hash(password, 10), role: "staff", organization: req.organizationId, service: service._id });
  res.status(201).json({ message: "Staff added", user: { _id: user._id, name, phone, service } });
});
router.put("/staff/:id", async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid staff ID" });
  const update = {};
  for (const field of ["name", "phone"]) if (req.body[field]) update[field] = req.body[field];
  if (req.body.password) update.password = await bcrypt.hash(req.body.password, 10);
  if (req.body.serviceId) {
    if (!validId(req.body.serviceId)) return res.status(400).json({ message: "Invalid service ID" });
    const service = await Service.findOne({ _id: req.body.serviceId, organization: req.organizationId });
    if (!service) return res.status(404).json({ message: "Service not found" });
    update.service = service._id;
  }
  if (req.body.phone && await User.exists({ phone: req.body.phone, _id: { $ne: req.params.id } })) return res.status(400).json({ message: "Phone already registered" });
  const staff = await User.findOneAndUpdate({ _id: req.params.id, organization: req.organizationId, role: "staff" }, update, { new: true, runValidators: true }).select("name phone service").populate("service", "name");
  if (!staff) return res.status(404).json({ message: "Staff member not found" });
  res.json({ message: "Staff updated", staff });
});
router.delete("/staff/:id", async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid staff ID" });
  const staff = await User.findOneAndDelete({ _id: req.params.id, organization: req.organizationId, role: "staff" });
  if (!staff) return res.status(404).json({ message: "Staff member not found" });
  res.json({ message: "Staff deleted" });
});

module.exports = router;
