
import mongoose, { Types } from "mongoose";
import { AppError } from "./auth.service.js";
import { ConversationModel } from "../models/conversation.model.js";
import { MessageModel } from "../models/message.model.js";
import type { SourceRef } from "../models/message.model.js";
import type {
  AppendMessageInput,
  ConversationDetail,
  ConversationResponse,
  CreateConversationInput,
} from "../types/chat.types.js";

export class ConversationsService {
  async create(
    input: CreateConversationInput,
    userId: string,
  ): Promise<ConversationResponse> {
    if (!mongoose.isValidObjectId(userId)) {
      throw new AppError(401, "Invalid user.");
    }

    const conversation = await ConversationModel.create({
      userId: new Types.ObjectId(userId),
      title: input.title.trim(),
      preview: "",
      date: new Date(),
    });

    return {
      id: conversation._id.toString(),
      title: conversation.title,
      preview: conversation.preview,
      date: conversation.date,
    };
  }

  async getDetail(
    conversationId: string,
    userId: string,
  ): Promise<ConversationDetail> {
    if (!mongoose.isValidObjectId(conversationId)) {
      throw new AppError(400, "Invalid conversation ID.");
    }

    const conversation = await ConversationModel.findOne({
      _id: conversationId,
      userId,
    }).lean();

    if (!conversation) {
      throw new AppError(404, "Conversation not found.");
    }

    const messages = await MessageModel.find({
      conversationId: conversation._id,
    })
      .sort({ timestamp: 1, _id: 1 })
      .lean();

    return {
      id: conversation._id.toString(),
      title: conversation.title,
      preview: conversation.preview,
      date: conversation.date,
      messages: messages.map((message) => ({
        id: message._id.toString(),
        role: message.role,
        content: message.content,
        timestamp: message.timestamp,
        ...(message.sources?.length ? { sources: message.sources } : {}),
      })),
    };
  }

  async appendMessages(
    conversationId: string,
    messages: AppendMessageInput[],
    userId: string,
  ): Promise<ConversationDetail> {
    if (!mongoose.isValidObjectId(conversationId)) {
      throw new AppError(400, "Invalid conversation ID.");
    }

    if (!messages.length) {
      throw new AppError(400, "At least one message is required.");
    }

    const conversation = await ConversationModel.findOne({
      _id: conversationId,
      userId,
    });

    if (!conversation) {
      throw new AppError(404, "Conversation not found.");
    }

    const records = messages.map((message) => ({
      conversationId: conversation._id,
      role: message.role,
      content: message.content,
      timestamp: new Date(),
      ...(message.sources?.length ? { sources: message.sources } : {}),
    }));

    await MessageModel.insertMany(records);

    const lastMessage = messages[messages.length - 1];

    if (lastMessage) {
      conversation.preview = lastMessage.content.slice(0, 180);
      conversation.date = new Date();
      await conversation.save();
    }

    return this.getDetail(conversationId, userId);
  }

  async list(userId: string): Promise<ConversationResponse[]> {
    const conversations = await ConversationModel.find({ userId })
      .sort({ date: -1 })
      .lean();

    return conversations.map((conversation) => ({
      id: conversation._id.toString(),
      title: conversation.title,
      preview: conversation.preview,
      date: conversation.date,
    }));
  }

  async delete(conversationId: string, userId: string): Promise<void> {
    if (!mongoose.isValidObjectId(conversationId)) {
      throw new AppError(400, "Invalid conversation ID.");
    }

    const conversation = await ConversationModel.findOneAndDelete({
      _id: conversationId,
      userId,
    });

    if (!conversation) {
      throw new AppError(404, "Conversation not found.");
    }

    await MessageModel.deleteMany({
      conversationId: conversation._id,
    });
  }
}

export const conversationsService = new ConversationsService();
