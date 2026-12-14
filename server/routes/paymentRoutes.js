const express = require("express");
const rateLimit = require("express-rate-limit");
const authMiddleware = require("../middleware/authMiddleware");
const {
    getCreditPacks,
    createOrder,
    verifyPayment,
} = require("../controllers/paymentController");

const router = express.Router();

const paymentLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many payment attempts, please try again shortly." },
});

router.get("/payments/packs", authMiddleware, getCreditPacks);
router.post("/payments/create-order", authMiddleware, paymentLimiter, createOrder);
router.post("/payments/verify", authMiddleware, paymentLimiter, verifyPayment);

module.exports = router;
