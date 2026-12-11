
import mongoose, { Document, Model, Schema } from "mongoose";

export interface IUser {
  email: string;
  password: string;
  name: string;
  workspaceName: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUserDocument extends IUser, Document {}

const userSchema = new Schema<IUserDocument>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
      select: false,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    workspaceName: {
      type: String,
      default: "DocuLens Knowledge Base",
    },
  },
  {
    timestamps: true,
    collection: "users",
  }
);

const User: Model<IUserDocument> =
  mongoose.models.User ||
  mongoose.model<IUserDocument>("User", userSchema);

export default User;