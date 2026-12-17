require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const http = require("http");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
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
app.use(cors());
app.use(express.json());

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB connected"))
  .catch((err) => console.log("DB error:", err.message));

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
server.listen(5000, () => console.log("Server on port 5000"));
