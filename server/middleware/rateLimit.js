import { rateLimit } from "express-rate-limit";

const jsonMessage = (message) => ({ success: false, message });

export const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: jsonMessage("Too many requests. Please try again later."),
});

export const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: jsonMessage("Too many login attempts. Please try again in 15 minutes."),
});

// Used for scraping, AI analysis and rank checks, because these cost money.
export const workLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: jsonMessage("Too many requests. Please wait a few minutes and try again."),
});
