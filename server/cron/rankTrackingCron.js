import cron from "node-cron";
import KeywordTracking from "../models/keywordTrackerModel.js";
import { keywordTracking } from "../services/keywordTrackingService.js";

const CHECK_STALE_MS = 10 * 60 * 1000;

function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
}

// Checks all active keywords. Pending keywords and stale "checking" rows are included.
// Used by the local cron and by the protected /api/cron/rank-tracking route.
export async function runRankTracking({ maxDurationMs = 45000 } = {}) {
    const started = Date.now();
    const all = await KeywordTracking.find({ active: true }).select("+updatedAt");
    const summary = { total: 0, completed: 0, failed: 0, skipped: 0, remaining: 0 };

    for (const tracking of all) {
        if (Date.now() - started > maxDurationMs) {
            summary.remaining++;
            continue;
        }
        const isRunning =
            tracking.status === "checking" && Date.now() - new Date(tracking.updatedAt).getTime() < CHECK_STALE_MS;
        if (isRunning) {
            summary.skipped++;
            continue;
        }

        summary.total++;
        tracking.status = "checking";
        await tracking.save();

        const result = await keywordTracking(tracking);
        if (result?.success) summary.completed++;
        else summary.failed++;

        // Small delay between checks to avoid rate limits.
        await sleep(1000 + Math.random() * 1000);
    }
    return summary;
}

export function startRankTrackingCron() {
    // Serverless hosts do not keep a process alive. Vercel Cron calls the API route instead.
    if (process.env.VERCEL || process.env.DISABLE_CRON === "true") {
        console.log("Local cron disabled (serverless mode). Use the /api/cron/rank-tracking route.");
        return;
    }
    cron.schedule("0 6 * * *", async () => {
        console.log("Starting daily rank tracking...");
        try {
            const summary = await runRankTracking({ maxDurationMs: 30 * 60 * 1000 });
            console.log("[CRON] Rank tracking finished:", JSON.stringify(summary));
        } catch (error) {
            console.error("[CRON] Rank tracking cron error:", error.message);
        }
    });
    console.log("Rank tracking cron job scheduled (daily at 06:00 UTC)");
}
