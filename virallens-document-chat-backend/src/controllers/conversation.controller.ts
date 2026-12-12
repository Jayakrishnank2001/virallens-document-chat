
import type { RequestHandler } from "express";
import type { AuthenticatedRequest } from "../types/auth.types.js";
import { conversationsService } from "../services/conversation.service.js";
import { AppError } from "../services/auth.service.js";
import type { CreateConversationInput } from "../types/chat.types.js";

function getUserId(req: AuthenticatedRequest): string {
    const userId = req.user?.id;

    if (!userId) {
        throw new AppError(401, "Authentication required.");
    }

    return userId;
}

/**
 * GET /api/conversations
 * List all conversations belonging to the authenticated user.
 */
export const listConversations: RequestHandler = async (
    req,
    res,
    next,
) => {
    try {
        const userId = getUserId(req as AuthenticatedRequest);

        const conversations = await conversationsService.list(userId);

        res.status(200).json(conversations);
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/conversations/:id
 * Get conversation details and messages.
 */
export const getConversation: RequestHandler = async (
    req,
    res,
    next,
) => {
    try {
        const userId = getUserId(req as AuthenticatedRequest);
        const conversationId = req.params.id;

        if (typeof conversationId !== "string" || conversationId.length === 0) {
            throw new AppError(400, "Conversation ID is required");
        }

        const conversation = await conversationsService.getDetail(conversationId, userId);

        res.status(200).json(conversation);
    } catch (error) {
        next(error);
    }
};

/**
 * POST /api/conversations
 * Create a new conversation.
 */
export const createConversation: RequestHandler = async (
    req,
    res,
    next,
) => {
    try {
        const userId = getUserId(req as AuthenticatedRequest);

        const input = req.body as CreateConversationInput;

        if (
            !input ||
            typeof input.title !== "string" ||
            !input.title.trim()
        ) {
            throw new AppError(400, "Conversation title is required.");
        }

        const conversation = await conversationsService.create(
            {
                title: input.title.trim(),
            },
            userId,
        );

        res.status(201).json(conversation);
    } catch (error) {
        next(error);
    }
};

/**
 * DELETE /api/conversations/:id
 * Delete a conversation and all its associated messages.
 */
export const deleteConversation: RequestHandler = async (
    req,
    res,
    next,
) => {
    try {
        const userId = getUserId(req as AuthenticatedRequest);
        const conversationId = req.params.id;

        if (typeof conversationId !== "string" || conversationId.length === 0) {
            throw new AppError(400, "Conversation ID is required");
        }

        await conversationsService.delete(conversationId, userId);

        res.status(204).send();
    } catch (error) {
        next(error);
    }
};
