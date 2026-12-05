const axios = require("axios");
const User = require("../models/User");

const FASTAPI_URL = process.env.FASTAPI_URL || "http://127.0.0.1:8000";
const ENGINE_SECRET = process.env.ENGINE_SECRET || "bossfight_internal_secret";
const engineHeaders = { "X-Engine-Secret": ENGINE_SECRET };

function forwardEngineError(res, error, fallbackMessage) {
    const status = error.response?.status || 500;
    const detail = error.response?.data?.detail || error.response?.data?.error;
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
        const { targetUserId, amount } = req.body;
        const parsedAmount = Number(amount);

        if (!targetUserId || Number.isNaN(parsedAmount) || parsedAmount === 0) {
            return res.status(400).json({ error: "Valid targetUserId and non-zero amount required" });
        }

        const updatedUser = await User.findOneAndUpdate(
            { _id: targetUserId },
            {
                $inc: { credits: parsedAmount },
                $set: { creditRequestPending: false, creditRequestAt: null }
            },
            { returnDocument: "after" }
        ).select("-password");

        if (!updatedUser) {
            return res.status(404).json({ error: "User not found" });
        }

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
        const response = await axios.post(
            `${FASTAPI_URL}/admin/resolve-gaps`,
            req.body || {},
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