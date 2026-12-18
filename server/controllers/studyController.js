const mongoose = require("mongoose");
const User = require("../models/User");
const Interview = require("../models/Interview");
const QuestionBank = require("../models/QuestionBank");

const buildMistakeLookup = (evaluatedInterviews) => {
    const byId = new Map();
    const byQuestionText = new Map();
    const latestResolvedIds = new Set();
    const latestResolvedTexts = new Set();

    for (const iv of evaluatedInterviews) {
        const evals = iv.evaluationReport?.questionEvaluations || [];
        const blueprints = iv.questionBlueprints || [];

        for (let i = 0; i < evals.length; i++) {
            const qEval = evals[i];
            if (!qEval || qEval.graded === false) continue;

            const idx = typeof qEval.questionIndex === "number" ? qEval.questionIndex : i;
            const bpId = blueprints[idx]?.questionId ? String(blueprints[idx].questionId) : null;
            const qKey = String(qEval.question || "").trim().toLowerCase();

            // Only evaluate the most recent attempt per question so re-mastering clears old mistakes
            if ((bpId && latestResolvedIds.has(bpId)) || (qKey && latestResolvedTexts.has(qKey))) {
                continue;
            }
            if (bpId) latestResolvedIds.add(bpId);
            if (qKey) latestResolvedTexts.add(qKey);

            const kps = qEval.keypointBreakdown || [];
            const missed = kps.filter((k) => k.status === "missed").map((k) => k.keypoint);
            const traps = qEval.triggeredTraps || [];
            const score = Number(qEval.score ?? 0);
            const isMistake = score < 70 || missed.length > 0 || traps.length > 0;
            if (!isMistake) continue;

            const entry = {
                latestScore: score,
                missedCount: missed.length,
                missedKeypoints: missed,
                triggeredTraps: traps,
                lastAttemptAt: iv.createdAt,
            };

            if (bpId) byId.set(bpId, entry);
            if (qKey) byQuestionText.set(qKey, entry);
        }
    }

    return { byId, byQuestionText };
};

const getStudyQuestions = async (req, res) => {
    try {
        const userId = req.user.userId;
        const {
            category = "All",
            difficulty = "All",
            mode = "all",
            q = "",
        } = req.query;

        const [user, evaluatedInterviews, approvedDocs] = await Promise.all([
            User.findById(userId).select("savedQuestions credits role").lean(),
            Interview.find({ userId, evaluationReport: { $ne: null } })
                .sort({ createdAt: -1 })
                .limit(50)
                .select("questionBlueprints evaluationReport createdAt")
                .lean(),
            QuestionBank.find({ status: "approved", "embedding.0": { $exists: true } })
                .select("-embedding")
                .sort({ createdAt: -1 })
                .lean(),
        ]);

        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }

        const savedSet = new Set((user.savedQuestions || []).map((id) => String(id)));
        const { byId, byQuestionText } = buildMistakeLookup(evaluatedInterviews);

        const categoryCounts = {};
        let mistakesCount = 0;
        let savedCount = 0;

        const enriched = approvedDocs.map((doc) => {
            const idStr = String(doc._id);
            const cat = doc.category || "CS Fundamentals";
            categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;

            const bookmarked = savedSet.has(idStr);
            if (bookmarked) savedCount += 1;

            const textKey = String(doc.question || "").trim().toLowerCase();
            const mistakeInfo = byId.get(idStr) || byQuestionText.get(textKey) || null;
            if (mistakeInfo) mistakesCount += 1;

            return {
                _id: idStr,
                question: doc.question,
                company: doc.company || "General",
                role: doc.role || "SDE",
                difficulty: doc.difficulty || "Medium",
                category: cat,
                techTokens: doc.techTokens || [],
                gradingRubric: {
                    expectedKeypoints: doc.gradingRubric?.expectedKeypoints || [],
                    commonCandidateTraps: doc.gradingRubric?.commonCandidateTraps || [],
                    followUpProbes: doc.gradingRubric?.followUpProbes || [],
                },
                bookmarked,
                mistakeInfo,
            };
        });

        const searchLower = String(q || "").trim().toLowerCase();
        const filtered = enriched.filter((item) => {
            if (mode === "mistakes" && !item.mistakeInfo) return false;
            if (mode === "saved" && !item.bookmarked) return false;
            if (category && category !== "All" && item.category !== category) return false;
            if (difficulty && difficulty !== "All" && item.difficulty !== difficulty) return false;

            if (searchLower) {
                const haystack = [
                    item.question,
                    item.category,
                    item.company,
                    ...(item.techTokens || []),
                    ...(item.gradingRubric?.expectedKeypoints || []),
                ]
                    .join(" ")
                    .toLowerCase();
                if (!haystack.includes(searchLower)) return false;
            }
            return true;
        });

        res.json({
            credits: user.credits,
            userRole: user.role || "user",
            summary: {
                totalApproved: enriched.length,
                categoryCounts,
                mistakesCount,
                savedCount,
            },
            savedIds: Array.from(savedSet),
            questions: filtered,
        });
    } catch (error) {
        console.error("Study Fetch Error:", error.message);
        res.status(500).json({ error: "Failed to load study blueprints" });
    }
};

const toggleBookmark = async (req, res) => {
    try {
        const userId = req.user.userId;
        const { questionId } = req.params;

        if (!mongoose.isValidObjectId(questionId)) {
            return res.status(400).json({ error: "Invalid question ID" });
        }

        const exists = await QuestionBank.exists({ _id: questionId, status: "approved" });
        if (!exists) {
            return res.status(404).json({ error: "Question not found" });
        }

        const user = await User.findById(userId).select("savedQuestions").lean();
        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }

        const alreadySaved = (user.savedQuestions || []).some(
            (id) => String(id) === String(questionId)
        );
        const updateOp = alreadySaved
            ? { $pull: { savedQuestions: new mongoose.Types.ObjectId(questionId) } }
            : { $addToSet: { savedQuestions: new mongoose.Types.ObjectId(questionId) } };

        const updatedUser = await User.findByIdAndUpdate(
            userId,
            updateOp,
            { returnDocument: "after" }
        )
            .select("savedQuestions")
            .lean();

        res.json({
            saved: !alreadySaved,
            savedIds: (updatedUser?.savedQuestions || []).map((id) => String(id)),
        });
    } catch (error) {
        console.error("Bookmark Toggle Error:", error.message);
        res.status(500).json({ error: "Failed to update bookmark" });
    }
};

module.exports = {
    getStudyQuestions,
    toggleBookmark,
};
