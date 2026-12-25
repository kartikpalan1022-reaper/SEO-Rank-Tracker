import express from "express";
import { getSharedAnalysis } from "../controller/shareController.js";

const shareRouter = express.Router();

shareRouter.get("/:token", getSharedAnalysis);

export default shareRouter;
