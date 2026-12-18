const mongoose = require("mongoose");

const gradingRubricSchema = new mongoose.Schema(
    {
        expectedKeypoints: { type: [String], default: [] },
        keypointQuotes: { type: [String], default: [] },
        commonCandidateTraps: { type: [String], default: [] },
        followUpProbes: { type: [String], default: [] },
    },
    { _id: false }
);

const questionBankSchema = new mongoose.Schema(
    {
        question: { type: String, required: true },
        company: { type: String, default: "General" },
        role: { type: String, default: "SDE" },
        difficulty: { type: String, default: "Medium" },
        category: { type: String, default: "CS Fundamentals" },
        techTokens: { type: [String], default: [] },
        gradingRubric: { type: gradingRubricSchema, default: () => ({}) },
        sourceUrl: { type: String, default: "" },
        sourcePlatform: { type: String, default: "" },
        status: { type: String, default: "approved" },
        embedding: { type: [Number], default: [] },
    },
    { timestamps: true, collection: "questionbanks" }
);

module.exports = mongoose.model("QuestionBank", questionBankSchema);
