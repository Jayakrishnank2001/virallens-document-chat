
import type { Response, NextFunction } from "express";
import type { AuthenticatedRequest } from "../types/auth.types.js";
import { chatService } from "../services/chat.service.js";
import { AppError } from "../services/auth.service.js";

export const askQuestion = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
): Promise<void> => {
    try {
        const userId = req.user?.id;

        if (!userId) {
            res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
            return;
        }

        const result = await chatService.askQuestion(
            req.body,
            userId,
        );

        res.status(200).json({
            success: true,
            data: result,
        });
    } catch (error) {
        next(error);
    }
};

export const getConversationMessages = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
): Promise<void> => {
    try {
        const userId = req.user?.id;

        if (!userId) {
            res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
            return;
        }

        const conversationId = req.params.conversationId;

        if (typeof conversationId !== "string" || conversationId.length === 0) {
            throw new AppError(400, "Conversation ID is required");
        }

        const messages = await chatService.messagesOf(conversationId, userId);

        res.status(200).json({
            success: true,
            data: messages,
        });
    } catch (error) {
        next(error);
    }
};

export const getConversations = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
): Promise<void> => {
    try {
        const userId = req.user?.id;

        if (!userId) {
            res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
            return;
        }

        const conversations =
            await chatService.conversationsOf(userId);

        res.status(200).json({
            success: true,
            data: conversations,
        });
    } catch (error) {
        next(error);
    }
};

export const deleteConversation = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
): Promise<void> => {
    try {
        const userId = req.user?.id;

        if (!userId) {
            res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
            return;
        }

        const conversationId = req.params.conversationId;

        if (typeof conversationId !== "string" || conversationId.length === 0) {
            throw new AppError(400, "Conversation ID is required");
        }

        const result = await chatService.deleteConversation(conversationId, userId);

        res.status(200).json({
            success: true,
            data: result,
        });
    } catch (error) {
        next(error);
    }
};
