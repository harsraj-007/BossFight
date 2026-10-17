const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");

// 1. Consolidated all controller imports into one clean line
const { 
    generateQuestions, 
    getHistory, 
    getInterviewById,
    evaluateAnswer, 
    evaluateInterview,
    retakeInterview
} = require("../controllers/interviewController");

const router = express.Router();

// --- POST ROUTES ---
router.post("/retake-interview", authMiddleware, retakeInterview);
router.post("/generate-questions", authMiddleware, generateQuestions);
router.post("/evaluate-answer", authMiddleware, evaluateAnswer);
router.post("/evaluate-interview", authMiddleware, evaluateInterview);

// --- GET ROUTES ---
// 2. Route to get all past interviews (for the History page)
router.get("/history", authMiddleware, getHistory);

// 3. NEW: Dedicated route to fetch a single specific interview using a URL parameter (:id)
router.get("/interview/:id", authMiddleware, getInterviewById);

module.exports = router;