import crypto from "node:crypto";
import analysisModel from "../models/analysisModel.js";
import User from "../models/userModel.js";
import { analyzeSeoData } from "../services/geminiService.js";
import { scrapeUrl } from "../services/scraperService.js";
import { fetchPageSpeed } from "../services/pageSpeedService.js";
import { assertPublicUrl } from "../utils/urlSafety.js";
import { analysisQuotaError, consumeAnalysisQuota } from "../services/usageService.js";

// Analyze a URL. The work runs inside this request so serverless hosts do not kill it.
export const analyzeUrl = async (req, res) => {
    try {
        let validUrl;
        try {
            validUrl = await assertPublicUrl(req.body.url);
        } catch (error) {
            return res.status(400).json({ success: false, message: error.message });
        }

        const user = await User.findById(req.userId);
        if (!user) return res.status(404).json({ success: false, message: "User not found" });

        const quotaError = analysisQuotaError(user);
        if (quotaError) return res.status(429).json({ success: false, message: quotaError });

        const analysis = await analysisModel.create({
            userId: req.userId,
            url: validUrl.href,
            status: "processing",
        });
        await consumeAnalysisQuota(user);

        try {
            const scrapeResult = await scrapeUrl(validUrl.href);
            if (!scrapeResult.success) {
                analysis.status = "failed";
                analysis.errorMessage = scrapeResult.error || "The page could not be loaded";
                await analysis.save();
                return res.json({
                    success: true,
                    message: "Analysis failed",
                    analysisId: analysis._id,
                    status: "failed",
                });
            }

            const pageSpeed = await fetchPageSpeed(validUrl.href);

            const aiResult = await analyzeSeoData({ ...scrapeResult.data, pageSpeed });
            if (!aiResult.success) {
                analysis.status = "failed";
                analysis.errorMessage = "The AI model could not analyze the page";
                await analysis.save();
                return res.json({
                    success: true,
                    message: "Analysis failed",
                    analysisId: analysis._id,
                    status: "failed",
                });
            }

            const categories = { ...(aiResult.data.categories || {}) };
            if (pageSpeed) {
                if (typeof pageSpeed.performance === "number") categories.performance = pageSpeed.performance;
                if (typeof pageSpeed.accessibility === "number") categories.accessibility = pageSpeed.accessibility;
                if (typeof pageSpeed.bestPractices === "number") categories.bestPractices = pageSpeed.bestPractices;
                analysis.labMetrics = pageSpeed.metrics;
            }

            analysis.overallScore = aiResult.data.overallScore || 0;
            analysis.categories = categories;
            analysis.metaData = scrapeResult.data.metaData || {};
            analysis.headings = scrapeResult.data.headings || {};
            analysis.links = scrapeResult.data.links || {};
            analysis.images = scrapeResult.data.images || {};
            analysis.keywords = aiResult.data.keywords || [];
            analysis.issues = aiResult.data.issues || [];
            analysis.loadTime = scrapeResult.data.loadTime || 0;
            analysis.pageSize = scrapeResult.data.pageSize || 0;
            analysis.wordCount = scrapeResult.data.wordCount || 0;
            analysis.status = "completed";
            analysis.errorMessage = "";
            await analysis.save();

            return res.json({
                success: true,
                message: "Analysis completed",
                analysisId: analysis._id,
                status: analysis.status,
            });
        } catch (workError) {
            console.error("Analysis work error:", workError.message);
            try {
                analysis.status = "failed";
                analysis.errorMessage = "Analysis failed";
                await analysis.save();
            } catch (saveError) {
                console.error("Failed to save failed status:", saveError.message);
            }
            return res.json({
                success: true,
                message: "Analysis failed",
                analysisId: analysis._id,
                status: "failed",
            });
        }
    } catch (error) {
        console.error("Analyze URL error:", error.message);
        if (!res.headersSent) {
            res.status(500).json({ success: false, message: "Server Error" });
        }
    }
};

// Get analysis by ID
export const getAnalysis = async (req, res) => {
    try {
        const analysis = await analysisModel.findOne({ _id: req.params.id, userId: req.userId }).select("-shareToken");
        if (!analysis) return res.status(404).json({ success: false, message: "Analysis not found" });

        res.json({ success: true, analysis });
    } catch (error) {
        console.error("Get analysis error:", error.message);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// Get all analyses for user
export const getAnalyses = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 10));
        const skip = (page - 1) * limit;

        const analyses = await analysisModel
            .find({ userId: req.userId })
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .select("-issues -keywords -shareToken");

        const total = await analysisModel.countDocuments({ userId: req.userId });

        res.json({
            success: true,
            analyses,
            pagination: { page, limit, total, pages: Math.ceil(total / limit) },
        });
    } catch (error) {
        console.error("Get analyses error:", error.message);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// Delete analysis
export const deleteAnalysis = async (req, res) => {
    try {
        const deleted = await analysisModel.findOneAndDelete({ _id: req.params.id, userId: req.userId });
        if (!deleted) return res.status(404).json({ success: false, message: "Analysis not found" });
        res.json({ success: true, message: "Analysis Deleted" });
    } catch (error) {
        console.error("Delete analysis error:", error.message);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// Create (or reuse) a public read-only share token for a completed report
export const createShareLink = async (req, res) => {
    try {
        const analysis = await analysisModel.findOne({ _id: req.params.id, userId: req.userId });
        if (!analysis) return res.status(404).json({ success: false, message: "Analysis not found" });
        if (analysis.status !== "completed") {
            return res.status(400).json({ success: false, message: "Only completed reports can be shared" });
        }
        if (!analysis.shareToken) {
            analysis.shareToken = crypto.randomBytes(16).toString("hex");
            await analysis.save();
        }
        res.json({ success: true, token: analysis.shareToken });
    } catch (error) {
        console.error("Create share link error:", error.message);
        res.status(500).json({ success: false, message: "Server error" });
    }
};
