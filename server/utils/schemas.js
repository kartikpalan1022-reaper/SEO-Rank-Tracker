import { z } from "zod";

const countrySchema = z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z]{2}$/, "Country must be a 2-letter code (for example us)")
    .default("us");

const languageSchema = z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z]{2}$/, "Language must be a 2-letter code (for example en)")
    .default("en");

const deviceSchema = z.enum(["desktop", "mobile"]).default("desktop");

export const registerSchema = z.object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(60, "Name is too long"),
    email: z.email("Enter a valid email address").max(254).transform((v) => v.toLowerCase()),
    password: z.string().min(8, "Password must be at least 8 characters").max(128, "Password is too long"),
});

export const loginSchema = z.object({
    email: z.email("Enter a valid email address").transform((v) => v.toLowerCase()),
    password: z.string().min(1, "Password is required").max(128),
});

export const analyzeSchema = z.object({
    url: z.string().trim().min(3, "URL is required").max(2048, "URL is too long"),
});

export const addKeywordSchema = z.object({
    keyword: z.string().trim().min(1, "Keyword is required").max(200, "Keyword is too long"),
    url: z.string().trim().min(3, "URL is required").max(2048, "URL is too long"),
    country: countrySchema,
    language: languageSchema,
    device: deviceSchema,
});

export const bulkKeywordSchema = z.object({
    url: z.string().trim().min(3, "URL is required").max(2048, "URL is too long"),
    keywords: z
        .array(z.string().trim().min(1, "Keyword cannot be empty").max(200, "Keyword is too long"))
        .min(1, "Add at least one keyword")
        .max(100, "You can import up to 100 keywords at once"),
    country: countrySchema,
    language: languageSchema,
    device: deviceSchema,
});

export const settingsSchema = z.object({
    slackWebhookUrl: z
        .union([
            z.literal(""),
            z
                .string()
                .trim()
                .max(500)
                .refine((v) => v.startsWith("https://hooks.slack.com/"), "Must be a Slack incoming webhook URL"),
        ])
        .optional(),
    alertsEnabled: z.boolean().optional(),
    alertThreshold: z.number().int().min(1).max(50).optional(),
});
