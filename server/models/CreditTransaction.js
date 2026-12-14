const mongoose = require("mongoose");

const creditTransactionSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        amount: {
            type: Number,
            required: true,
        },
        type: {
            type: String,
            enum: [
                "signup_bonus",
                "interview_entry",
                "interview_refund",
                "purchase",
                "admin_grant",
            ],
            required: true,
        },
        description: {
            type: String,
            required: true,
        },
        referenceId: {
            type: String,
            default: null,
        },
    },
    { timestamps: true }
);

creditTransactionSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("CreditTransaction", creditTransactionSchema);
