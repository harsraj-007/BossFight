const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const { getStudyQuestions, toggleBookmark } = require("../controllers/studyController");

const router = express.Router();

router.get("/study/questions", authMiddleware, getStudyQuestions);
router.post("/study/bookmark/:questionId", authMiddleware, toggleBookmark);

module.exports = router;
