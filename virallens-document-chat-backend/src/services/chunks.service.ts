import { Types } from "mongoose";

import DocumentChunkModel from "../models/document-chunk.model.js";

import {
  chunkPages,
  type PageText,
} from "../utils/embedding.util.js";

import {
  embeddingProviderFactory,
  assertVectorWidth,
} from "../providers/embedding.provider.js";

export class ChunksService {
  async generateForDocument(
    documentId: string,
    pages: PageText[]
  ): Promise<{
    chunkCount: number;
    pageCount: number;
  }> {
    const pageCount = pages.length;

    const seeds = chunkPages(pages);

    if (seeds.length === 0) {
      return {
        chunkCount: 0,
        pageCount,
      };
    }

    const provider =
      embeddingProviderFactory.getProvider();

    const vectors = await provider.embedDocuments(
      seeds.map((seed) => seed.content)
    );

    if (vectors.length !== seeds.length) {
      throw new Error(
        `Embedding provider "${provider.name}" returned ${vectors.length} vectors for ${seeds.length} chunks`
      );
    }

    const documentObjectId = new Types.ObjectId(
      documentId
    );

    const chunkDocuments = seeds.map(
      (seed, index) => {
        const embedding = vectors[index];

        if (!embedding) {
          throw new Error(
            `Missing embedding for chunk ${index}`
          );
        }

        assertVectorWidth(
          embedding,
          provider.dimensions,
          `Chunk ${index}`
        );

        return {
          documentId: documentObjectId,
          content: seed.content,
          pageNumber: seed.pageNumber,
          chunkIndex: seed.chunkIndex,
          embedding,
        };
      }
    );

    await DocumentChunkModel.insertMany(
      chunkDocuments
    );

    console.log(
      `Indexed ${seeds.length} chunk(s) across ${pageCount} page(s) using ${provider.name} (${provider.dimensions}-dim)`
    );

    return {
      chunkCount: seeds.length,
      pageCount,
    };
  }

  async removeForDocument(
    documentId: string
  ): Promise<void> {
    if (!Types.ObjectId.isValid(documentId)) {
      return;
    }

    await DocumentChunkModel.deleteMany({
      documentId: new Types.ObjectId(documentId),
    });
  }
}

export const chunksService = new ChunksService();