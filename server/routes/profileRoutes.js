const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const { getProfile, updateProfile, changePassword } = require("../controllers/profileController");

const router = express.Router();

router.get("/profile", authMiddleware, getProfile);
router.patch("/profile", authMiddleware, updateProfile);
router.post("/profile/change-password", authMiddleware, changePassword);

module.exports = router;
