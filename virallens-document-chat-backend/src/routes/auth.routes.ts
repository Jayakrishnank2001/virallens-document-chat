import { Router } from "express";

import {
  register,
  login,
  getMe,
  updateProfile,
  logout,
  startSignup,
  verifySignup,
} from "../controllers/auth.controller.js";

import { authMiddleware } from "../middleware/auth.middleware.js";

const router = Router();

router.post("/signup/start", startSignup);
router.post("/signup/verify", verifySignup);

router.post("/register", register);

// Authentication
router.post("/login", login);
router.post("/logout", logout);

// Protected routes
router.get("/me", authMiddleware, getMe);
router.patch("/me", authMiddleware, updateProfile);

export default router;