const express = require("express");
const multer = require("multer");
const rateLimit = require("express-rate-limit");
const authMiddleware = require("../middleware/authMiddleware");

const {
    getBankStats,
    generateQuestions,
    getHistory,
    getInterviewById,
    evaluateInterview,
    retakeInterview
} = require("../controllers/interviewController");

const router = express.Router();

const aiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many AI requests, please wait before starting another round." }
});

// Store uploaded Resume PDF in RAM buffer (max 5MB, PDF only) to forward directly to FastAPI
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const isPdfMime = file.mimetype === "application/pdf";
        const isPdfExt = (file.originalname || "").toLowerCase().endsWith(".pdf");
        if (isPdfMime && isPdfExt) {
            return cb(null, true);
        }
        const err = new Error("Only PDF files are allowed for resume upload");
        err.statusCode = 400;
        return cb(err);
    }
});

// --- POST ROUTES ---
router.post("/retake-interview", authMiddleware, aiLimiter, retakeInterview);
router.post("/generate-questions", authMiddleware, aiLimiter, upload.single("resumeFile"), generateQuestions);
router.post("/evaluate-interview", authMiddleware, aiLimiter, evaluateInterview);

// --- GET ROUTES ---
router.get("/bank-stats", authMiddleware, getBankStats);
router.get("/history", authMiddleware, getHistory);
router.get("/interview/:id", authMiddleware, getInterviewById);

module.exports = router;