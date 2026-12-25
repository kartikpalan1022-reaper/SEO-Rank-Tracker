// Sends a Slack message when a keyword drops. Does nothing when Slack is not set.
export async function sendRankDropAlert(user, tracking, previousPosition, newPosition) {
    try {
        const url = user?.slackWebhookUrl;
        if (!url || !url.startsWith("https://hooks.slack.com/")) return;
        const threshold = user.alertThreshold || 3;
        const drop = newPosition - previousPosition;
        if (drop < threshold) return;

        const text =
            `Rank drop alert: "${tracking.keyword}" for ${tracking.domain} ` +
            `fell from #${previousPosition} to #${newPosition} (-${drop}) on Google ` +
            `(${String(tracking.country || "us").toUpperCase()}, ${tracking.language || "en"}, ${tracking.device || "desktop"}).`;

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        try {
            await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ text }),
                signal: controller.signal,
            });
        } finally {
            clearTimeout(timer);
        }
    } catch (error) {
        console.error("[ALERT] Slack alert failed:", error.message);
    }
}
