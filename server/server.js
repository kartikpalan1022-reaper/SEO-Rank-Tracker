import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import "dotenv/config";
import connectDB from "./config/db.js";
import authRouter from "./routes/authRoutes.js";
import rankRouter from "./routes/rankRoutes.js";
import analysisRouter from "./routes/analysisRoutes.js";
import cronRouter from "./routes/cronRoutes.js";
import shareRouter from "./routes/shareRoutes.js";
import { startRankTrackingCron } from "./cron/rankTrackingCron.js";
import { apiLimiter } from "./middleware/rateLimit.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";

connectDB().catch((error) => console.error("MongoDB connection error:", error.message));

const app = express();

// Wait for the DB connection before any API handler runs (serverless cold starts).
app.use("/api", async (req, res, next) => {
    if (req.path === "/health") return next();
    try {
        await connectDB();
        next();
    } catch (error) {
        console.error("MongoDB connection error:", error.message);
        res.status(503).json({ success: false, message: "Database is not available" });
    }
});

// Needed on Vercel so rate limits see the real client IP.
app.set("trust proxy", 1);

// Allow only the listed frontend origins. If FRONTEND_URL is missing, allow any origin
// (still with credentials) so local setups keep working.
const allowedOrigins = (process.env.FRONTEND_URL || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

app.use(helmet());
app.use(
    cors({
        origin: (origin, callback) => {
            if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
                return callback(null, true);
            }
            return callback(null, false);
        },
        credentials: true,
    })
);
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

app.get("/", (req, res) => res.send("Server is running"));
app.get("/api/health", async (req, res) => {
    let dbError = null;
    try {
        await connectDB();
    } catch (error) {
        dbError = error.message;
    }
    const dbUp = mongoose.connection.readyState === 1;
    res.status(dbUp ? 200 : 503).json({
        success: dbUp,
        status: dbUp ? "ok" : "degraded",
        db: dbUp ? "connected" : "disconnected",
        ...(dbUp ? {} : { error: dbError || "Database is not connected" }),
    });
});

app.use("/api", apiLimiter);
app.use("/api/auth", authRouter);
app.use("/api/rank", rankRouter);
app.use("/api/analysis", analysisRouter);
app.use("/api/cron", cronRouter);
app.use("/api/share", shareRouter);

app.use(notFound);
app.use(errorHandler);

// Start local cron only. In serverless mode the cron route is used.
startRankTrackingCron();

const PORT = process.env.PORT || 5000;

if (!process.env.VERCEL) {
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

export default app;
