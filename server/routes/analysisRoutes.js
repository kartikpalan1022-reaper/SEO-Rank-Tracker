import express from "express";
import auth from "../middleware/auth.js";
import { analyzeUrl, createShareLink, deleteAnalysis, getAnalyses, getAnalysis } from "../controller/analysisController.js";
import { validateBody } from "../middleware/validate.js";
import { analyzeSchema } from "../utils/schemas.js";
import { workLimiter } from "../middleware/rateLimit.js";

const analysisRouter = express.Router();

analysisRouter.post("/analyze", auth, workLimiter, validateBody(analyzeSchema), analyzeUrl);
analysisRouter.get("/list", auth, getAnalyses);
analysisRouter.get("/:id", auth, getAnalysis);
analysisRouter.post("/:id/share", auth, createShareLink);
analysisRouter.delete("/:id", auth, deleteAnalysis);

export default analysisRouter;
