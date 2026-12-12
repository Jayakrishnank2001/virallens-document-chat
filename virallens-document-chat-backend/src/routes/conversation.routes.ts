
import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware.js";
import {
  listConversations,
  getConversation,
  createConversation,
  deleteConversation,
} from "../controllers/conversation.controller.js";

const router = Router();

// Require authentication for all conversation endpoints.
router.use(authMiddleware);

router.get("/", listConversations);
router.get("/:id", getConversation);
router.post("/", createConversation);
router.delete("/:id", deleteConversation);

export default router;
