const requireEnv = (name) => {
    const val = (process.env[name] || "").trim();
    if (!val) {
        throw new Error(`FATAL: Missing required environment variable ${name}`);
    }
    return val;
};

module.exports = {
    JWT_SECRET: requireEnv("JWT_SECRET"),
    ENGINE_SECRET: requireEnv("ENGINE_SECRET"),
    MONGO_URI: requireEnv("MONGO_URI"),
    FASTAPI_URL: (process.env.FASTAPI_URL || process.env.AI_ENGINE_URL || "http://127.0.0.1:8000")
        .trim()
        .replace(/\/+$/, ""),
    CLIENT_URL: (process.env.CLIENT_URL || "http://localhost:5173").split(",")[0].trim().replace(/\/+$/, ""),
    BREVO_API_KEY: (process.env.BREVO_API_KEY || "").trim(),
    EMAIL_FROM: (process.env.EMAIL_FROM || "").trim(),
    EMAIL_FROM_NAME: (process.env.EMAIL_FROM_NAME || "BossFight Arena").trim(),
    RAZORPAY_KEY_ID: (process.env.RAZORPAY_KEY_ID || "").trim(),
    RAZORPAY_KEY_SECRET: (process.env.RAZORPAY_KEY_SECRET || "").trim(),
    RAZORPAY_WEBHOOK_SECRET: (process.env.RAZORPAY_WEBHOOK_SECRET || "").trim(),
};
