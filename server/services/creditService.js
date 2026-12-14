const User = require("../models/User");
const CreditTransaction = require("../models/CreditTransaction");

const INTERVIEW_COST = 10;

const recordTransaction = async ({ userId, amount, type, description, referenceId = null, session = null }) => {
    const doc = { userId, amount, type, description, referenceId };
    if (session) {
        await CreditTransaction.create([doc], { session });
    } else {
        await CreditTransaction.create(doc);
    }
};

// Atomic deduction using $gte and $inc
const consumeInterviewCredits = async (userId, description = "Entered 5-stage Boss Fight") => {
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

    await recordTransaction({
        userId,
        amount: -INTERVIEW_COST,
        type: "interview_entry",
        description,
    }).catch((err) => console.error("Ledger write failed:", err.message));

    return {
        success: true,
        credits: user.credits
    };
};

// Compensating refund if AI generation or retake fails
const refundCredits = async (userId, description = "Auto-refund after AI generation failure") => {
    const user = await User.findByIdAndUpdate(
        userId,
        { $inc: { credits: INTERVIEW_COST } },
        { returnDocument: "after" }
    );

    if (user) {
        await recordTransaction({
            userId,
            amount: INTERVIEW_COST,
            type: "interview_refund",
            description,
        }).catch((err) => console.error("Ledger refund write failed:", err.message));
    }

    return user ? user.credits : 0;
};

const getCredits = async (userId) => {
    const user = await User.findById(userId);
    return user ? user.credits : 0;
};

module.exports = {
    INTERVIEW_COST,
    recordTransaction,
    consumeInterviewCredits,
    refundCredits,
    getCredits
};
