const User = require("../models/User");

const adminMiddleware = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ error: "Unauthorized" });
        }

        const user = await User.findById(userId).select("role");
        if (!user || user.role !== "admin") {
            return res.status(403).json({ error: "Forbidden: Admin access required" });
        }

        next();
    } catch (error) {
        console.error("Admin auth error:", error);
        res.status(500).json({ error: "Failed to verify admin privileges" });
    }
};

module.exports = adminMiddleware;