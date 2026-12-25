import dns from "node:dns/promises";
import net from "node:net";

const BLOCKED_HOSTNAMES = new Set(["localhost", "metadata", "metadata.google.internal"]);

// Returns true when the IP is private, loopback, link-local or reserved.
export function isPrivateIp(ip) {
    if (net.isIPv4(ip)) {
        const p = ip.split(".").map(Number);
        return (
            p[0] === 0 ||
            p[0] === 10 ||
            p[0] === 127 ||
            (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
            (p[0] === 169 && p[1] === 254) ||
            (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
            (p[0] === 192 && p[1] === 168) ||
            p[0] >= 224
        );
    }
    if (net.isIPv6(ip)) {
        const low = ip.toLowerCase();
        return (
            low === "::1" ||
            low === "::" ||
            low.startsWith("fc") ||
            low.startsWith("fd") ||
            low.startsWith("fe80") ||
            low.startsWith("::ffff:127.")
        );
    }
    return false;
}

// Turn user input into a valid http(s) URL. Throws on bad input.
export function normalizeUrl(raw) {
    if (typeof raw !== "string") throw new Error("URL is required");
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 2048) throw new Error("Invalid URL");
    // Reject any explicit scheme other than http/https (for example ftp: or javascript:).
    const scheme = trimmed.match(/^([a-z][a-z0-9+.-]*):/i);
    if (scheme && !/^https?$/i.test(scheme[1])) {
        throw new Error("Only http and https URLs are allowed");
    }
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    let u;
    try {
        u = new URL(withScheme);
    } catch {
        throw new Error("Invalid URL format");
    }
    if (u.protocol !== "http:" && u.protocol !== "https:") {
        throw new Error("Only http and https URLs are allowed");
    }
    if (u.username || u.password) {
        throw new Error("URL must not include credentials");
    }
    return u;
}

// Validate a URL and make sure it points to a public host (SSRF protection).
export async function assertPublicUrl(raw, { resolveDns = true } = {}) {
    const u = normalizeUrl(raw);
    const host = u.hostname.toLowerCase().replace(/\.$/, "");
    if (
        !host ||
        BLOCKED_HOSTNAMES.has(host) ||
        host.endsWith(".local") ||
        host.endsWith(".internal") ||
        host.endsWith(".localhost")
    ) {
        throw new Error("This URL is not allowed");
    }
    if (net.isIP(host) && isPrivateIp(host)) {
        throw new Error("This URL is not allowed");
    }
    if (!net.isIP(host) && resolveDns) {
        try {
            const records = await dns.lookup(host, { all: true });
            if (records.length === 0 || records.some((r) => isPrivateIp(r.address))) {
                throw new Error("This URL is not allowed");
            }
        } catch (error) {
            // Keep a clear block message. A DNS failure is left to the scraper.
            if (error.message === "This URL is not allowed") throw error;
        }
    }
    return u;
}
