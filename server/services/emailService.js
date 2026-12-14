const axios = require("axios");
const {
    BREVO_API_KEY,
    EMAIL_FROM,
    EMAIL_FROM_NAME,
    CLIENT_URL,
} = require("../config/env");

const isEmailConfigured = () => Boolean(BREVO_API_KEY && EMAIL_FROM);

const escapeHtml = (value) =>
    String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

const renderEmailLayout = ({ title, titleColor = "#fbbf24", bodyHtml, footerText }) => `
    <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:24px;background:#0d1018;color:#f3f5fa;border-radius:8px;border:1px solid #1e2638;">
        <h2 style="color:${titleColor};margin-top:0;">${title}</h2>
        ${bodyHtml}
        ${footerText ? `<p style="font-size:12px;color:#8b96ad;">${footerText}</p>` : ""}
    </div>
`;

const sendEmail = async ({ to, subject, html, text }) => {
    if (!isEmailConfigured()) {
        console.warn(`[EMAIL] Set BREVO_API_KEY and EMAIL_FROM in server/.env to deliver "${subject}" to ${to}.`);
        return { sent: false, configured: false };
    }

    try {
        await axios.post(
            "https://api.brevo.com/v3/smtp/email",
            {
                sender: { name: EMAIL_FROM_NAME, email: EMAIL_FROM },
                to: [{ email: to }],
                subject,
                htmlContent: html,
                textContent: text,
            },
            {
                headers: {
                    "api-key": BREVO_API_KEY,
                    "Content-Type": "application/json",
                },
                timeout: 10000,
            }
        );
        return { sent: true, configured: true };
    } catch (error) {
        const detail = error.response?.data?.message || error.message;
        console.error("[EMAIL BREVO ERROR]", detail);
        return { sent: false, configured: true, error: detail };
    }
};

const sendVerificationEmail = async ({ to, name, token }) => {
    const verifyUrl = `${CLIENT_URL}/verify-email?token=${encodeURIComponent(token)}`;
    const safeName = escapeHtml(name);

    return sendEmail({
        to,
        subject: "Verify your BossFight Arena account",
        text: `Welcome to BossFight, ${name}!\n\nVerify your email within 15 minutes:\n${verifyUrl}`,
        html: renderEmailLayout({
            title: "BOSSFIGHT ARENA",
            bodyHtml: `
                <p>Welcome, <strong>${safeName}</strong>! Verify your email to unlock your <strong>30 starter credits</strong> and enter the arena.</p>
                <p style="margin:24px 0;">
                    <a href="${verifyUrl}" style="background:#f59e0b;color:#090a0f;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:700;">Verify Email Address</a>
                </p>
            `,
            footerText: "This link expires in 15 minutes. If you didn't sign up, ignore this email.",
        }),
    });
};

const sendPasswordResetEmail = async ({ to, name, token }) => {
    const resetUrl = `${CLIENT_URL}/reset-password?token=${encodeURIComponent(token)}`;
    const safeName = escapeHtml(name);

    return sendEmail({
        to,
        subject: "Reset your BossFight passcode",
        text: `Hi ${name},\n\nReset your BossFight passcode within 15 minutes:\n${resetUrl}`,
        html: renderEmailLayout({
            title: "PASSCODE RESET",
            bodyHtml: `
                <p>Hi <strong>${safeName}</strong>, click below to choose a new passcode for your BossFight account.</p>
                <p style="margin:24px 0;">
                    <a href="${resetUrl}" style="background:#f59e0b;color:#090a0f;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:700;">Reset Passcode</a>
                </p>
            `,
            footerText: "This link expires in 15 minutes.",
        }),
    });
};

const sendPaymentReceiptEmail = async ({ to, name, creditsAdded, packName, amountInr, paymentId }) => {
    const safeName = escapeHtml(name);
    const safePack = escapeHtml(packName);
    const safePaymentId = escapeHtml(paymentId);

    return sendEmail({
        to,
        subject: `BossFight Receipt: +${creditsAdded} Credits Added`,
        text: `Hi ${name},\n\nYour ${packName} purchase (INR ${amountInr}) succeeded! +${creditsAdded} credits added.\nPayment Ref: ${paymentId}`,
        html: renderEmailLayout({
            title: "CREDITS RECHARGED",
            titleColor: "#a3e635",
            bodyHtml: `
                <p>Hi <strong>${safeName}</strong>, your <strong>${safePack}</strong> purchase is complete.</p>
                <ul>
                    <li><strong>Credits Added:</strong> +${Number(creditsAdded)}</li>
                    <li><strong>Amount Paid:</strong> INR ${Number(amountInr)}</li>
                    <li><strong>Payment Ref:</strong> ${safePaymentId}</li>
                </ul>
            `,
        }),
    });
};

module.exports = {
    isEmailConfigured,
    sendVerificationEmail,
    sendPasswordResetEmail,
    sendPaymentReceiptEmail,
};
