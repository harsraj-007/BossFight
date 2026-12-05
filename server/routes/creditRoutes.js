const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const { getCredits, requestCredits } = require("../controllers/creditController");

const router = express.Router();

router.get("/credits", authMiddleware, getCredits);
router.post("/request-credits", authMiddleware, requestCredits);

module.exports = router;