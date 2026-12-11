
import mongoose, { Document, Model, Schema } from "mongoose";

export interface IRevokedToken {
  token: string;
  expiresAt: Date;
}

export interface IRevokedTokenDocument
  extends IRevokedToken,
    Document {}

const revokedTokenSchema = new Schema<IRevokedTokenDocument>(
  {
    token: {
      type: String,
      required: true,
      unique: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    collection: "revoked_tokens",
  }
);

// Automatically remove revoked tokens after their JWT expires.
revokedTokenSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

const RevokedToken: Model<IRevokedTokenDocument> =
  mongoose.models.RevokedToken ||
  mongoose.model<IRevokedTokenDocument>(
    "RevokedToken",
    revokedTokenSchema
  );

export default RevokedToken;