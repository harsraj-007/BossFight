const axios = require("axios");
const FormData = require("form-data");
const mongoose = require("mongoose");
const Interview = require("../models/Interview");
const creditService = require("../services/creditService");
const { FASTAPI_URL, ENGINE_SECRET } = require("../config/env");

// Strip rubrics, answer tokens, and internal scores before sending to browser
function stripSensitiveBlueprint(bp) {
    if (!bp) return bp;
    const { gradingRubric, techTokens, metrics, ...safeFields } = bp;
    return {
        ...safeFields,
        keypointCount: gradingRubric?.expectedKeypoints?.length || 0,
    };
}

function sanitizeInterview(iv) {
    if (!iv || iv.evaluationReport) return iv;
    return {
        ...iv,
        questionBlueprints: (iv.questionBlueprints || []).map(stripSensitiveBlueprint),
    };
}

function formatChecklistReportAsMarkdown(report) {
    let md = `## Overall Score: ${report.overallScore}/100 (${report.verdict})\n\n`;
    md += `### Executive Summary\n${report.executiveSummary}\n\n`;

    if (report.overallStrengths?.length) {
        md += `### Strong Areas\n${report.overallStrengths.map(s => `- ${s}`).join("\n")}\n\n`;
    }
    if (report.overallWeaknesses?.length) {
        md += `### Weak Areas & Gaps to Study\n${report.overallWeaknesses.map(w => `- ${w}`).join("\n")}\n\n`;
    }

    md += `### Question-by-Question Rubric Breakdown\n\n`;
    (report.questionEvaluations || []).forEach((q, idx) => {
        md += `#### Q${idx + 1}: ${q.question}\n`;
        md += `- **Rubric Score:** ${q.score}/100 (${q.category} | ${q.difficulty})\n`;
        if (q.keypointBreakdown?.length) {
            md += `- **Rubric Keypoint Checklist:**\n`;
            q.keypointBreakdown.forEach(kp => {
                const icon = kp.status === "hit" ? "[HIT]" : kp.status === "partial" ? "[PARTIAL]" : "[MISSED]";
                md += `  - ${icon} **${kp.keypoint}** — *${kp.evidence}*\n`;
            });
        }
        if (q.triggeredTraps?.length) {
            md += `- **Traps Triggered (-15 pts each):** ${q.triggeredTraps.join("; ")}\n`;
        }
        md += `- **Engineering Feedback:** ${q.feedback}\n`;
        if (q.idealAnswerSummary) {
            md += `- **Model Answer:** ${q.idealAnswerSummary}\n`;
        }
        md += `\n`;
    });

    return md;
}

const getBankStats = async (req, res) => {
    try {
        const response = await axios.get(`${FASTAPI_URL}/health`, { timeout: 10000 });
        res.json({
            approvedCount: response.data.approvedVectorizedQuestions || 0,
            categoryCounts: response.data.categoryCounts || {},
        });
    } catch (error) {
        console.error("Bank Stats Error:", error.message);
        res.status(503).json({ error: "Could not load question bank stats" });
    }
};

const generateQuestions = async (req, res) => {
    const userId = req.user.userId;
    const {
        role = "SDE",
        difficulty = "Medium",
        experience = "0-1 Years",
        company = "General",
        jobDescription = "",
        resumeText = "",
        focusCategories = "[]"
    } = req.body || {};

    if (
        typeof role !== "string" || !role.trim() || role.trim().length > 100 ||
        typeof difficulty !== "string" || difficulty.length > 32 ||
        typeof experience !== "string" || experience.length > 50 ||
        typeof company !== "string" || company.length > 100 ||
        typeof jobDescription !== "string" || jobDescription.length > 8000 ||
        typeof resumeText !== "string" || resumeText.length > 20000
    ) {
        return res.status(400).json({ error: "Invalid interview parameter format or length" });
    }

    let parsedCategories;
    try {
        parsedCategories = typeof focusCategories === "string" ? JSON.parse(focusCategories) : focusCategories;
        if (!Array.isArray(parsedCategories) || parsedCategories.length > 10 || !parsedCategories.every((c) => typeof c === "string")) {
            return res.status(400).json({ error: "focusCategories must be an array of strings" });
        }
    } catch {
        return res.status(400).json({ error: "Invalid focusCategories format" });
    }

    const cleanRole = role.trim();
    const cleanDifficulty = difficulty.trim() || "Medium";
    const cleanExperience = experience.trim() || "0-1 Years";
    const cleanCompany = company.trim() || "General";

    const creditResult = await creditService.consumeInterviewCredits(userId);
    if (!creditResult.success) {
        return res.status(403).json({ error: creditResult.message });
    }

    try {
        const recentInterviews = await Interview.find({ userId })
            .sort({ createdAt: -1 })
            .limit(3)
            .select("questionBlueprints");

        const excludedIds = recentInterviews
            .flatMap(iv => (iv.questionBlueprints || []).map(bp => bp.questionId))
            .filter(id => id && !String(id).startsWith("fallback_"));

        const form = new FormData();
        form.append("role", cleanRole);
        form.append("difficulty", cleanDifficulty);
        form.append("experience", cleanExperience);
        form.append("company", cleanCompany);
        form.append("jobDescription", jobDescription);
        form.append("resumeText", resumeText);
        form.append("numQuestions", "5");
        form.append("excludedIds", JSON.stringify(excludedIds));
        form.append("focusCategories", JSON.stringify(parsedCategories));

        if (req.file) {
            form.append("resumeFile", req.file.buffer, {
                filename: req.file.originalname || "resume.pdf",
                contentType: req.file.mimetype || "application/pdf"
            });
        }

        const ragResp = await axios.post(`${FASTAPI_URL}/generate-interview`, form, {
            headers: {
                ...form.getHeaders(),
                "X-Engine-Secret": ENGINE_SECRET
            },
            timeout: 45000
        });

        const questions = ragResp.data.questions || [];
        const questionBlueprints = ragResp.data.questionBlueprints || [];

        if (!questions.length || !questionBlueprints.length) {
            throw new Error("RAG Engine returned empty blueprints");
        }

        // Save full blueprints in MongoDB for server-side grading
        const interview = await Interview.create({
            userId,
            role: cleanRole,
            difficulty: cleanDifficulty,
            experience: cleanExperience,
            company: cleanCompany,
            questions,
            questionBlueprints
        });

        // Return sanitized blueprints to the browser
        res.json({
            questions,
            questionBlueprints: questionBlueprints.map(stripSensitiveBlueprint),
            interviewId: interview._id,
            credits: creditResult.credits,
            fallbackNotice: ragResp.data.fallbackNotice || null
        });

    } catch (error) {
        console.error("RAG Generation Error:", error.message);
        await creditService.refundCredits(userId);
        if (error.response?.status === 400 && error.response?.data?.detail) {
            return res.status(400).json({ error: error.response.data.detail });
        }
        res.status(503).json({
            error: "AI RAG Engine is offline or unreachable. Your 10 credits have been automatically refunded."
        });
    }
};

const getHistory = async (req, res) => {
    try {
        const interviews = await Interview.find({ userId: req.user.userId })
            .sort({ createdAt: -1 })
            .lean();

        res.json(interviews.map(sanitizeInterview));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to fetch history" });
    }
};

const getInterviewById = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ error: "Invalid interview ID" });
        }

        const interview = await Interview.findOne({
            _id: req.params.id,
            userId: req.user.userId,
        }).lean();

        if (!interview) {
            return res.status(404).json({ error: "Interview not found" });
        }

        res.json(sanitizeInterview(interview));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to fetch interview" });
    }
};

const evaluateInterview = async (req, res) => {
    const { responses, interviewId } = req.body || {};
    const userId = req.user.userId;

    if (!mongoose.isValidObjectId(interviewId)) {
        return res.status(400).json({ error: "Invalid interview ID" });
    }
    if (!Array.isArray(responses)) {
        return res.status(400).json({ error: "responses must be an array" });
    }

    let lockAcquired = false;
    try {
        const existingInterview = await Interview.findOne({ _id: interviewId, userId });
        if (!existingInterview) {
            return res.status(404).json({ error: "Interview not found or unauthorized" });
        }

        if (existingInterview.evaluationReport && existingInterview.overallFeedback) {
            return res.json({
                overallFeedback: existingInterview.overallFeedback,
                evaluationReport: existingInterview.evaluationReport,
                cached: true
            });
        }

        // Prevent duplicate concurrent grading calls for the same interview
        const lockedInterview = await Interview.findOneAndUpdate(
            {
                _id: interviewId,
                userId,
                evaluationReport: null,
                gradingInProgress: { $ne: true },
            },
            { $set: { gradingInProgress: true } },
            { returnDocument: "after" }
        );

        if (!lockedInterview) {
            const latest = await Interview.findOne({ _id: interviewId, userId });
            if (latest?.evaluationReport && latest?.overallFeedback) {
                return res.json({
                    overallFeedback: latest.overallFeedback,
                    evaluationReport: latest.evaluationReport,
                    cached: true
                });
            }
            return res.status(409).json({ error: "Interview evaluation is already in progress" });
        }
        lockAcquired = true;

        const storedQuestions = lockedInterview.questions || [];
        const blueprints = lockedInterview.questionBlueprints || [];
        const answers = storedQuestions.map((_, idx) => {
            const raw = responses[idx]?.answer;
            return typeof raw === "string" ? raw.slice(0, 12000) : "";
        });

        // Always grade against server-stored role, questions, and rubrics
        const qaPairs = storedQuestions.map((qText, idx) => {
            const matchedBlueprint = blueprints[idx] || {};
            return {
                question: qText,
                answer: answers[idx],
                category: matchedBlueprint.category || "CS Fundamentals",
                difficulty: matchedBlueprint.difficulty || lockedInterview.difficulty || "Medium",
                gradingRubric: matchedBlueprint.gradingRubric || null
            };
        });

        const gradeResp = await axios.post(`${FASTAPI_URL}/grade-interview`, {
            role: lockedInterview.role || "SDE",
            company: lockedInterview.company || "General",
            experience: lockedInterview.experience || "0-1 Years",
            difficulty: lockedInterview.difficulty || "Medium",
            qaPairs
        }, {
            headers: { "X-Engine-Secret": ENGINE_SECRET },
            timeout: 65000
        });

        const structuredReport = gradeResp.data;
        const fullFeedback = formatChecklistReportAsMarkdown(structuredReport);

        await Interview.findOneAndUpdate(
            { _id: interviewId, userId },
            {
                answers,
                overallFeedback: fullFeedback,
                evaluationReport: structuredReport,
                gradingInProgress: false
            },
            { returnDocument: "after" }
        );

        res.json({
            overallFeedback: fullFeedback,
            evaluationReport: structuredReport
        });

    } catch (error) {
        if (lockAcquired) {
            await Interview.updateOne(
                { _id: interviewId, userId },
                { $set: { gradingInProgress: false } }
            ).catch(() => {});
        }
        console.error("Evaluation error:", error.message);
        const status = error.response?.status;
        const isClientErr = status >= 400 && status < 500;
        const detail = isClientErr ? error.response?.data?.detail : null;
        res.status(isClientErr ? status : 500).json({
            error: detail || "Interview evaluation failed. Ensure FastAPI engine is running."
        });
    }
};

const retakeInterview = async (req, res) => {
    const userId = req.user.userId;
    const { originalInterviewId } = req.body || {};

    if (!mongoose.isValidObjectId(originalInterviewId)) {
        return res.status(400).json({ error: "Invalid originalInterviewId" });
    }

    let creditsDeducted = false;
    try {
        const oldInterview = await Interview.findOne({ _id: originalInterviewId, userId });
        if (!oldInterview) {
            return res.status(404).json({ error: "Original interview not found or unauthorized" });
        }

        const creditResult = await creditService.consumeInterviewCredits(userId);
        if (!creditResult.success) {
            return res.status(403).json({ error: creditResult.message });
        }
        creditsDeducted = true;

        const newInterview = await Interview.create({
            userId,
            role: oldInterview.role,
            difficulty: oldInterview.difficulty,
            experience: oldInterview.experience,
            company: oldInterview.company,
            questions: oldInterview.questions,
            questionBlueprints: oldInterview.questionBlueprints || []
        });

        res.json({
            questions: newInterview.questions,
            questionBlueprints: (newInterview.questionBlueprints || []).map(stripSensitiveBlueprint),
            interviewId: newInterview._id,
            credits: creditResult.credits,
            role: newInterview.role,
            company: newInterview.company,
            experience: newInterview.experience,
            difficulty: newInterview.difficulty
        });
    } catch (error) {
        console.error(error);
        if (creditsDeducted) {
            await creditService.refundCredits(userId);
        }
        res.status(500).json({ error: "Failed to setup retake" });
    }
};

module.exports = {
    getBankStats,
    generateQuestions,
    getHistory,
    getInterviewById,
    evaluateInterview,
    retakeInterview
};