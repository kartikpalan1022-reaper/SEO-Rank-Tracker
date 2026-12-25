import User from "../models/userModel.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

const COOKIE_NAME = "token";
const TOKEN_TTL = "1d";

function cookieOptions() {
    const isProd = process.env.NODE_ENV === "production";
    return {
        httpOnly: true,
        secure: isProd,
        // The frontend and backend can be on different domains (for example two Vercel projects).
        sameSite: isProd ? "none" : "lax",
        maxAge: 24 * 60 * 60 * 1000,
        path: "/",
    };
}

function generateToken(id) {
    return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: TOKEN_TTL });
}

// Never send the password hash or secrets to the client.
export function toSafeUser(user) {
    return {
        _id: user._id,
        name: user.name,
        email: user.email,
        plan: user.plan,
        analysisCount: user.analysisCount,
        lastAnalysisDate: user.lastAnalysisDate,
        slackAlertsEnabled: Boolean(user.slackWebhookUrl),
        alertThreshold: user.alertThreshold,
        createdAt: user.createdAt,
    };
}

// Register User
export const register = async (req, res) => {
    try {
        const { name, email, password } = req.body;

        const existingUser = await User.findOne({ email });
        if (existingUser) return res.status(400).json({ success: false, message: "User Already Exists" });

        const hashedPassword = await bcrypt.hash(password, 12);
        const user = await User.create({ name, email, password: hashedPassword });

        const token = generateToken(user._id);
        res.cookie(COOKIE_NAME, token, cookieOptions());
        res.status(201).json({ success: true, token, user: toSafeUser(user) });
    } catch (error) {
        console.error("Register Error : ", error.message);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

// Login User
export const login = async (req, res) => {
    try {
        const { email, password } = req.body;

        const user = await User.findOne({ email });
        if (!user) return res.status(400).json({ success: false, message: "Invalid Credentials" });

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(400).json({ success: false, message: "Invalid Credentials" });
        }

        const token = generateToken(user._id);
        res.cookie(COOKIE_NAME, token, cookieOptions());
        res.status(200).json({ success: true, token, user: toSafeUser(user) });
    } catch (error) {
        console.error("Login Error : ", error.message);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

// Logout clears the auth cookie
export const logout = async (req, res) => {
    const { maxAge, ...opts } = cookieOptions();
    res.clearCookie(COOKIE_NAME, opts);
    res.json({ success: true, message: "Logged out" });
};

// Get Current User
export const getUser = async (req, res) => {
    try {
        const user = await User.findById(req.userId).select("-password");
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }
        res.json({ success: true, successLegacy: true, status: true, user: toSafeUser(user) });
    } catch (error) {
        console.error("Get User Error : ", error.message);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

// Update alert settings (Slack webhook + drop threshold)
export const updateSettings = async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user) return res.status(404).json({ success: false, message: "User not found" });

        const { slackWebhookUrl, alertsEnabled, alertThreshold } = req.body;

        if (slackWebhookUrl === "") {
            user.slackWebhookUrl = "";
        } else if (typeof slackWebhookUrl === "string" && slackWebhookUrl.length > 0) {
            user.slackWebhookUrl = slackWebhookUrl;
        }
        if (typeof alertsEnabled === "boolean") {
            if (alertsEnabled && !user.slackWebhookUrl) {
                return res.status(400).json({ success: false, message: "Add a Slack webhook URL first" });
            }
            if (!alertsEnabled) user.slackWebhookUrl = "";
        }
        if (typeof alertThreshold === "number") {
            user.alertThreshold = alertThreshold;
        }

        await user.save();
        res.json({ success: true, user: toSafeUser(user) });
    } catch (error) {
        console.error("Update settings error:", error.message);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};
