const axios = require("axios");
const FormData = require("form-data");
const Interview = require("../models/Interview");
const creditService = require("../services/creditService");

const FASTAPI_URL = process.env.FASTAPI_URL || "http://127.0.0.1:8000";
const ENGINE_SECRET = process.env.ENGINE_SECRET || "bossfight_internal_secret";

// Strip rubrics, answer tokens, and internal scores before sending to browser
function stripSensitiveBlueprint(bp) {
    if (!bp) return bp;
    const { gradingRubric, techTokens, metrics, ...safeFields } = bp;
    return {
        ...safeFields,
        keypointCount: gradingRubric?.expectedKeypoints?.length || 0,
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

    const creditResult = await creditService.consumeInterviewCredits(userId);
    if (!creditResult.success) {
        return res.status(403).json({ error: creditResult.message });
    }

    try {
        const {
            role = "SDE",
            difficulty = "Medium",
            experience = "0-1 Years",
            company = "General",
            jobDescription = "",
            resumeText = "",
            focusCategories = "[]"
        } = req.body;

        const recentInterviews = await Interview.find({ userId })
            .sort({ createdAt: -1 })
            .limit(3)
            .select("questionBlueprints");

        const excludedIds = recentInterviews
            .flatMap(iv => (iv.questionBlueprints || []).map(bp => bp.questionId))
            .filter(id => id && !String(id).startsWith("fallback_"));

        const form = new FormData();
        form.append("role", role);
        form.append("difficulty", difficulty);
        form.append("experience", experience);
        form.append("company", company);
        form.append("jobDescription", jobDescription);
        form.append("resumeText", resumeText);
        form.append("numQuestions", "5");
        form.append("excludedIds", JSON.stringify(excludedIds));
        form.append(
            "focusCategories",
            typeof focusCategories === "string"
                ? focusCategories
                : JSON.stringify(focusCategories)
        );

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
            role,
            difficulty,
            experience,
            company,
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

        const sanitized = interviews.map((iv) => {
            if (iv.evaluationReport) return iv;
            return {
                ...iv,
                questionBlueprints: (iv.questionBlueprints || []).map(stripSensitiveBlueprint),
            };
        });

        res.json(sanitized);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to fetch history" });
    }
};

const getInterviewById = async (req, res) => {
    try {
        const interview = await Interview.findOne({
            _id: req.params.id,
            userId: req.user.userId,
        }).lean();

        if (!interview) {
            return res.status(404).json({ error: "Interview not found" });
        }

        if (!interview.evaluationReport) {
            interview.questionBlueprints = (interview.questionBlueprints || []).map(
                stripSensitiveBlueprint
            );
        }

        res.json(interview);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to fetch interview" });
    }
};

const evaluateInterview = async (req, res) => {
    try {
        const { role, responses = [], interviewId } = req.body;
        const userId = req.user.userId;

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

        const storedQuestions = existingInterview.questions || [];
        const blueprints = existingInterview.questionBlueprints || [];
        const answers = storedQuestions.map((_, idx) => responses[idx]?.answer || "");

        // Always grade against server-stored questions and rubrics
        const qaPairs = storedQuestions.map((qText, idx) => {
            const matchedBlueprint = blueprints[idx] || {};
            return {
                question: qText,
                answer: answers[idx],
                category: matchedBlueprint.category || "CS Fundamentals",
                difficulty: matchedBlueprint.difficulty || existingInterview.difficulty || "Medium",
                gradingRubric: matchedBlueprint.gradingRubric || null
            };
        });

        const gradeResp = await axios.post(`${FASTAPI_URL}/grade-interview`, {
            role: role || existingInterview.role || "SDE",
            company: existingInterview.company || "General",
            experience: existingInterview.experience || "0-1 Years",
            difficulty: existingInterview.difficulty || "Medium",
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
                evaluationReport: structuredReport
            },
            { returnDocument: "after" }
        );

        res.json({
            overallFeedback: fullFeedback,
            evaluationReport: structuredReport
        });

    } catch (error) {
        console.error("Evaluation error:", error.message);
        const detail = error.response?.data?.detail;
        res.status(error.response?.status || 500).json({
            error: detail || "Interview evaluation failed. Ensure FastAPI engine is running."
        });
    }
};

const retakeInterview = async (req, res) => {
    const userId = req.user.userId;
    const { originalInterviewId } = req.body;

    const creditResult = await creditService.consumeInterviewCredits(userId);
    if (!creditResult.success) {
        return res.status(403).json({ error: creditResult.message });
    }

    try {
        const oldInterview = await Interview.findOne({ _id: originalInterviewId, userId });
        if (!oldInterview) throw new Error("Original interview not found or unauthorized");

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
            role: newInterview.role
        });
    } catch (error) {
        console.error(error);
        await creditService.refundCredits(userId);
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