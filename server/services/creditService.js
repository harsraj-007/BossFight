const User = require("../models/User");

const INTERVIEW_COST = 10;

// Atomic deduction using $gte and $inc
const consumeInterviewCredits = async (userId) => {
    const user = await User.findOneAndUpdate(
        { _id: userId, credits: { $gte: INTERVIEW_COST } },
        { $inc: { credits: -INTERVIEW_COST } },
        { returnDocument: "after" }
    );

    if (!user) {
        return {
            success: false,
            message: "You don't have enough credits."
        };
    }

    return {
        success: true,
        credits: user.credits
    };
};

// Refund credits if AI generation fails
const refundCredits = async (userId) => {
    const user = await User.findByIdAndUpdate(
        userId,
        { $inc: { credits: INTERVIEW_COST } },
        { returnDocument: "after" }
    );

    return user ? user.credits : 0;
};

const getCredits = async (userId) => {
    const user = await User.findById(userId);
    return user ? user.credits : 0;
};

module.exports = {
    INTERVIEW_COST,
    consumeInterviewCredits,
    refundCredits,
    getCredits
};