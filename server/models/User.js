const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
        },
        email: {
            type: String,
            required: true,
            unique: true,
        },
        role: {
            type: String,
            enum: ["user", "admin"],
            default: "user",
        },
        password: {
            type: String,
            required: true,
        },
        credits: {
            type: Number,
            default: 30,
        },
        creditRequestPending: {
            type: Boolean,
            default: false,
        },
        creditRequestAt: {
            type: Date,
            default: null,
        },
        // Default true so legacy accounts remain accessible; signup sets false explicitly
        isVerified: {
            type: Boolean,
            default: true,
        },
        verificationTokenHash: {
            type: String,
            default: null,
        },
        verificationExpiresAt: {
            type: Date,
            default: null,
        },
        resetTokenHash: {
            type: String,
            default: null,
        },
        resetExpiresAt: {
            type: Date,
            default: null,
        },
        savedQuestions: {
            type: [mongoose.Schema.Types.ObjectId],
            default: [],
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);