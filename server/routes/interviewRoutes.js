const express = require("express");
const multer = require("multer");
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

// Store uploaded Resume PDF in RAM buffer (max 5MB) to forward directly to FastAPI
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }
});

// --- POST ROUTES ---
router.post("/retake-interview", authMiddleware, retakeInterview);
router.post("/generate-questions", authMiddleware, upload.single("resumeFile"), generateQuestions);
router.post("/evaluate-interview", authMiddleware, evaluateInterview);

// --- GET ROUTES ---
router.get("/bank-stats", authMiddleware, getBankStats);
router.get("/history", authMiddleware, getHistory);
router.get("/interview/:id", authMiddleware, getInterviewById);

module.exports = router;