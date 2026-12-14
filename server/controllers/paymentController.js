const crypto = require("crypto");
const mongoose = require("mongoose");
const Razorpay = require("razorpay");
const User = require("../models/User");
const PaymentOrder = require("../models/PaymentOrder");
const { CREDIT_PACKS } = require("../config/creditPacks");
const { recordTransaction } = require("../services/creditService");
const { sendPaymentReceiptEmail } = require("../services/emailService");
const {
    RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET,
} = require("../config/env");

let razorpayClient = null;
const isGatewayConfigured = () => Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET);

const getRazorpayClient = () => {
    if (!isGatewayConfigured()) return null;
    if (!razorpayClient) {
        razorpayClient = new Razorpay({
            key_id: RAZORPAY_KEY_ID,
            key_secret: RAZORPAY_KEY_SECRET,
        });
    }
    return razorpayClient;
};

const safeTimingEqualHex = (a, b) => {
    if (typeof a !== "string" || typeof b !== "string") return false;
    const bufA = Buffer.from(a, "utf8");
    const bufB = Buffer.from(b, "utf8");
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
};

// Idempotent fulfillment inside a MongoDB transaction (falls back cleanly on standalone mongod)
const fulfillPaidOrder = async ({ providerOrderId, providerPaymentId }) => {
    const applyGrant = async (session = null) => {
        const opts = session ? { session, returnDocument: "after" } : { returnDocument: "after" };
        const order = await PaymentOrder.findOneAndUpdate(
            { providerOrderId, status: { $ne: "paid" } },
            {
                $set: {
                    status: "paid",
                    providerPaymentId,
                    paidAt: new Date(),
                },
            },
            opts
        );

        if (!order) {
            const existing = await PaymentOrder.findOne({ providerOrderId }).lean();
            if (existing?.status === "paid") {
                return { alreadyProcessed: true, order: existing };
            }
            return { notFound: true };
        }

        const user = await User.findByIdAndUpdate(
            order.userId,
            {
                $inc: { credits: order.creditsToGrant },
                $set: { creditRequestPending: false, creditRequestAt: null },
            },
            opts
        ).select("name email credits");

        const packName = CREDIT_PACKS[order.packId]?.name || order.packId;
        await recordTransaction({
            userId: order.userId,
            amount: order.creditsToGrant,
            type: "purchase",
            description: `Purchased ${packName} (+${order.creditsToGrant} credits)`,
            referenceId: providerOrderId,
            session,
        });

        return { alreadyProcessed: false, order, user, packName };
    };

    const session = await mongoose.startSession();
    let result;
    try {
        await session.withTransaction(async () => {
            result = await applyGrant(session);
        });
    } catch (err) {
        if (err.code === 20 || String(err.message).includes("Transaction numbers")) {
            result = await applyGrant(null);
        } else {
            throw err;
        }
    } finally {
        await session.endSession();
    }

    if (result && !result.alreadyProcessed && !result.notFound && result.user?.email) {
        sendPaymentReceiptEmail({
            to: result.user.email,
            name: result.user.name,
            creditsAdded: result.order.creditsToGrant,
            packName: result.packName,
            amountInr: Math.round(result.order.amountPaise / 100),
            paymentId: providerPaymentId,
        }).catch(() => {});
    }

    return result;
};

const getCreditPacks = async (_req, res) => {
    res.json({
        packs: Object.values(CREDIT_PACKS),
        gatewayConfigured: isGatewayConfigured(),
        keyId: isGatewayConfigured() ? RAZORPAY_KEY_ID : null,
    });
};

const createOrder = async (req, res) => {
    try {
        const userId = req.user.userId;
        const { packId } = req.body || {};
        const rawKey = req.headers["idempotency-key"];

        if (typeof rawKey !== "string" || rawKey.trim().length < 16 || rawKey.trim().length > 128) {
            return res.status(400).json({ error: "Valid Idempotency-Key header (16-128 chars) is required" });
        }
        const idempotencyKey = rawKey.trim();

        const pack = CREDIT_PACKS[packId];
        if (!pack) {
            return res.status(400).json({ error: "Invalid credit pack selected" });
        }

        const existing = await PaymentOrder.findOne({ idempotencyKey }).lean();
        if (existing) {
            if (String(existing.userId) !== String(userId)) {
                return res.status(409).json({ error: "Idempotency key conflict" });
            }
            if (existing.status === "paid") {
                return res.status(409).json({ error: "This checkout order has already been paid" });
            }
            return res.json({
                idempotentReplay: true,
                orderId: existing.providerOrderId,
                amount: existing.amountPaise,
                currency: existing.currency,
                credits: existing.creditsToGrant,
                packName: pack.name,
                keyId: RAZORPAY_KEY_ID,
            });
        }

        const rzp = getRazorpayClient();
        if (!rzp) {
            return res.status(503).json({
                error: "Razorpay test keys are not configured in server/.env yet.",
            });
        }

        const rzpOrder = await rzp.orders.create({
            amount: pack.amountPaise,
            currency: "INR",
            receipt: `bf_${String(userId).slice(-6)}_${Date.now()}`,
            notes: {
                userId: String(userId),
                packId: pack.id,
                creditsToGrant: String(pack.credits),
            },
        });

        try {
            await PaymentOrder.create({
                idempotencyKey,
                userId,
                packId: pack.id,
                amountPaise: pack.amountPaise,
                currency: "INR",
                creditsToGrant: pack.credits,
                providerOrderId: rzpOrder.id,
                status: "created",
            });
        } catch (dupErr) {
            if (dupErr.code === 11000) {
                const raced = await PaymentOrder.findOne({ idempotencyKey, userId }).lean();
                if (raced) {
                    return res.json({
                        idempotentReplay: true,
                        orderId: raced.providerOrderId,
                        amount: raced.amountPaise,
                        currency: raced.currency,
                        credits: raced.creditsToGrant,
                        packName: pack.name,
                        keyId: RAZORPAY_KEY_ID,
                    });
                }
            }
            throw dupErr;
        }

        res.status(201).json({
            idempotentReplay: false,
            orderId: rzpOrder.id,
            amount: pack.amountPaise,
            currency: "INR",
            credits: pack.credits,
            packName: pack.name,
            keyId: RAZORPAY_KEY_ID,
        });
    } catch (error) {
        console.error("Create Order Error:", error.message);
        res.status(500).json({ error: "Failed to initialize payment order" });
    }
};

const verifyPayment = async (req, res) => {
    try {
        if (!isGatewayConfigured()) {
            return res.status(503).json({ error: "Payment gateway is not configured" });
        }

        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
        if (
            typeof razorpay_order_id !== "string" ||
            typeof razorpay_payment_id !== "string" ||
            typeof razorpay_signature !== "string"
        ) {
            return res.status(400).json({ error: "Missing payment verification fields" });
        }

        const expectedSig = crypto
            .createHmac("sha256", RAZORPAY_KEY_SECRET)
            .update(`${razorpay_order_id}|${razorpay_payment_id}`)
            .digest("hex");

        if (!safeTimingEqualHex(expectedSig, razorpay_signature)) {
            return res.status(400).json({ error: "Invalid payment signature" });
        }

        const ownedOrder = await PaymentOrder.findOne({
            providerOrderId: razorpay_order_id,
            userId: req.user.userId,
        }).lean();

        if (!ownedOrder) {
            return res.status(404).json({ error: "Payment order not found" });
        }

        const result = await fulfillPaidOrder({
            providerOrderId: razorpay_order_id,
            providerPaymentId: razorpay_payment_id,
        });

        if (result?.notFound) {
            return res.status(404).json({ error: "Payment order not found" });
        }

        const freshUser = await User.findById(req.user.userId).select("credits").lean();

        res.json({
            message: result.alreadyProcessed
                ? "Payment already verified and credited."
                : `Payment verified! +${ownedOrder.creditsToGrant} credits added.`,
            alreadyProcessed: Boolean(result.alreadyProcessed),
            credits: freshUser ? freshUser.credits : null,
        });
    } catch (error) {
        console.error("Verify Payment Error:", error.message);
        res.status(500).json({ error: "Payment verification failed" });
    }
};

const handleWebhook = async (req, res) => {
    try {
        if (!RAZORPAY_WEBHOOK_SECRET) {
            return res.status(503).json({ error: "Webhook secret is not configured" });
        }

        const signature = req.headers["x-razorpay-signature"];
        if (!Buffer.isBuffer(req.body) || typeof signature !== "string") {
            return res.status(400).json({ error: "Invalid webhook payload" });
        }

        const expectedSig = crypto
            .createHmac("sha256", RAZORPAY_WEBHOOK_SECRET)
            .update(req.body)
            .digest("hex");

        if (!safeTimingEqualHex(expectedSig, signature)) {
            return res.status(400).json({ error: "Invalid webhook signature" });
        }

        const payload = JSON.parse(req.body.toString("utf8"));
        const event = payload?.event;

        if (event === "payment.captured" || event === "order.paid") {
            const paymentEntity = payload?.payload?.payment?.entity;
            const orderEntity = payload?.payload?.order?.entity;
            const providerOrderId = paymentEntity?.order_id || orderEntity?.id;
            const providerPaymentId = paymentEntity?.id || "webhook_captured";

            if (providerOrderId) {
                await fulfillPaidOrder({ providerOrderId, providerPaymentId });
            }
        }

        res.json({ received: true });
    } catch (error) {
        console.error("Webhook Error:", error.message);
        res.status(500).json({ error: "Webhook processing failed" });
    }
};

module.exports = {
    getCreditPacks,
    createOrder,
    verifyPayment,
    handleWebhook,
    fulfillPaidOrder,
};
