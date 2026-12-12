
import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware.js";
import {
  askQuestion,
  deleteConversation,
  getConversationMessages,
  getConversations,
} from "../controllers/chat.controller.js";

const router = Router();

router.use(authMiddleware);

// POST /api/chat
router.post("/", askQuestion);

// GET /api/chat/conversations
router.get("/conversations", getConversations);

// GET /api/chat/:conversationId/messages
router.get(
  "/:conversationId/messages",
  getConversationMessages,
);

// DELETE /api/chat/:conversationId
router.delete(
  "/:conversationId",
  deleteConversation,
);

export default router;