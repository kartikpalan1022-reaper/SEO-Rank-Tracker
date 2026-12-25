import KeywordTracking from "../models/keywordTrackerModel.js";
import User from "../models/userModel.js";
import { keywordTracking } from "../services/keywordTrackingService.js";
import { assertPublicUrl } from "../utils/urlSafety.js";
import { limitsFor } from "../config/plans.js";

const CHECK_STALE_MS = 10 * 60 * 1000;

function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
}

async function targetFromUrl(rawUrl) {
    const url = await assertPublicUrl(rawUrl);
    const domain = url.hostname.replace(/^www\./, "").toLowerCase();
    return { url: url.href, domain };
}

// Add keyword to track
export const addKeyword = async (req, res) => {
    try {
        const { keyword, country, language, device } = req.body;

        let target;
        try {
            target = await targetFromUrl(req.body.url);
        } catch (error) {
            return res.status(400).json({ success: false, message: error.message });
        }

        const user = await User.findById(req.userId).select("plan");
        if (!user) return res.status(404).json({ success: false, message: "User not found" });

        const cleanKeyword = keyword.toLowerCase().trim();
        const existing = await KeywordTracking.findOne({
            userId: req.userId,
            keyword: cleanKeyword,
            domain: target.domain,
        });
        if (existing) {
            return res.status(400).json({ success: false, message: "Already Tracking this keyword for this domain" });
        }

        const count = await KeywordTracking.countDocuments({ userId: req.userId });
        const limits = limitsFor(user);
        if (count >= limits.trackedKeywords) {
            return res.status(429).json({
                success: false,
                message: `You reached the limit of ${limits.trackedKeywords} tracked keywords. Upgrade to Pro for more.`,
            });
        }

        const tracking = await KeywordTracking.create({
            userId: req.userId,
            keyword: cleanKeyword,
            url: target.url,
            domain: target.domain,
            country,
            language,
            device,
            status: "checking",
        });

        // Wait for the first check so serverless hosts do not stop it.
        await keywordTracking(tracking);

        res.status(201).json({ success: true, message: "Keyword Tracking started...", tracking });
    } catch (error) {
        console.error("Add keyword error:", error.message);
        if (error.code === 11000) return res.status(400).json({ success: false, message: "Already tracking this keyword" });
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// Add many keywords for one URL.
export const bulkAddKeywords = async (req, res) => {
    try {
        const { keywords, country, language, device } = req.body;

        let target;
        try {
            target = await targetFromUrl(req.body.url);
        } catch (error) {
            return res.status(400).json({ success: false, message: error.message });
        }

        const user = await User.findById(req.userId).select("plan");
        if (!user) return res.status(404).json({ success: false, message: "User not found" });
        const limits = limitsFor(user);

        if (keywords.length > limits.bulkImport) {
            return res.status(400).json({
                success: false,
                message: `Your plan allows up to ${limits.bulkImport} keywords per import.`,
            });
        }

        // Remove duplicates inside the request and drop keywords that are already tracked.
        const unique = [...new Set(keywords.map((k) => k.toLowerCase().trim()).filter(Boolean))];
        const existing = await KeywordTracking.find({
            userId: req.userId,
            domain: target.domain,
            keyword: { $in: unique },
        }).select("keyword");
        const existingSet = new Set(existing.map((e) => e.keyword));
        const fresh = unique.filter((k) => !existingSet.has(k));

        const currentCount = await KeywordTracking.countDocuments({ userId: req.userId });
        const room = Math.max(0, limits.trackedKeywords - currentCount);
        const toCreate = fresh.slice(0, room);

        if (toCreate.length === 0) {
            return res.status(400).json({
                success: false,
                message: room === 0 ? "Tracked keyword limit reached. Upgrade to Pro for more." : "All keywords are already tracked",
                skipped: unique.length,
            });
        }

        const created = await KeywordTracking.insertMany(
            toCreate.map((keyword) => ({
                userId: req.userId,
                keyword,
                url: target.url,
                domain: target.domain,
                country,
                language,
                device,
                status: "pending",
            }))
        );

        // Check keywords one by one. Stop early so the request fits serverless limits;
        // the daily cron picks up the rest (status "pending").
        const started = Date.now();
        let checked = 0;
        for (const tracking of created) {
            if (Date.now() - started > 40000) break;
            tracking.status = "checking";
            await tracking.save();
            await keywordTracking(tracking);
            checked++;
            if (checked < created.length) await sleep(500);
        }

        const trackings = await KeywordTracking.find({ _id: { $in: created.map((c) => c._id) } }).select("-rankHistory");

        res.status(201).json({
            success: true,
            message: `Started tracking ${created.length} keyword(s). ${checked} checked now, the rest at the next daily run.`,
            added: created.length,
            checked,
            skipped: unique.length - created.length + (unique.length - fresh.length),
            trackings,
        });
    } catch (error) {
        console.error("Bulk add error:", error.message);
        if (error.code === 11000) {
            return res.status(400).json({ success: false, message: "Some keywords are already tracked. Reload and try again." });
        }
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// Get all tracked keywords for user
export const getKeywords = async (req, res) => {
    try {
        const keywords = await KeywordTracking.find({ userId: req.userId })
            .sort({ createdAt: -1 })
            .select("-rankHistory");
        res.json({ success: true, keywords });
    } catch (error) {
        console.error("Get keywords error:", error.message);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// Get single keyword with full history
export const getKeyword = async (req, res) => {
    try {
        const tracking = await KeywordTracking.findOne({ _id: req.params.id, userId: req.userId });
        if (!tracking) return res.status(404).json({ success: false, message: "Keyword tracking not found" });
        res.json({ success: true, tracking });
    } catch (error) {
        console.error("Get keyword error:", error.message);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// Manually refresh a keyword ranking
export const refreshKeyword = async (req, res) => {
    try {
        const tracking = await KeywordTracking.findOne({ _id: req.params.id, userId: req.userId });
        if (!tracking) return res.status(404).json({ success: false, message: "Keyword tracking not found" });

        const isRunning = tracking.status === "checking" && Date.now() - new Date(tracking.updatedAt).getTime() < CHECK_STALE_MS;
        if (isRunning) {
            return res.status(409).json({ success: false, message: "A rank check is already running for this keyword" });
        }

        tracking.status = "checking";
        await tracking.save();

        // Wait for the check so serverless hosts do not stop it.
        await keywordTracking(tracking);

        res.json({ success: true, message: "Rank check finished", tracking });
    } catch (error) {
        console.error("Refresh keyword error:", error.message);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// Delete keyword tracking
export const deleteKeyword = async (req, res) => {
    try {
        const tracking = await KeywordTracking.findOneAndDelete({ _id: req.params.id, userId: req.userId });
        if (!tracking) return res.status(404).json({ success: false, message: "Keyword tracking not found" });
        res.json({ success: true, message: "Keyword tracking deleted" });
    } catch (error) {
        console.error("Delete keyword error:", error.message);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// Toggle tracking active/inactive
export const toggleKeyword = async (req, res) => {
    try {
        const tracking = await KeywordTracking.findOne({ _id: req.params.id, userId: req.userId });
        if (!tracking) return res.status(404).json({ success: false, message: "Keyword tracking not found" });

        tracking.active = !tracking.active;
        await tracking.save();
        res.json({ success: true, tracking });
    } catch (error) {
        console.error("Toggle tracking error:", error.message);
        res.status(500).json({ success: false, message: "Server error" });
    }
};
