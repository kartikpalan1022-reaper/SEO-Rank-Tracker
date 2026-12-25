// Optional real performance data from Google PageSpeed Insights (Lighthouse).
// Needs PAGESPEED_API_KEY. Returns null when the key is missing or the call fails.
export async function fetchPageSpeed(url) {
    const key = process.env.PAGESPEED_API_KEY;
    if (!key) return null;

    const endpoint =
        "https://www.googleapis.com/pagespeedonline/v5/runPagespeed" +
        `?url=${encodeURIComponent(url)}` +
        "&strategy=mobile" +
        "&category=performance&category=accessibility&category=best-practices&category=seo" +
        `&key=${encodeURIComponent(key)}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
        const res = await fetch(endpoint, { signal: controller.signal });
        if (!res.ok) {
            console.error("[PSI] request failed with status", res.status);
            return null;
        }
        const data = await res.json();
        const cats = data?.lighthouseResult?.categories;
        if (!cats) return null;

        const audits = data.lighthouseResult.audits || {};
        const pct = (c) => (typeof c?.score === "number" ? Math.round(c.score * 100) : null);

        const performance = pct(cats.performance);
        const accessibility = pct(cats.accessibility);
        const bestPractices = pct(cats["best-practices"]);
        const seo = pct(cats.seo);

        return {
            performance,
            accessibility,
            bestPractices,
            seo,
            metrics: {
                lcpMs: audits["largest-contentful-paint"]?.numericValue ?? null,
                cls: audits["cumulative-layout-shift"]?.numericValue ?? null,
                tbtMs: audits["total-blocking-time"]?.numericValue ?? null,
                speedIndexMs: audits["speed-index"]?.numericValue ?? null,
                source: "PageSpeed Insights (mobile)",
            },
        };
    } catch (error) {
        console.error("[PSI] failed:", error.message);
        return null;
    } finally {
        clearTimeout(timer);
    }
}
