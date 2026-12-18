require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const http = require("http");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const Appointment = require("./models/Appointment");
const User = require("./models/User");
const Service = require("./models/Service");
const { sendEmail, isEmailConfigured } = require("./email");

const app = express();
const allowedOrigins = [process.env.CLIENT_URL, "http://localhost:5173"]
  .filter(Boolean)
  .map((origin) => origin.trim())
  .filter(Boolean);
const corsOptions = {
  origin(origin, callback) {
    // Requests from tools and native clients may not include an Origin header.
    if (!origin || allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
};

if (!isEmailConfigured()) {
  console.warn("[Email] Gmail is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in server/.env; email notifications are disabled.");
}
const server = http.createServer(app);
const io = new Server(server, { cors: corsOptions });
app.set("io", io);
io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Please login"));
    socket.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    next(new Error("Invalid or expired token"));
  }
});
io.on("connection", async (socket) => {
  try {
    const User = require("./models/User");
    const user = await User.findById(socket.user.id).select("role service");
    if (!user) return socket.disconnect(true);
    if (user.role === "staff" && user.service) socket.join(`service:${user.service}`);
    if (user.role === "customer") {
      socket.join(`customer:${user._id}`);
      const Token = require("./models/Token");
      const date = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      const tokens = await Token.find({ customer: user._id, date, status: { $in: ["waiting", "serving"] } }).select("service");
      tokens.forEach((token) => socket.join(`service:${token.service}`));
      socket.on("subscribe-services", async (serviceIds) => {
        if (!Array.isArray(serviceIds)) return;
        const owned = await Token.find({ customer: user._id, date, service: { $in: serviceIds }, status: { $in: ["waiting", "serving"] } }).select("service");
        owned.forEach((token) => socket.join(`service:${token.service}`));
      });
    }
  } catch (err) {
    console.error("Socket connection error:", err.message);
    socket.disconnect(true);
  }
});
app.use(cors(corsOptions));
app.use(express.json());

async function sendAppointmentReminders() {
  try {
    const indiaNow = new Date(Date.now() + 330 * 60 * 1000);
    const date = indiaNow.toISOString().slice(0, 10);
    const tomorrow = new Date(indiaNow.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const now = new Date();
    const limit = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const appointments = await Appointment.find({ status: "booked", reminderSentAt: null, date: { $gte: date, $lte: tomorrow } });
    for (const appointment of appointments) {
      const startsAt = new Date(`${appointment.date}T${appointment.time}:00+05:30`);
      if (startsAt < now || startsAt > limit) continue;
      const [customer, service] = await Promise.all([
        User.findById(appointment.customer).select("name email"),
        Service.findById(appointment.service).select("name"),
      ]);
      if (customer?.email && await sendEmail(customer.email, "SmartQ appointment reminder", `Hello ${customer.name}, reminder: your ${service?.name || "service"} appointment is tomorrow or within the next 24 hours, on ${appointment.date} at ${appointment.time}.`)) {
        appointment.reminderSentAt = new Date();
        await appointment.save();
      }
    }
  } catch (err) {
    console.error("Appointment reminder error:", err.message);
  }
}
setInterval(sendAppointmentReminders, 5 * 60 * 1000);
setTimeout(sendAppointmentReminders, 15000);

app.get("/api/health", (req, res) => {
  res.json({ message: "SmartQ server is running" });
});
app.use("/api/auth", require("./routes/auth"));
app.use("/api/public", require("./routes/public"));
app.use("/api/admin", require("./routes/admin"));
app.use("/api/orgadmin", require("./routes/orgadmin"));
app.use("/api/customer", require("./routes/customer"));
app.use("/api/staff", require("./routes/staff"));
app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return next(err);
  const invalidId = err.name === "CastError" || err.name === "BSONError";
  res.status(invalidId ? 400 : 500).json({
    message: invalidId ? "Invalid ID" : "Something went wrong",
  });
});
async function startServer() {
  const missing = ["MONGO_URI", "JWT_SECRET"].filter((name) => !process.env[name]?.trim());
  if (missing.length) {
    throw new Error(`Missing required environment variable(s): ${missing.join(", ")}`);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log("MongoDB connected");

  const superAdminPhone = process.env.SUPERADMIN_PHONE?.trim();
  const superAdminPassword = process.env.SUPERADMIN_PASSWORD;
  if (!superAdminPhone || !superAdminPassword) {
    throw new Error("SUPERADMIN_PHONE and SUPERADMIN_PASSWORD must be set to create the Super Admin");
  }
  const existingSuperAdmin = await User.findOne({ phone: superAdminPhone });
  if (!existingSuperAdmin) {
    await User.create({
      name: "Super Admin",
      phone: superAdminPhone,
      password: await bcrypt.hash(superAdminPassword, 10),
      role: "superadmin",
    });
    console.log("Super Admin created");
  }

  const port = Number(process.env.PORT) || 5000;
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch((err) => {
  console.error("Server startup failed:", err.message);
  process.exit(1);
});
