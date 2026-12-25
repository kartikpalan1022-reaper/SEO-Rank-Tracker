import express from "express";
import auth from "../middleware/auth.js";
import {
    addKeyword,
    bulkAddKeywords,
    deleteKeyword,
    getKeyword,
    getKeywords,
    refreshKeyword,
    toggleKeyword,
} from "../controller/rankController.js";
import { validateBody } from "../middleware/validate.js";
import { addKeywordSchema, bulkKeywordSchema } from "../utils/schemas.js";
import { workLimiter } from "../middleware/rateLimit.js";

const rankRouter = express.Router();

rankRouter.post("/add", auth, workLimiter, validateBody(addKeywordSchema), addKeyword);
rankRouter.post("/bulk", auth, workLimiter, validateBody(bulkKeywordSchema), bulkAddKeywords);
rankRouter.get("/list", auth, getKeywords);
rankRouter.get("/:id", auth, getKeyword);
rankRouter.post("/:id/refresh", auth, workLimiter, refreshKeyword);
rankRouter.put("/:id/toggle", auth, toggleKeyword);
rankRouter.delete("/:id", auth, deleteKeyword);

export default rankRouter;
