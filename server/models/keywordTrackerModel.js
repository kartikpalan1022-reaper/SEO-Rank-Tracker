import mongoose from "mongoose";

const rankEntrySchema = new mongoose.Schema(
    {
        date: { type: Date, required: true },
        position: { type: Number, default: null },
        page: { type: Number, default: null },
        title: { type: String, default: "" },
        snippet: { type: String, default: "" },
    },
    { _id: false }
);

const competitorSchema = new mongoose.Schema(
    {
        position: { type: Number, required: true },
        url: { type: String, required: true },
        domain: { type: String, required: true },
        title: { type: String, default: "" },
        snippet: { type: String, default: "" },
    },
    { _id: false }
);

const keywordTrackingSchema = new mongoose.Schema(
    {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        keyword: { type: String, required: true, trim: true, lowercase: true, maxlength: 200 },
        url: { type: String, required: true, trim: true },
        domain: { type: String, required: true },
        country: { type: String, default: "us" },
        language: { type: String, default: "en" },
        device: { type: String, enum: ["desktop", "mobile"], default: "desktop" },
        currentPosition: { type: Number, default: null },
        currentPage: { type: Number, default: null },
        bestPosition: { type: Number, default: null },
        positionChange: { type: Number, default: null },
        rankHistory: [rankEntrySchema],
        competitors: [competitorSchema],
        active: { type: Boolean, default: true },
        lastChecked: { type: Date, default: null },
        lastError: { type: String, default: "" },
        status: { type: String, enum: ["pending", "checking", "completed", "failed"], default: "pending" },
    },
    { timestamps: true }
);

keywordTrackingSchema.index({ userId: 1, keyword: 1, domain: 1 }, { unique: true });
keywordTrackingSchema.index({ active: 1, status: 1 });

const KeywordTracking = mongoose.model("KeywordTracking", keywordTrackingSchema);

export default KeywordTracking;
