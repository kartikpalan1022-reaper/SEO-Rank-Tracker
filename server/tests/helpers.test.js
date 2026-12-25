import test from "node:test";
import assert from "node:assert/strict";
import { assertPublicUrl, isPrivateIp, normalizeUrl } from "../utils/urlSafety.js";
import { domainMatches } from "../services/rankTrackerService.js";
import { toSafeUser } from "../controller/authController.js";

test("private and local URLs are blocked", async () => {
    assert.equal(isPrivateIp("127.0.0.1"), true);
    assert.equal(isPrivateIp("10.0.0.5"), true);
    assert.equal(isPrivateIp("192.168.1.10"), true);
    assert.equal(isPrivateIp("169.254.169.254"), true);
    assert.equal(isPrivateIp("8.8.8.8"), false);

    await assert.rejects(() => assertPublicUrl("http://127.0.0.1/admin", { resolveDns: false }));
    await assert.rejects(() => assertPublicUrl("http://localhost:5000", { resolveDns: false }));
    await assert.rejects(() => assertPublicUrl("http://169.254.169.254/latest/meta-data", { resolveDns: false }));
    await assert.rejects(() => assertPublicUrl("http://internal.local", { resolveDns: false }));
    await assert.rejects(() => assertPublicUrl("ftp://example.com/file", { resolveDns: false }));
});

test("public URLs are normalized", async () => {
    const u = await assertPublicUrl("example.com", { resolveDns: false });
    assert.equal(u.href, "https://example.com/");
    assert.equal(normalizeUrl("http://example.com/a").pathname, "/a");
});

test("domain match accepts subdomains and rejects lookalikes", () => {
    assert.equal(domainMatches("example.com", "example.com"), true);
    assert.equal(domainMatches("www.example.com", "example.com"), true);
    assert.equal(domainMatches("blog.example.com", "example.com"), true);
    assert.equal(domainMatches("notexample.com", "example.com"), false);
    assert.equal(domainMatches("example.com.evil.com", "example.com"), false);
    assert.equal(domainMatches("", "example.com"), false);
});

test("safe user never includes the password hash", () => {
    const safe = toSafeUser({
        _id: "1",
        name: "A",
        email: "a@b.com",
        password: "$2b$12$secret",
        plan: "free",
        analysisCount: 2,
        alertThreshold: 3,
        slackWebhookUrl: "https://hooks.slack.com/x",
    });
    assert.equal("password" in safe, false);
    assert.equal("slackWebhookUrl" in safe, false);
    assert.equal(safe.slackAlertsEnabled, true);
});
