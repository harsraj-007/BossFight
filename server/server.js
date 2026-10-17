const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const rateLimit = require("express-rate-limit");

dotenv.config();

const interviewRoutes = require("./routes/interviewRoutes");
const authRoutes = require("./routes/authRoutes");
const creditRoutes = require("./routes/creditRoutes");

// 1. Initialize Express FIRST
const app = express();

// 2. Setup Standard Middleware
app.use(cors());
app.use(express.json());

// 3. Setup Rate Limiter
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 50, // Limit each IP to 50 requests per windowMs
    message: { error: "Too many requests from this IP, please try again later." }
});

// Apply rate limiter globally (or you could apply it specifically to API routes)
app.use("/", apiLimiter);

// 4. Mount Routes
// (Note: As discussed earlier, it's best practice to prefix these like "/api/credits", 
// but we'll leave them as "/" to match your current frontend setup)
app.use("/", creditRoutes);
app.use("/", interviewRoutes);
app.use("/", authRoutes);

// 5. Connect to MongoDB
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch((err) => console.log(err));

// 6. Start Server
app.listen(5000, () => {
  console.log("Server running on port 5000");
});