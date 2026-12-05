const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");
const {
    getAllUsers,
    grantUserCredits,
    getRagQueue,
    approveSingleQuestion,
    approveAllPendingQuestions,
    rejectQuestion,
    resolveGaps
} = require("../controllers/adminController");

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.get("/users", getAllUsers);
router.post("/grant-credits", grantUserCredits);

router.get("/rag-queue", getRagQueue);
router.post("/approve-question/:id", approveSingleQuestion);
router.post("/approve-all-pending", approveAllPendingQuestions);
router.delete("/reject-question/:id", rejectQuestion);
router.post("/resolve-gaps", resolveGaps);

module.exports = router;