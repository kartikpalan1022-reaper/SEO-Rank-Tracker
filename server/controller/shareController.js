import analysisModel from "../models/analysisModel.js";

// Public, read-only report by share token
export const getSharedAnalysis = async (req, res) => {
    try {
        const analysis = await analysisModel
            .findOne({ shareToken: req.params.token, status: "completed" })
            .select("-userId -shareToken");
        if (!analysis) return res.status(404).json({ success: false, message: "Shared report not found" });
        res.json({ success: true, analysis });
    } catch (error) {
        console.error("Get shared analysis error:", error.message);
        res.status(500).json({ success: false, message: "Server error" });
    }
};
