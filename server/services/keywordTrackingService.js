import { rankTracker } from "./rankTrackerService.js";
import User from "../models/userModel.js";
import { sendRankDropAlert } from "./alertService.js";

function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
}

export async function keywordTracking(tracking) {
    try {
        let result;
        for (let attempt = 1; attempt <= 2; attempt++) {
            result = await rankTracker(tracking.keyword, tracking.domain, {
                country: tracking.country,
                language: tracking.language,
                device: tracking.device,
            });
            if (result.success) break;
            if (attempt < 2) await sleep(3000);
        }

        // A failed request must not erase the last good position.
        if (!result || !result.success) {
            tracking.status = "failed";
            tracking.lastError = result?.error || "Rank check failed";
            tracking.lastChecked = new Date();
            await tracking.save();
            return result || { success: false, error: "Rank check failed" };
        }

        const previousPosition = tracking.currentPosition;
        const newPosition = result.data.position;
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        tracking.currentPosition = newPosition;
        tracking.currentPage = result.data.page;
        tracking.competitors = result.data.competitors;
        tracking.lastChecked = new Date();
        tracking.lastError = "";
        tracking.status = "completed";

        tracking.positionChange = previousPosition && newPosition ? previousPosition - newPosition : 0;
        if (newPosition && (!tracking.bestPosition || newPosition < tracking.bestPosition)) {
            tracking.bestPosition = newPosition;
        }

        const historyEntry = {
            date: today,
            position: newPosition,
            page: result.data.page,
            title: result.data.title,
            snippet: result.data.snippet,
        };
        if (!tracking.rankHistory) tracking.rankHistory = [];
        const idx = tracking.rankHistory.findIndex((h) => h.date.toDateString() === today.toDateString());
        if (idx >= 0) tracking.rankHistory[idx] = historyEntry;
        else tracking.rankHistory.push(historyEntry);

        await tracking.save();

        // Alert the user when the rank dropped by at least their threshold.
        if (previousPosition && newPosition && newPosition > previousPosition) {
            try {
                const user = await User.findById(tracking.userId);
                if (user) await sendRankDropAlert(user, tracking, previousPosition, newPosition);
            } catch (alertError) {
                console.error("Alert lookup error:", alertError.message);
            }
        }

        return result;
    } catch (err) {
        console.error("Rank update error:", err.message);
        tracking.status = "failed";
        tracking.lastError = err.message;
        tracking.lastChecked = new Date();
        await tracking.save().catch(() => {});
        return { success: false, error: err.message };
    }
}
