import {
  Types,
  type HydratedDocument,
} from "mongoose";

import DocumentModel, {
  type DocumentEntity,
  type DocumentStatus,
} from "../models/document.model.js";

import { gridFsService } from "./gridfs.service.js";
import { chunksService } from "./chunks.service.js";
import { pdfTextService } from "./pdf-text.service.js";

import { AppError } from "./auth.service.js";

import type { Readable } from "node:stream";
import type { PageText } from "../utils/embedding.util.js";

const MB = 1024 * 1024;
const MAX_FILE_SIZE = 25 * MB;

export interface DocumentDto {
  id: string;
  fileName: string;
  fileSize: string;
  fileSizeBytes: number;
  status: DocumentStatus;
  uploadedAt: string;
  pageCount: number;
}

export interface DocumentFile {
  fileName: string;
  mimeType: string;
  size: number;
  stream: Readable;
}

type StoredDocument =
  HydratedDocument<DocumentEntity>;

function formatBytes(bytes: number): string {
  const mb = bytes / MB;

  return mb >= 100
    ? `${mb.toFixed(0)} MB`
    : `${mb.toFixed(1)} MB`;
}

function toDto(doc: StoredDocument): DocumentDto {
  return {
    id: doc._id.toString(),
    fileName: doc.fileName,
    fileSize: formatBytes(doc.fileSizeBytes),
    fileSizeBytes: doc.fileSizeBytes,
    status: doc.status,
    uploadedAt: doc.uploadedAt.toISOString(),
    pageCount: doc.pageCount,
  };
}

function validatePdf(file: Express.Multer.File): void {
  if (!file.buffer || file.buffer.length === 0) {
    throw new AppError(400, "The uploaded file is empty");
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new AppError(
      400,
      "File size cannot exceed 25 MB"
    );
  }

  if (file.mimetype !== "application/pdf") {
    throw new AppError(
      400,
      "Only PDF files are supported"
    );
  }

  // Basic PDF signature validation.
  const signature = file.buffer
    .subarray(0, 5)
    .toString("ascii");

  if (signature !== "%PDF-") {
    throw new AppError(
      400,
      "The uploaded file is not a valid PDF"
    );
  }
}

export class DocumentsService {
  async list(userId: string): Promise<DocumentDto[]> {
    const docs = await DocumentModel.find({
      userId: new Types.ObjectId(userId),
    })
      .sort({ uploadedAt: -1 })
      .exec();

    return docs.map(toDto);
  }

  async get(
    id: string,
    userId: string
  ): Promise<DocumentDto> {
    const doc = await this.loadDocument(id, userId);

    if (!doc) {
      throw new AppError(404, "Document not found");
    }

    return toDto(doc);
  }

  private async loadDocument(
    id: string,
    userId: string
  ): Promise<StoredDocument | null> {
    if (
      !Types.ObjectId.isValid(id) ||
      !Types.ObjectId.isValid(userId)
    ) {
      return null;
    }

    return DocumentModel.findOne({
      _id: new Types.ObjectId(id),
      userId: new Types.ObjectId(userId),
    });
  }

  async openFile(
    id: string,
    userId: string
  ): Promise<DocumentFile> {
    const doc = await this.loadDocument(id, userId);

    if (!doc) {
      throw new AppError(404, "Document not found");
    }

    if (!doc.gridFsFileId) {
      throw new AppError(
        404,
        "Document has no stored file to preview"
      );
    }

    return {
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      size: doc.fileSizeBytes,
      stream: gridFsService.createDownloadStream(
        doc.gridFsFileId
      ),
    };
  }

  async create(
    file: Express.Multer.File,
    userId: string
  ): Promise<DocumentDto> {
    validatePdf(file);

    const ownerId = new Types.ObjectId(userId);

    const gridFsFileId = await gridFsService.upload(
      file.originalname,
      file.buffer,
      {
        mimeType: file.mimetype,
        userId,
      }
    );

    let doc: StoredDocument;

    try {
      doc = await DocumentModel.create({
        userId: ownerId,
        fileName: file.originalname,
        mimeType: file.mimetype,
        fileSizeBytes: file.size,
        status: "processing",
        uploadedAt: new Date(),
        pageCount: 0,
        gridFsFileId,
      });
    } catch (error) {
      await gridFsService.remove(gridFsFileId).catch(
        () => undefined
      );

      throw error;
    }

    // Process in the background.
    void this.processDocument(doc, file.buffer);

    return toDto(doc);
  }

  async replace(
    id: string,
    file: Express.Multer.File,
    userId: string
  ): Promise<DocumentDto> {
    validatePdf(file);

    const doc = await this.loadDocument(id, userId);

    if (!doc) {
      throw new AppError(404, "Document not found");
    }

    const newGridFsFileId =
      await gridFsService.upload(
        file.originalname,
        file.buffer,
        {
          mimeType: file.mimetype,
          userId,
        }
      );

    const oldGridFsFileId = doc.gridFsFileId;

    try {
      // Remove old chunks before re-indexing.
      await chunksService.removeForDocument(id);

      doc.fileName = file.originalname;
      doc.mimeType = file.mimetype;
      doc.fileSizeBytes = file.size;
      doc.gridFsFileId = newGridFsFileId;
      doc.status = "processing";
      doc.pageCount = 0;
      doc.uploadedAt = new Date();

      await doc.save();
    } catch (error) {
      await gridFsService
        .remove(newGridFsFileId)
        .catch(() => undefined);

      throw error;
    }

    if (oldGridFsFileId) {
      await gridFsService
        .remove(oldGridFsFileId)
        .catch((error) => {
          console.error(
            "Could not remove old GridFS file:",
            error
          );
        });
    }

    // Re-extract and re-index the replacement PDF.
    void this.processDocument(doc, file.buffer);

    return toDto(doc);
  }

  private async processDocument(
    doc: StoredDocument,
    buffer: Buffer
  ): Promise<void> {
    try {
      const pages: PageText[] =
        await pdfTextService.extract(buffer);

      if (pages.length === 0) {
        throw new Error(
          "No extractable text found. The PDF may be scanned or image-only."
        );
      }

      const {
        chunkCount,
        pageCount,
      } = await chunksService.generateForDocument(
        doc._id.toString(),
        pages
      );

      if (chunkCount === 0) {
        throw new Error(
          "No text chunks could be generated from the PDF."
        );
      }

      await DocumentModel.updateOne(
        {
          _id: doc._id,
          userId: doc.userId,
        },
        {
          $set: {
            status: "completed",
            pageCount,
          },
        }
      );

      console.log(
        `Document "${doc.fileName}" processed: ${chunkCount} chunks, ${pageCount} pages`
      );
    } catch (error) {
      console.error(
        `Failed to process document "${doc.fileName}":`,
        error
      );

      await chunksService
        .removeForDocument(doc._id.toString())
        .catch(() => undefined);

      await DocumentModel.updateOne(
        {
          _id: doc._id,
          userId: doc.userId,
        },
        {
          $set: {
            status: "failed",
          },
        }
      ).catch(() => undefined);
    }
  }

  async remove(
    id: string,
    userId: string
  ): Promise<{
    id: string;
    deleted: boolean;
  }> {
    const doc = await this.loadDocument(id, userId);

    if (!doc) {
      throw new AppError(404, "Document not found");
    }

    // Remove associated chunks.
    await chunksService.removeForDocument(id);

    // Remove original PDF from GridFS.
    if (doc.gridFsFileId) {
      try {
        await gridFsService.remove(doc.gridFsFileId);
      } catch (error) {
        console.error(
          `Could not remove GridFS file for "${doc.fileName}":`,
          error
        );
      }
    }

    await DocumentModel.deleteOne({
      _id: doc._id,
      userId: doc.userId,
    });

    console.log(
      `Deleted document "${doc.fileName}" (${id})`
    );

    return {
      id,
      deleted: true,
    };
  }
}

export const documentsService = new DocumentsService();