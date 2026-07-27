const User = require("../models/User");

const INTERVIEW_COST = 10;

const consumeInterviewCredits = async (userId) => {

    const user = await User.findById(userId);

    if (!user) {

        return {

            success: false,

            message: "User not found."

        };

    }

    if (user.credits < INTERVIEW_COST) {

        return {

            success: false,

            message: "You don't have enough credits."

        };

    }

    user.credits -= INTERVIEW_COST;

    await user.save();

    return {

        success: true,

        credits: user.credits

    };

};

const getCredits = async (userId) => {

    const user = await User.findById(userId);

    return user.credits;

};

module.exports = {

    INTERVIEW_COST,

    consumeInterviewCredits,

    getCredits

};