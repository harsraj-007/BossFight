const express = require("express");

const router = express.Router();

const authMiddleware =  require("../middleware/authMiddleware");

const { getCredits } = require("../controllers/creditController");

router.get(
    "/credits",
    authMiddleware,
    getCredits
);

module.exports = router;