
import mongoose from "mongoose";
import { AppError } from "./auth.service.js";
import { ConversationsService } from "./conversation.service.js";
import { knowledgeBaseService } from "./knowledge-base.service.js";
import type { AskQuestionDto } from "../types/chat.types.js";

export class ChatService {
  constructor(
    private readonly conversations: ConversationsService,
  ) {}

  async askQuestion(dto: AskQuestionDto, userId: string) {
    const question = dto.question?.trim();

    if (!question) {
      throw new AppError(400, "Question is required.");
    }

    if (question.length > 10000) {
      throw new AppError(
        400,
        "Question cannot exceed 10,000 characters.",
      );
    }

    let conversationId = dto.conversationId;

    if (conversationId) {
      if (!mongoose.isValidObjectId(conversationId)) {
        throw new AppError(400, "Invalid conversation ID.");
      }
    } else {
      const created = await this.conversations.create(
        { title: this.titleFrom(question) },
        userId,
      );

      conversationId = created.id;
    }

    // Confirm ownership before spending tokens on an AI request.
    await this.conversations.getDetail(
      conversationId,
      userId,
    );

    const { answer, sources } =
      await knowledgeBaseService.ask(question, userId);

    return this.conversations.appendMessages(
      conversationId,
      [
        {
          role: "user",
          content: question,
        },
        {
          role: "assistant",
          content: answer,
          sources,
        },
      ],
      userId,
    );
  }

  async messagesOf(
    conversationId: string,
    userId: string,
  ) {
    const conversation =
      await this.conversations.getDetail(
        conversationId,
        userId,
      );

    return conversation.messages;
  }

  async conversationsOf(userId: string) {
    return this.conversations.list(userId);
  }

  async deleteConversation(
    conversationId: string,
    userId: string,
  ) {
    await this.conversations.delete(
      conversationId,
      userId,
    );

    return {
      message: "Conversation deleted successfully.",
    };
  }

  private titleFrom(question: string): string {
    const words = question
      .split(/\s+/)
      .filter(Boolean);

    const title = words.slice(0, 5).join(" ");

    return words.length > 5 ? `${title}...` : title;
  }
}

export const chatService = new ChatService(
  new ConversationsService(),
);
