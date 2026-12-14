const mongoose = require("mongoose");

const paymentOrderSchema = new mongoose.Schema(
    {
        idempotencyKey: {
            type: String,
            required: true,
            unique: true,
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        packId: {
            type: String,
            required: true,
        },
        amountPaise: {
            type: Number,
            required: true,
        },
        currency: {
            type: String,
            default: "INR",
        },
        creditsToGrant: {
            type: Number,
            required: true,
        },
        providerOrderId: {
            type: String,
            unique: true,
            sparse: true,
        },
        providerPaymentId: {
            type: String,
            default: null,
        },
        status: {
            type: String,
            enum: ["created", "paid", "failed"],
            default: "created",
        },
        paidAt: {
            type: Date,
            default: null,
        },
    },
    { timestamps: true }
);

paymentOrderSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("PaymentOrder", paymentOrderSchema);
