import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        password: { type: String, required: true },
        plan: { type: String, enum: ["free", "pro"], default: "free" },
        analysisCount: { type: Number, default: 0 },
        lastAnalysisDate: { type: Date, default: null },
        slackWebhookUrl: { type: String, default: "", maxlength: 500 },
        alertThreshold: { type: Number, default: 3, min: 1, max: 50 },
    },
    { timestamps: true }
);

const User = mongoose.model("User", userSchema);

export default User;
