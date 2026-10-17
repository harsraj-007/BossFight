const Interview = require("../models/Interview");

const creditService = require("../services/creditService");


const { GoogleGenerativeAI } = require("@google/generative-ai");

const genAI = new GoogleGenerativeAI(
    process.env.GEMINI_API_KEY
);

const model = genAI.getGenerativeModel({
    // model: "gemini-2.5-flash"
    // model : "gemini-embedding-1"
    model : "gemini-3.1-flash-lite"

}); 


const generateQuestions = async (req, res) => {
    const userId = req.user.userId;

    // 1. Consume credits BEFORE calling Gemini AI
    const creditResult = await creditService.consumeInterviewCredits(userId);

    if (!creditResult.success) {
        return res.status(403).json({
            error: creditResult.message
        });
    }

    try {
        const { role, difficulty, experience, company } = req.body;

        const prompt = `
            Generate exactly 5 interview questions.

            Role:
            ${role}

            Difficulty:
            ${difficulty}

            Candidate Experience:
            ${experience}

            Target Company:
            ${company}

            Rules:
            - Return exactly 5 questions
            - No numbering
            - No explanations
            - One question per line

            The questions should match the expected interview style of ${company}.
            Adjust the difficulty according to ${difficulty}.
            Adjust the seniority according to ${experience}.

            Include a balanced mix of:
            - HR / Behavioral
            - DSA
            - CS Fundamentals
        `;

        const result = await model.generateContent(prompt);
        const response = await result.response;
        const text = response.text();

        const questions = text
            .split("\n")
            .filter((q) => q.trim() !== "");

        const interview = await Interview.create({
            userId,
            role,
            difficulty,
            experience,
            company,
            questions,
        });

        res.json({
            questions,
            interviewId: interview._id,
            credits: creditResult.credits
        });

    } catch (error) {
        console.log(error);

        // 2. Automatically refund credits if Gemini or DB fails
        await creditService.refundCredits(userId);

        res.status(500).json({
            error: "Something went wrong. Credits have been refunded.",
        });
    }
};

const getHistory = async (req,res) =>{
    try{

        const interviews = await Interview.find({userId: req.user.userId,})
            .sort({createdAt: -1});

        res.json(interviews);

    }

    catch(error){
        console.log(error);

        res.status(500).json({
            error: "Failed to fetch history",
        });

    }
};

const getInterviewById = async (

    req,

    res

) => {

    try {

        const interview =

        await Interview.findOne({

            _id: req.params.id,

            userId:

            req.user.userId,

        });

        if (!interview) {

            return res.status(404)

            .json({

                error:

                "Interview not found"

            });

        }

        res.json(interview);

    }

    catch(error){

        console.log(error);

        res.status(500)

        .json({

            error:

            "Failed to fetch interview"

        });

    }

};


const evaluateAnswer = async (req, res) => {

  try {

    const { question, answer } = req.body;

    const prompt = `
You are an interview evaluator.

Question:
${question}

Candidate Answer:
${answer}

Provide:

Strengths:
Weaknesses:
Suggestions:

Keep response concise.
`;

    const result =
      await model.generateContent(prompt);

    const response = await result.response;

    const feedback = response.text();


    res.json({
      feedback,
    });

  } catch (error) {

    console.log(error);

    res.status(500).json({
      error: "Evaluation failed",
    });
  }
};


const evaluateInterview = async (req, res) => {
  try {
    const { role, responses, interviewId } = req.body;
    const answers = responses.map(item => item.answer);

    let prompt = `You are a senior software engineering interviewer.\nRole: ${role}\nEvaluate this complete interview.\n\n`;
    
    responses.forEach((item, index) => {
      prompt += `Question ${index + 1}:\n${item.question}\nAnswer ${index + 1}:\n${item.answer}\n\n`;
    });

    prompt += `Provide:\n1. Overall Score\n2. Strong Areas\n3. Weak Areas\n4. Technical Assessment\n5. Communication Assessment\n6. Suggestions for Improvement`;

    // 1. Tell the browser to keep the connection open for a stream
    res.setHeader("Content-Type", "text/plain");
    res.setHeader("Transfer-Encoding", "chunked");

    // 2. USE THE STREAM API
    const result = await model.generateContentStream(prompt);
    
    let fullFeedback = "";

    // 3. Send chunks to the frontend the moment Gemini generates them
    for await (const chunk of result.stream) {
      const chunkText = chunk.text();
      fullFeedback += chunkText;
      res.write(chunkText); 
    }
    
    // 4. Close the stream
    res.end();

    // 5. Update MongoDB in the background
    await Interview.findByIdAndUpdate(
      interviewId,
      { answers, overallFeedback: fullFeedback },
      { new: true }
    );

  } catch (error) {
    console.error("Stream error:", error);
    if (!res.headersSent) {
      res.status(500).json({ error: "Interview evaluation failed" });
    } else {
      res.end("\n\n[Error: Connection interrupted]");
    }
  }
};


const retakeInterview = async (req, res) => {
    const userId = req.user.userId;
    const { originalInterviewId } = req.body;

    // 1. Consume credits just like a normal interview
    const creditResult = await creditService.consumeInterviewCredits(userId);
    if (!creditResult.success) {
        return res.status(403).json({ error: creditResult.message });
    }

    try {
        // 2. Fetch the old interview to get the questions
        const oldInterview = await Interview.findById(originalInterviewId);
        if (!oldInterview) throw new Error("Original interview not found");

        // 3. Create a NEW interview record with the EXACT SAME questions
        const newInterview = await Interview.create({
            userId,
            role: oldInterview.role,
            difficulty: oldInterview.difficulty,
            experience: oldInterview.experience,
            company: oldInterview.company,
            questions: oldInterview.questions, // Reusing the database assets!
        });

        // 4. Send the new setup back to the frontend
        res.json({
            questions: newInterview.questions,
            interviewId: newInterview._id,
            credits: creditResult.credits
        });
    } catch (error) {
        console.error(error);
        await creditService.refundCredits(userId); // Safety refund
        res.status(500).json({ error: "Failed to setup retake" });
    }
};



module.exports = {
    generateQuestions,
    getHistory,
    getInterviewById,
    evaluateAnswer,
    evaluateInterview,

    retakeInterview

}


