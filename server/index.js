require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");

const app = express();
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
app.listen(5000, () => console.log("Server on port 5000"));