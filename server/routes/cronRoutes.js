import express from "express";
import { runRankTracking } from "../cron/rankTrackingCron.js";

const cronRouter = express.Router();

function isAuthorizedCron(req) {
    const secret = process.env.CRON_SECRET;
    if (!secret) return false;
    const header = req.headers.authorization || "";
    return header === `Bearer ${secret}` || req.headers["x-cron-secret"] === secret;
}

// Vercel Cron sends GET with "Authorization: Bearer <CRON_SECRET>".
// External schedulers can use POST with the same header or x-cron-secret.
async function handleCron(req, res) {
    if (!isAuthorizedCron(req)) {
        return res.status(401).json({ success: false, message: "Not authorized" });
    }
    try {
        const summary = await runRankTracking();
        res.json({ success: true, ...summary });
    } catch (error) {
        console.error("Cron route error:", error.message);
        res.status(500).json({ success: false, message: "Cron run failed" });
    }
}

cronRouter.get("/rank-tracking", handleCron);
cronRouter.post("/rank-tracking", handleCron);

export default cronRouter;
