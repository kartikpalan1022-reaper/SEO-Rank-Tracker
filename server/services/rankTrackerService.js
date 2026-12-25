import { chromium } from "playwright-core";
import Browserbase from "@browserbasehq/sdk";

const MAX_PAGES = 5;

// A result counts for the target when the domain is the same or a subdomain of it.
export function domainMatches(resultDomain, targetDomain) {
    const r = String(resultDomain || "").toLowerCase().replace(/^www\./, "");
    const t = String(targetDomain || "").toLowerCase().replace(/^www\./, "");
    if (!r || !t) return false;
    return r === t || r.endsWith(`.${t}`);
}

function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
}

function cleanDomain(domain) {
    return String(domain || "").trim().toLowerCase().replace(/^www\./, "");
}

function finalize({ keyword, targetDomain, allResults }) {
    const cleanTarget = cleanDomain(targetDomain);
    const found = allResults.find((r) => domainMatches(r.domain, cleanTarget)) || null;
    const competitors = allResults
        .filter((r) => !domainMatches(r.domain, cleanTarget))
        .slice(0, 10);
    return {
        keyword,
        targetDomain,
        position: found ? found.position : null,
        page: found ? found.page : null,
        title: found ? found.title : "",
        snippet: found ? found.snippet : "",
        competitors,
        totalResultsScanned: allResults.length,
    };
}

// Preferred path: a stable SERP API. Needs SERPAPI_API_KEY.
async function serpApiResults({ keyword, country, language, device }) {
    const key = process.env.SERPAPI_API_KEY;
    if (!key) return null;

    const allResults = [];
    for (let gPage = 0; gPage < MAX_PAGES; gPage++) {
        const params = new URLSearchParams({
            engine: "google",
            q: keyword,
            gl: country || "us",
            hl: language || "en",
            device: device || "desktop",
            num: "10",
            start: String(gPage * 10),
            api_key: key,
        });

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 20000);
        let res;
        try {
            res = await fetch(`https://serpapi.com/search.json?${params.toString()}`, {
                signal: controller.signal,
            });
        } finally {
            clearTimeout(timer);
        }
        if (!res.ok) throw new Error(`SerpAPI request failed with status ${res.status}`);
        const data = await res.json();
        if (data.error) throw new Error(`SerpAPI error: ${data.error}`);

        const organic = Array.isArray(data.organic_results) ? data.organic_results : [];
        if (organic.length === 0) break;

        for (const item of organic) {
            if (!item.link) continue;
            let domain;
            try {
                domain = cleanDomain(new URL(item.link).hostname);
            } catch {
                continue;
            }
            allResults.push({
                url: item.link,
                domain,
                title: item.title || "",
                snippet: item.snippet || "",
                position: allResults.length + 1,
                page: gPage + 1,
            });
        }

        if (allResults.some((r) => r.domain) && allResults.length >= 100) break;
        await sleep(300);
    }
    return allResults;
}

// Fallback path: load Google in a cloud browser (Browserbase + Playwright).
async function browserResults({ keyword, targetDomain, country, language, device }) {
    if (!process.env.BROWSERBASE_API_KEY) {
        throw new Error("Browserbase is not configured. Set BROWSERBASE_API_KEY or SERPAPI_API_KEY.");
    }
    // Create the client lazily so the server can start without optional keys.
    const bb = new Browserbase({ apiKey: process.env.BROWSERBASE_API_KEY });
    let browser;
    const allResults = [];
    const cleanTarget = cleanDomain(targetDomain);

    try {
        const session = await bb.sessions.create({ browserSettings: { blockAds: true } });
        browser = await chromium.connectOverCDP(session.connectUrl);
        const page = browser.contexts()[0].pages()[0];
        page.setDefaultNavigationTimeout(45000);

        await page.goto("https://www.google.com", { waitUntil: "networkidle" });
        try {
            const btn = await page.$('button[id="L2AGLb"], form[action *= "consent"] button');
            if (btn) {
                await btn.click();
                await page.waitForTimeout(1500);
            }
        } catch {
            // no consent screen
        }

        const gl = encodeURIComponent(country || "us");
        const hl = encodeURIComponent(language || "en");
        const ua =
            device === "mobile"
                ? "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36"
                : undefined;
        if (ua) await page.setExtraHTTPHeaders({ "User-Agent": ua });

        for (let gPage = 0; gPage < MAX_PAGES; gPage++) {
            await page.goto(
                `https://www.google.com/search?q=${encodeURIComponent(keyword)}&start=${gPage * 10}&num=10&hl=${hl}&gl=${gl}`,
                { waitUntil: "networkidle" }
            );

            let pageResults = [];
            for (let retry = 0; retry < 3; retry++) {
                try {
                    await page.waitForSelector("#search h3, #rso h3", { timeout: 8000 });
                    await page.waitForTimeout(1500);

                    // Read only organic result headings. Skip ads and other blocks.
                    pageResults = await page.evaluate(() => {
                        const seen = new Set();
                        const out = [];
                        const headings = document.querySelectorAll("#rso a h3, #search a h3");
                        headings.forEach((h3) => {
                            if (h3.closest('[data-text-ad], #tads, #bottomads, [aria-label="Sponsored"]')) return;
                            let a = h3.closest("a");
                            if (!a) return;
                            if (!a.href.startsWith("http") || /(^|\.)google\./.test(new URL(a.href).hostname)) return;
                            if (seen.has(a.href)) return;
                            seen.add(a.href);

                            let snippet = "";
                            let container = a.parentElement;
                            for (let j = 0; j < 6 && container; j++, container = container.parentElement) {
                                const text = container.innerText || "";
                                if (text.length > h3.innerText.length + 50) {
                                    const line = text
                                        .split("\n")
                                        .find((l) => l.length > 30 && !l.includes(h3.innerText.substring(0, 20)));
                                    snippet = (line || "").trim().substring(0, 300);
                                    if (snippet) break;
                                }
                            }
                            out.push({
                                url: a.href,
                                domain: new URL(a.href).hostname.replace(/^www\./, "").toLowerCase(),
                                title: h3.innerText.trim(),
                                snippet,
                            });
                        });
                        return out;
                    });

                    if (pageResults.length > 0) break;
                    await page.reload({ waitUntil: "networkidle" });
                } catch {
                    if (retry === 2) break;
                    await page.reload({ waitUntil: "networkidle" });
                }
            }

            if (!pageResults.length) break;

            for (const r of pageResults) {
                allResults.push({ ...r, position: allResults.length + 1, page: gPage + 1 });
            }
            if (allResults.some((r) => domainMatches(r.domain, cleanTarget))) break;
            await page.waitForTimeout(1000 + Math.random() * 1500);
        }
        return allResults;
    } finally {
        if (browser) await browser.close().catch(() => {});
    }
}

// Search Google for a keyword and find the target domain position.
export async function rankTracker(keyword, targetDomain, options = {}) {
    const { country = "us", language = "en", device = "desktop" } = options;
    try {
        if (!process.env.SERPAPI_API_KEY && !process.env.BROWSERBASE_API_KEY) {
            throw new Error("No SERP provider is configured. Set SERPAPI_API_KEY or BROWSERBASE_API_KEY.");
        }

        let allResults = null;
        let provider = "serpapi";
        if (process.env.SERPAPI_API_KEY) {
            allResults = await serpApiResults({ keyword, country, language, device });
        }
        if (!allResults) {
            provider = "browserbase";
            allResults = await browserResults({ keyword, targetDomain, country, language, device });
        }

        return {
            success: true,
            data: { ...finalize({ keyword, targetDomain, allResults }), provider },
        };
    } catch (error) {
        console.error("Rank check error:", error.message);
        return { success: false, error: error.message };
    }
}
