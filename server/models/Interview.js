const mongoose = require("mongoose");

const interviewSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        role: { type: String, required: true },
        difficulty: { type: String, required: true },
        experience: { type: String, required: true },
        company: { type: String, required: true },
        questions: { type: [String], required: true },
        answers: { type: [String], default: [] },
        overallFeedback: { type: String, default: "" },

        // Stores the hidden RAG rubrics (expectedKeypoints, commonCandidateTraps, RRF metrics)
        questionBlueprints: { type: Array, default: [] },

        // Stores the structured Deterministic Checklist Grader JSON output
        evaluationReport: { type: Object, default: null },
        gradingInProgress: { type: Boolean, default: false },
    },
    { timestamps: true }
);

interviewSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("Interview", interviewSchema);