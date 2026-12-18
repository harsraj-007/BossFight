const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const rateLimit = require("express-rate-limit");

dotenv.config();

const { MONGO_URI } = require("./config/env");
const interviewRoutes = require("./routes/interviewRoutes");
const authRoutes = require("./routes/authRoutes");
const creditRoutes = require("./routes/creditRoutes");
const profileRoutes = require("./routes/profileRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const { handleWebhook } = require("./controllers/paymentController");

const app = express();
app.set("trust proxy", 1);

const allowedOrigins = (
    process.env.CLIENT_URL ||
    "https://boss-fight-self.vercel.app,http://localhost:5173,http://127.0.0.1:5173"
)
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

app.use(helmet());
app.use(cors({ origin: allowedOrigins }));

app.get("/health", (_req, res) => {
    res.json({
        status: "ok",
        db: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    });
});

// Razorpay webhook MUST receive raw body BEFORE express.json() parses it
app.post(
    "/payments/webhook",
    express.raw({ type: "application/json", limit: "128kb" }),
    handleWebhook
);

app.use(express.json({ limit: "256kb" }));

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests from this IP, please try again later." }
});

app.use("/", apiLimiter);
app.use("/admin", require("./routes/adminRoutes"));
app.use("/", creditRoutes);
app.use("/", profileRoutes);
app.use("/", paymentRoutes);
app.use("/", require("./routes/studyRoutes"));
app.use("/", interviewRoutes);
app.use("/", authRoutes);

app.use((err, _req, res, _next) => {
    if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ error: "Uploaded file exceeds the 5 MB limit" });
    }
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ error: "Invalid JSON payload" });
    }
    const status = err.statusCode || 500;
    if (status >= 500) {
        console.error("Unhandled server error:", err);
    }
    res.status(status).json({
        error: status < 500 ? err.message : "Internal server error"
    });
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    try {
        await mongoose.connect(MONGO_URI);
        console.log("MongoDB Connected");
        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    } catch (err) {
        console.error("Failed to connect to MongoDB:", err.message);
        process.exit(1);
    }
};

startServer();
