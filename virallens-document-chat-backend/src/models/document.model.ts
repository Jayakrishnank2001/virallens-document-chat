import mongoose, {
  Schema,
  Types,
  type Model,
} from "mongoose";

export type DocumentStatus = "processing" | "completed" | "failed";

export interface DocumentEntity {
  userId: Types.ObjectId;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  status: DocumentStatus;
  uploadedAt: Date;
  pageCount: number;
  gridFsFileId: Types.ObjectId | null;
}

const documentSchema = new Schema<DocumentEntity>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    mimeType: {
      type: String,
      default: "application/pdf",
    },
    fileSizeBytes: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: ["processing", "completed", "failed"],
      default: "processing",
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
    pageCount: {
      type: Number,
      default: 0,
    },
    gridFsFileId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
  },
  {
    collection: "documents",
  }
);

documentSchema.index({ userId: 1, uploadedAt: -1 });

const DocumentModel: Model<DocumentEntity> =
  mongoose.models.Document ||
  mongoose.model<DocumentEntity>("Document", documentSchema);

export default DocumentModel;