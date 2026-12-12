
import { Types } from "mongoose";
import type { SourceRef } from "../models/message.model.js";

export interface AskQuestionDto {
  question: string;
  conversationId?: string;
}

export interface CreateConversationInput {
  title: string;
}

export interface AppendMessageInput {
  role: "user" | "assistant";
  content: string;
  sources?: SourceRef[];
}

export interface ConversationResponse {
  id: string;
  title: string;
  preview: string;
  date: Date;
}

export interface ConversationDetail extends ConversationResponse {
  messages: Array<{
    id: string;
    role: "user" | "assistant";
    content: string;
    timestamp: Date;
    sources?: SourceRef[];
  }>;
}

export interface ChatUser {
  id: string | Types.ObjectId;
}
