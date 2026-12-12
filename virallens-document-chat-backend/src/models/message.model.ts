
import mongoose, { Model, Schema, Types } from "mongoose";

export interface SourceRef {
  name: string;
  page: number;
  relevance?: string;
}

export interface MessageEntity {
  conversationId: Types.ObjectId;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  sources?: SourceRef[];
}

const sourceRefSchema = new Schema<SourceRef>(
  {
    name: { type: String, required: true },
    page: { type: Number, required: true },
    relevance: { type: String },
  },
  { _id: false },
);

const messageSchema = new Schema<MessageEntity>(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    sources: {
      type: [sourceRefSchema],
      default: undefined,
    },
  },
  {
    collection: "messages",
    timestamps: false,
  },
);

messageSchema.index({ conversationId: 1, timestamp: 1 });

export const MessageModel: Model<MessageEntity> =
  (mongoose.models.Message as Model<MessageEntity>) ||
  mongoose.model<MessageEntity>("Message", messageSchema);
