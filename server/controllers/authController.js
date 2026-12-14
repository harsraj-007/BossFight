const crypto = require("crypto");
const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { JWT_SECRET } = require("../config/env");
const { recordTransaction } = require("../services/creditService");
const {
    isEmailConfigured,
    sendVerificationEmail,
    sendPasswordResetEmail,
} = require("../services/emailService");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_TTL_MS = 15 * 60 * 1000;

const hashToken = (rawToken) =>
    crypto.createHash("sha256").update(rawToken).digest("hex");

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const findUserByEmailInsensitive = async (cleanEmail) => {
    const exact = await User.findOne({ email: cleanEmail });
    if (exact) return exact;
    return User.findOne({ email: new RegExp(`^${escapeRegex(cleanEmail)}$`, "i") });
};

const createVerificationPair = () => {
    const rawToken = crypto.randomBytes(32).toString("hex");
    return {
        rawToken,
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
    };
};

const signup = async (req, res) => {
    try {
        const { name, email, password } = req.body || {};

        if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string") {
            return res.status(400).json({ error: "Valid name, email, and password are required" });
        }

        const cleanName = name.trim();
        const cleanEmail = email.trim().toLowerCase();

        if (!cleanName || cleanName.length > 80) {
            return res.status(400).json({ error: "Name must be between 1 and 80 characters" });
        }
        if (!EMAIL_REGEX.test(cleanEmail) || cleanEmail.length > 254) {
            return res.status(400).json({ error: "Please provide a valid email address" });
        }
        if (password.length < 8 || password.length > 128) {
            return res.status(400).json({ error: "Password must be between 8 and 128 characters" });
        }

        const existingUser = await findUserByEmailInsensitive(cleanEmail);
        if (existingUser) {
            return res.status(400).json({ error: "User already exists" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const { rawToken, tokenHash, expiresAt } = createVerificationPair();

        const createdUser = await User.create({
            name: cleanName,
            email: cleanEmail,
            password: hashedPassword,
            isVerified: false,
            verificationTokenHash: tokenHash,
            verificationExpiresAt: expiresAt,
        });

        await recordTransaction({
            userId: createdUser._id,
            amount: createdUser.credits,
            type: "signup_bonus",
            description: "Welcome starter credits (+30)",
        }).catch(() => {});

        const mailResult = await sendVerificationEmail({
            to: cleanEmail,
            name: cleanName,
            token: rawToken,
        });

        res.status(201).json({
            message: mailResult.sent
                ? "Account created! Please check your email to verify your account before logging in."
                : "Account created, but email delivery is not configured yet (set BREVO_API_KEY and EMAIL_FROM in server/.env).",
            requiresVerification: true,
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Signup failed" });
    }
};

const login = async (req, res) => {
    try {
        const { email, password } = req.body || {};

        if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
            return res.status(400).json({ error: "Email and password are required" });
        }

        const cleanEmail = email.trim().toLowerCase();
        const user = await findUserByEmailInsensitive(cleanEmail);
        if (!user) {
            return res.status(401).json({ error: "Invalid credentials" });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ error: "Invalid credentials" });
        }

        if (user.isVerified === false) {
            return res.status(403).json({
                error: "Please verify your email address before entering the arena.",
                requiresVerification: true,
            });
        }

        const token = jwt.sign(
            { userId: user._id },
            JWT_SECRET,
            { expiresIn: "7d" }
        );

        res.json({ token });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Login failed" });
    }
};

const verifyEmail = async (req, res) => {
    try {
        const rawToken = req.body?.token || req.query?.token;
        if (typeof rawToken !== "string" || !rawToken.trim()) {
            return res.status(400).json({ error: "Verification token is required" });
        }

        const tokenHash = hashToken(rawToken.trim());
        const user = await User.findOne({
            verificationTokenHash: tokenHash,
            verificationExpiresAt: { $gt: new Date() },
        });

        if (!user) {
            return res.status(400).json({ error: "Verification link is invalid or expired" });
        }

        user.isVerified = true;
        user.verificationTokenHash = null;
        user.verificationExpiresAt = null;
        await user.save();

        res.json({ message: "Email verified successfully! You can now log in." });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Email verification failed" });
    }
};

const resendVerification = async (req, res) => {
    try {
        const { email } = req.body || {};
        if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim().toLowerCase())) {
            return res.status(400).json({ error: "Please provide a valid email address" });
        }

        const cleanEmail = email.trim().toLowerCase();
        const user = await findUserByEmailInsensitive(cleanEmail);

        if (!user || user.isVerified !== false) {
            return res.json({
                message: "If an unverified account matches that email, a new verification link has been sent.",
            });
        }

        const { rawToken, tokenHash, expiresAt } = createVerificationPair();
        user.verificationTokenHash = tokenHash;
        user.verificationExpiresAt = expiresAt;
        await user.save();

        await sendVerificationEmail({
            to: cleanEmail,
            name: user.name,
            token: rawToken,
        });

        res.json({
            message: isEmailConfigured()
                ? "A fresh verification link has been sent to your email."
                : "Email delivery is not configured yet (set BREVO_API_KEY and EMAIL_FROM in server/.env).",
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to resend verification email" });
    }
};

const forgotPassword = async (req, res) => {
    try {
        const { email } = req.body || {};
        if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim().toLowerCase())) {
            return res.status(400).json({ error: "Please provide a valid email address" });
        }

        const cleanEmail = email.trim().toLowerCase();
        const user = await findUserByEmailInsensitive(cleanEmail);

        if (user) {
            const { rawToken, tokenHash, expiresAt } = createVerificationPair();
            user.resetTokenHash = tokenHash;
            user.resetExpiresAt = expiresAt;
            await user.save();

            await sendPasswordResetEmail({
                to: cleanEmail,
                name: user.name,
                token: rawToken,
            });
        }

        res.json({
            message: "If an account exists for that email, a password reset link has been sent.",
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to process password reset" });
    }
};

const resetPassword = async (req, res) => {
    try {
        const { token, password } = req.body || {};
        if (typeof token !== "string" || !token.trim()) {
            return res.status(400).json({ error: "Reset token is required" });
        }
        if (typeof password !== "string" || password.length < 8 || password.length > 128) {
            return res.status(400).json({ error: "Password must be between 8 and 128 characters" });
        }

        const tokenHash = hashToken(token.trim());
        const user = await User.findOne({
            resetTokenHash: tokenHash,
            resetExpiresAt: { $gt: new Date() },
        });

        if (!user) {
            return res.status(400).json({ error: "Password reset link is invalid or expired" });
        }

        user.password = await bcrypt.hash(password, 10);
        user.resetTokenHash = null;
        user.resetExpiresAt = null;
        // Resetting password via email link also proves mailbox ownership
        user.isVerified = true;
        await user.save();

        res.json({ message: "Passcode updated successfully. You can now log in." });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to reset password" });
    }
};

module.exports = {
    signup,
    login,
    verifyEmail,
    resendVerification,
    forgotPassword,
    resetPassword,
};
