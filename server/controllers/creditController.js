const User = require("../models/User");

const getCredits = async (req, res) => {
    try {
        const user = await User.findById(req.user.userId).select(
            "credits role name creditRequestPending"
        );
        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }
        res.json({
            credits: user.credits,
            role: user.role,
            name: user.name,
            creditRequestPending: Boolean(user.creditRequestPending),
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to fetch credits" });
    }
};

const requestCredits = async (req, res) => {
    try {
        const user = await User.findByIdAndUpdate(
            req.user.userId,
            {
                $set: {
                    creditRequestPending: true,
                    creditRequestAt: new Date(),
                },
            },
            { returnDocument: "after" }
        ).select("credits creditRequestPending creditRequestAt");

        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }

        res.json({
            message: "Credit request sent to Admin Command Center.",
            creditRequestPending: user.creditRequestPending,
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to submit credit request" });
    }
};

module.exports = {
    getCredits,
    requestCredits,
};