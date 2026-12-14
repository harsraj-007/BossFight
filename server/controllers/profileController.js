const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/User");
const Interview = require("../models/Interview");
const CreditTransaction = require("../models/CreditTransaction");

const getProfile = async (req, res) => {
    try {
        const userId = req.user.userId;
        const userObjectId = new mongoose.Types.ObjectId(userId);

        const [user, interviews, transactions] = await Promise.all([
            User.findById(userId).select("-password -verificationTokenHash -resetTokenHash").lean(),
            Interview.find({ userId: userObjectId })
                .select("role company difficulty evaluationReport createdAt")
                .sort({ createdAt: -1 })
                .lean(),
            CreditTransaction.find({ userId: userObjectId })
                .sort({ createdAt: -1 })
                .limit(25)
                .lean(),
        ]);

        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }

        const evaluated = interviews.filter(
            (iv) => typeof iv.evaluationReport?.overallScore === "number"
        );
        const scores = evaluated.map((iv) => iv.evaluationReport.overallScore);
        const avgScore = scores.length
            ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
            : 0;
        const bestScore = scores.length ? Math.max(...scores) : 0;

        const categoryTotals = {};
        for (const iv of evaluated) {
            const catAvgs = iv.evaluationReport?.categoryAverages || {};
            for (const [cat, val] of Object.entries(catAvgs)) {
                if (!categoryTotals[cat]) categoryTotals[cat] = { sum: 0, count: 0 };
                categoryTotals[cat].sum += Number(val) || 0;
                categoryTotals[cat].count += 1;
            }
        }

        const categoryBreakdown = Object.entries(categoryTotals).map(([category, agg]) => ({
            category,
            average: Math.round(agg.sum / agg.count),
            samples: agg.count,
        }));

        res.json({
            user: {
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                credits: user.credits,
                isVerified: user.isVerified !== false,
                creditRequestPending: Boolean(user.creditRequestPending),
                createdAt: user.createdAt,
            },
            stats: {
                totalEncounters: interviews.length,
                evaluatedCount: evaluated.length,
                averageScore: avgScore,
                bestScore,
                categoryBreakdown,
            },
            transactions,
        });
    } catch (error) {
        console.error("Get Profile Error:", error);
        res.status(500).json({ error: "Failed to load player profile" });
    }
};

const updateProfile = async (req, res) => {
    try {
        const { name } = req.body || {};
        if (typeof name !== "string" || !name.trim() || name.trim().length > 80) {
            return res.status(400).json({ error: "Name must be between 1 and 80 characters" });
        }

        const updated = await User.findByIdAndUpdate(
            req.user.userId,
            { $set: { name: name.trim() } },
            { returnDocument: "after" }
        ).select("name email role credits isVerified");

        if (!updated) {
            return res.status(404).json({ error: "User not found" });
        }

        res.json({ message: "Profile updated", user: updated });
    } catch (error) {
        console.error("Update Profile Error:", error);
        res.status(500).json({ error: "Failed to update profile" });
    }
};

const changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body || {};
        if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
            return res.status(400).json({ error: "Current and new passwords are required" });
        }
        if (newPassword.length < 8 || newPassword.length > 128) {
            return res.status(400).json({ error: "New password must be 8 to 128 characters" });
        }

        const user = await User.findById(req.user.userId);
        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }

        const isMatch = await bcrypt.compare(currentPassword, user.password);
        if (!isMatch) {
            return res.status(401).json({ error: "Current password is incorrect" });
        }

        user.password = await bcrypt.hash(newPassword, 10);
        await user.save();

        res.json({ message: "Passcode updated successfully" });
    } catch (error) {
        console.error("Change Password Error:", error);
        res.status(500).json({ error: "Failed to update password" });
    }
};

module.exports = {
    getProfile,
    updateProfile,
    changePassword,
};
