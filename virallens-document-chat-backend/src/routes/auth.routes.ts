
import { Router } from "express";

import {
  register,
  login,
  getMe,
  updateProfile,
  logout,
} from "../controllers/auth.controller.js";

import { authMiddleware } from "../middleware/auth.middleware.js";

const router = Router();

// Public routes
router.post("/register", register);
router.post("/login", login);

// Protected routes
router.get("/me", authMiddleware, getMe);
router.patch("/me", authMiddleware, updateProfile);
router.post("/logout", logout);

export default router;