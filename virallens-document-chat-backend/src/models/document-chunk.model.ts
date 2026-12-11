import mongoose, {
  Schema,
  Types,
  type Model,
} from "mongoose";

export interface DocumentChunkEntity {
  documentId: Types.ObjectId;
  content: string;
  pageNumber: number;
  chunkIndex: number;
  embedding: number[];
}

const documentChunkSchema = new Schema<DocumentChunkEntity>(
  {
    documentId: {
      type: Schema.Types.ObjectId,
      ref: "Document",
      required: true,
      index: true,
    },
    content: {
      type: String,
      required: true,
    },
    pageNumber: {
      type: Number,
      required: true,
    },
    chunkIndex: {
      type: Number,
      required: true,
    },
    embedding: {
      type: [Number],
      default: undefined,
    },
  },
  {
    collection: "document_chunks",
  }
);

documentChunkSchema.index({ documentId: 1, chunkIndex: 1 });

const DocumentChunkModel: Model<DocumentChunkEntity> =
  mongoose.models.DocumentChunk ||
  mongoose.model<DocumentChunkEntity>(
    "DocumentChunk",
    documentChunkSchema
  );

export default DocumentChunkModel;