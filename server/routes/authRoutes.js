import express from "express";
import { getUser, login, logout, register, updateSettings } from "../controller/authController.js";
import auth from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { loginSchema, registerSchema, settingsSchema } from "../utils/schemas.js";
import { authLimiter } from "../middleware/rateLimit.js";

const authRouter = express.Router();

authRouter.post("/register", authLimiter, validateBody(registerSchema), register);
authRouter.post("/login", authLimiter, validateBody(loginSchema), login);
authRouter.post("/logout", logout);
authRouter.get("/user", auth, getUser);
authRouter.put("/settings", auth, validateBody(settingsSchema), updateSettings);

export default authRouter;
