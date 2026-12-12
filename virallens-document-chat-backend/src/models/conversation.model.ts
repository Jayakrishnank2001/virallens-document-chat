
import mongoose, { Model, Schema, Types } from "mongoose";

export interface ConversationEntity {
  userId: Types.ObjectId;
  title: string;
  preview: string;
  date: Date;
}

const conversationSchema = new Schema<ConversationEntity>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    preview: {
      type: String,
      default: "",
    },
    date: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: "conversations",
    timestamps: false,
  },
);

conversationSchema.index({ userId: 1, date: -1 });

export const ConversationModel: Model<ConversationEntity> =
  (mongoose.models.Conversation as Model<ConversationEntity>) ||
  mongoose.model<ConversationEntity>("Conversation", conversationSchema);