
import mongoose, { Types, type QueryFilter } from "mongoose";
import { AppError } from "./auth.service.js";
import DocumentModel, { type DocumentEntity } from "../models/document.model.js";
import DocumentChunkModel from "../models/document-chunk.model.js";
import { similarityLabel } from "../utils/embedding.util.js";
import {
  EmbeddingProviderFactory,
} from "../providers/embedding.provider.js";
import {
  llmProviderFactory,
  type LlmProvider,
} from "../providers/llm.provider.js";
import {
  rankChunks,
  type RawChunk,
  type ScoredChunk,
} from "../utils/retrieval.util.js";
import {
  VECTOR_INDEX_NAME,
  vectorIndexService,
} from "./vector-index.service.js";
import type { SourceRef } from "../models/message.model.js";

interface SourceGroup {
  documentName: string;
  pageNumber: number;
  score: number;
  chunks: ScoredChunk[];
}

interface KnowledgeBaseAnswer {
  answer: string;
  sources: SourceRef[];
}

const VECTOR_SEARCH_CANDIDATES = 100;

export class KnowledgeBaseService {
  private readonly embeddingProvider =
    new EmbeddingProviderFactory().getProvider();

  private vectorSearchWarned = false;

  private llm(): LlmProvider {
    return llmProviderFactory.getProvider();
  }

  async ask(
    question: string,
    userId?: string | null,
  ): Promise<KnowledgeBaseAnswer> {
    const query = question.trim();

    if (!query) {
      throw new AppError(400, "Question cannot be empty.");
    }

    const llm = this.llm();
    const queryVector =
      await this.embeddingProvider.embedQuery(query);

    const documentIds =
      await this.accessibleDocumentIds(userId);

    if (documentIds.length === 0) {
      return {
        answer: await llm.generateAnswer(query, []),
        sources: [],
      };
    }

    const { ranked, dimensionMismatches } =
      await this.retrieve(queryVector, documentIds);

    if (dimensionMismatches > 0) {
      console.warn(
        `Skipped ${dimensionMismatches} chunk(s) because their embedding dimensions did not match the query vector.`,
      );
    }

    if (ranked.length === 0) {
      return {
        answer: await llm.generateAnswer(query, []),
        sources: [],
      };
    }

    const names = await this.documentNames(ranked);
    const nameOf = (chunk: ScoredChunk) =>
      names.get(chunk.documentId) ?? "Knowledge base";

    const groups = this.groupSources(ranked, nameOf);

    const context = groups.map((group) => ({
      text: group.chunks
        .map((chunk) => chunk.content)
        .join("\n\n"),
      documentName: group.documentName,
      page: group.pageNumber,
    }));

    const answer = await llm.generateAnswer(query, context);

    return {
      answer,
      sources: this.citedSources(answer, groups),
    };
  }

  private async accessibleDocumentIds(
  userId?: string | null,
): Promise<string[]> {
  const scope: QueryFilter<DocumentEntity> = userId
    ? {
        $or: [{ userId: null }, { userId: new Types.ObjectId(userId) }],
        status: "completed",
      }
    : {
        userId: null,
        status: "completed",
      };

  const documents = await DocumentModel.find(scope, { _id: 1 }).lean();

  return documents.map((document) => document._id.toString());
}

  private async retrieve(
    queryVector: number[],
    documentIds: string[],
  ) {
    const options = {
      minSimilarity: this.minSimilarity(),
      topK: this.numberFromConfig("RAG_TOP_K", 6),
      maxPerDocument: this.numberFromConfig(
        "RAG_MAX_CHUNKS_PER_DOCUMENT",
        3,
      ),
      relevanceMargin: this.numberFromConfig(
        "RAG_RELEVANCE_MARGIN",
        0.04,
      ),
    };

    if (vectorIndexService.isReady()) {
      try {
        const candidates = await this.atlasVectorSearch(
          queryVector,
          documentIds,
        );

        return rankChunks(queryVector, candidates, options);
      } catch (error) {
        if (!this.vectorSearchWarned) {
          this.vectorSearchWarned = true;
          console.warn(
            "Atlas vector search failed. Falling back to cosine scan:",
            error,
          );
        }
      }
    }

    return rankChunks(
      queryVector,
      await this.loadChunks(documentIds),
      options,
    );
  }

  private async atlasVectorSearch(
    queryVector: number[],
    documentIds: string[],
  ): Promise<RawChunk[]> {
    const db = mongoose.connection.db;

    if (!db) {
      throw new Error("MongoDB is not connected.");
    }

    const rows = await db
      .collection("document_chunks")
      .aggregate([
        {
          $vectorSearch: {
            index: VECTOR_INDEX_NAME,
            path: "embedding",
            queryVector,
            numCandidates: Math.max(
              VECTOR_SEARCH_CANDIDATES,
              documentIds.length * 10,
            ),
            limit: VECTOR_SEARCH_CANDIDATES,
            filter: {
              documentId: {
                $in: documentIds.map(
                  (id) => new Types.ObjectId(id),
                ),
              },
            },
          },
        },
        {
          $project: {
            documentId: 1,
            content: 1,
            pageNumber: 1,
            embedding: 1,
          },
        },
      ])
      .toArray();

    return rows.map((row) => ({
      chunkId: String(row._id),
      documentId: String(row.documentId),
      content: String(row.content),
      pageNumber: Number(row.pageNumber),
      embedding: Array.isArray(row.embedding)
        ? (row.embedding as number[])
        : [],
    }));
  }

  private async loadChunks(
    documentIds: string[],
  ): Promise<RawChunk[]> {
    const chunks = await DocumentChunkModel.find({
      documentId: {
        $in: documentIds.map(
          (id) => new Types.ObjectId(id),
        ),
      },
    }).lean();

    return chunks.map((chunk) => ({
      chunkId: chunk._id.toString(),
      documentId: chunk.documentId.toString(),
      content: chunk.content,
      pageNumber: chunk.pageNumber,
      embedding: chunk.embedding,
    }));
  }

  private async documentNames(
    ranked: ScoredChunk[],
  ): Promise<Map<string, string>> {
    const ids = [
      ...new Set(ranked.map((chunk) => chunk.documentId)),
    ];

    const documents = await DocumentModel.find(
      {
        _id: {
          $in: ids.map((id) => new Types.ObjectId(id)),
        },
      },
      { fileName: 1 },
    ).lean();

    return new Map(
      documents.map((document) => [
        document._id.toString(),
        document.fileName,
      ]),
    );
  }

  private groupSources(
    ranked: ScoredChunk[],
    nameOf: (chunk: ScoredChunk) => string,
  ): SourceGroup[] {
    const groups: SourceGroup[] = [];
    const indexByKey = new Map<string, number>();

    for (const chunk of ranked) {
      const documentName = nameOf(chunk);
      const key = `${documentName}|${chunk.pageNumber}`;

      const existingIndex = indexByKey.get(key);

      if (existingIndex === undefined) {
        indexByKey.set(key, groups.length);

        groups.push({
          documentName,
          pageNumber: chunk.pageNumber,
          score: chunk.score,
          chunks: [chunk],
        });

        continue;
      }

      const group = groups[existingIndex]!;

      group.score = Math.max(group.score, chunk.score);
      group.chunks.push(chunk);
    }

    return groups;
  }

  private citedSources(
    answer: string,
    groups: SourceGroup[],
  ): SourceRef[] {
    const cited = new Set<number>();
    const pattern = /\[Source\s+(\d+)\]/g;

    let match: RegExpExecArray | null;

    while ((match = pattern.exec(answer)) !== null) {
      const index = Number(match[1]) - 1;

      if (
        Number.isInteger(index) &&
        index >= 0 &&
        index < groups.length
      ) {
        cited.add(index);
      }
    }

    // If the model returns no citation marker, show the top
    // retrieved source rather than returning an empty source list.
    const visibleIndexes =
      cited.size > 0
        ? [...cited].sort((a, b) => a - b)
        : groups.length > 0
          ? [0]
          : [];

    return visibleIndexes.map((index) => {
      const group = groups[index]!;

      return {
        name: group.documentName,
        page: group.pageNumber,
        relevance: similarityLabel(group.score),
      };
    });
  }

  private minSimilarity(): number {
    const configured = Number(
      process.env.RAG_MIN_SIMILARITY,
    );

    if (
      Number.isFinite(configured) &&
      configured > 0
    ) {
      return configured;
    }

    return this.embeddingProvider.defaultMinSimilarity;
  }

  private numberFromConfig(
    key: string,
    fallback: number,
  ): number {
    const value = Number(process.env[key]);

    return Number.isFinite(value) && value > 0
      ? value
      : fallback;
  }
}

export const knowledgeBaseService =
  new KnowledgeBaseService();
