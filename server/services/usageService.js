import { limitsFor } from "../config/plans.js";

function startOfToday() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
}

// Returns an error message when the user has no analyses left today.
export function analysisQuotaError(user) {
    const limits = limitsFor(user);
    const last = user.lastAnalysisDate ? new Date(user.lastAnalysisDate) : null;
    const usedToday = last && last >= startOfToday() ? user.analysisCount || 0 : 0;
    if (usedToday >= limits.analysesPerDay) {
        return `Daily analysis limit reached (${limits.analysesPerDay}). Upgrade to Pro for more.`;
    }
    return null;
}

// Increase the daily analysis counter. Resets the counter on a new day.
export async function consumeAnalysisQuota(user) {
    const last = user.lastAnalysisDate ? new Date(user.lastAnalysisDate) : null;
    if (!last || last < startOfToday()) {
        user.analysisCount = 1;
    } else {
        user.analysisCount = (user.analysisCount || 0) + 1;
    }
    user.lastAnalysisDate = new Date();
    await user.save();
}
