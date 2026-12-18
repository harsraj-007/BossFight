const axios = require("axios");
const mongoose = require("mongoose");
const User = require("../models/User");
const { recordTransaction } = require("../services/creditService");
const { FASTAPI_URL, ENGINE_SECRET } = require("../config/env");

const engineHeaders = { "X-Engine-Secret": ENGINE_SECRET };

function forwardEngineError(res, error, fallbackMessage) {
    const status = error.response?.status || 500;
    const isClientError = status >= 400 && status < 500;
    const detail = isClientError
        ? error.response?.data?.detail || error.response?.data?.error
        : null;
    res.status(status).json({ error: detail || fallbackMessage });
}

const getAllUsers = async (req, res) => {
    try {
        const users = await User.find({})
            .select("-password")
            .sort({ creditRequestPending: -1, createdAt: -1 });
        res.json({ users });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to fetch users" });
    }
};

const grantUserCredits = async (req, res) => {
    try {
        const { targetUserId, amount } = req.body || {};
        const parsedAmount = Number(amount);

        if (!mongoose.isValidObjectId(targetUserId)) {
            return res.status(400).json({ error: "Valid targetUserId is required" });
        }
        if (!Number.isInteger(parsedAmount) || parsedAmount === 0 || Math.abs(parsedAmount) > 10000) {
            return res.status(400).json({ error: "Amount must be a non-zero integer within +/-10000" });
        }

        const filter = { _id: targetUserId };
        if (parsedAmount < 0) {
            filter.credits = { $gte: Math.abs(parsedAmount) };
        }

        const updatedUser = await User.findOneAndUpdate(
            filter,
            {
                $inc: { credits: parsedAmount },
                $set: { creditRequestPending: false, creditRequestAt: null }
            },
            { returnDocument: "after" }
        ).select("-password");

        if (!updatedUser) {
            if (parsedAmount < 0) {
                const exists = await User.exists({ _id: targetUserId });
                if (exists) {
                    return res.status(400).json({ error: "Cannot deduct more credits than user currently holds" });
                }
            }
            return res.status(404).json({ error: "User not found" });
        }

        await recordTransaction({
            userId: targetUserId,
            amount: parsedAmount,
            type: "admin_grant",
            description: `Admin credit adjustment (${parsedAmount > 0 ? "+" : ""}${parsedAmount})`,
        }).catch(() => {});

        res.json({
            message: `Successfully updated credits by ${parsedAmount}`,
            user: updatedUser
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to grant credits" });
    }
};

const getRagQueue = async (req, res) => {
    try {
        const response = await axios.get(`${FASTAPI_URL}/admin/rag-queue`, {
            headers: engineHeaders,
            timeout: 15000
        });
        res.json(response.data);
    } catch (error) {
        console.error("FastAPI Admin Queue Error:", error.message);
        forwardEngineError(res, error, "Failed to fetch RAG queue from AI Engine");
    }
};

const approveSingleQuestion = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({ error: "Invalid question ID" });
        }
        const response = await axios.post(
            `${FASTAPI_URL}/admin/approve-question/${id}`,
            {},
            { headers: engineHeaders, timeout: 25000 }
        );
        res.json(response.data);
    } catch (error) {
        console.error("Approve Single Error:", error.message);
        forwardEngineError(res, error, "Failed to vectorize and approve question");
    }
};

const approveAllPendingQuestions = async (req, res) => {
    try {
        const response = await axios.post(
            `${FASTAPI_URL}/admin/approve-pending`,
            {},
            { headers: engineHeaders, timeout: 180000 }
        );
        res.json(response.data);
    } catch (error) {
        console.error("Batch Approve Error:", error.message);
        forwardEngineError(res, error, "Batch approval failed");
    }
};

const rejectQuestion = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({ error: "Invalid question ID" });
        }
        const response = await axios.delete(
            `${FASTAPI_URL}/admin/reject-question/${id}`,
            { headers: engineHeaders, timeout: 10000 }
        );
        res.json(response.data);
    } catch (error) {
        console.error("Reject Question Error:", error.message);
        forwardEngineError(res, error, "Failed to reject question");
    }
};

const resolveGaps = async (req, res) => {
    try {
        const { customSkills, sourceUrl, sourceText, targetCategory } = req.body || {};

        if (customSkills != null && (!Array.isArray(customSkills) || customSkills.length > 20)) {
            return res.status(400).json({ error: "customSkills must be an array of at most 20 items" });
        }
        if (sourceUrl != null && (typeof sourceUrl !== "string" || sourceUrl.length > 2000)) {
            return res.status(400).json({ error: "sourceUrl must be a string under 2000 characters" });
        }
        if (sourceText != null && (typeof sourceText !== "string" || sourceText.length > 20000)) {
            return res.status(400).json({ error: "sourceText must be a string under 20000 characters" });
        }
        if (targetCategory != null && (typeof targetCategory !== "string" || targetCategory.length > 64)) {
            return res.status(400).json({ error: "Invalid targetCategory" });
        }

        const response = await axios.post(
            `${FASTAPI_URL}/admin/resolve-gaps`,
            {
                customSkills: customSkills || null,
                sourceUrl: sourceUrl || null,
                sourceText: sourceText || null,
                targetCategory: targetCategory ? targetCategory.trim() : null,
            },
            { headers: engineHeaders, timeout: 90000 }
        );
        res.json(response.data);
    } catch (error) {
        console.error("Resolve Gaps Error:", error.message);
        forwardEngineError(res, error, "Failed to extract questions from source");
    }
};

module.exports = {
    getAllUsers,
    grantUserCredits,
    getRagQueue,
    approveSingleQuestion,
    approveAllPendingQuestions,
    rejectQuestion,
    resolveGaps
};