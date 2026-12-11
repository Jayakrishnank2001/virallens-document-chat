import { GoogleGenAI } from "@google/genai";

import {
  EMBEDDING_DIM,
  embedText,
} from "../utils/embedding.util.js";

type GeminiTaskType =
  | "RETRIEVAL_QUERY"
  | "RETRIEVAL_DOCUMENT";

export interface EmbeddingProvider {
  readonly name: string;
  readonly dimensions: number;
  readonly defaultMinSimilarity: number;

  embedQuery(text: string): Promise<number[]>;

  embedDocuments(texts: string[]): Promise<number[][]>;
}

export function assertVectorWidth(
  vector: number[],
  expected: number,
  context: string
): void {
  const actual = Array.isArray(vector)
    ? vector.length
    : "none";

  if (actual !== expected) {
    throw new Error(
      `${context}: expected ${expected}-dimension embedding, received ${actual}.`
    );
  }
}

export class MockEmbeddingProvider
  implements EmbeddingProvider
{
  readonly name = "MockEmbeddingProvider";
  readonly dimensions = EMBEDDING_DIM;
  readonly defaultMinSimilarity = 0.12;

  async embedQuery(text: string): Promise<number[]> {
    return embedText(text);
  }

  async embedDocuments(
    texts: string[]
  ): Promise<number[][]> {
    return texts.map((text) => embedText(text));
  }
}

const GEMINI_BATCH_SIZE = 32;
const MAX_RETRIES = 3;

export class GeminiEmbeddingProvider
  implements EmbeddingProvider
{
  readonly name = "GeminiEmbeddingProvider";
  readonly dimensions = EMBEDDING_DIM;

  readonly defaultMinSimilarity: number;

  private readonly ai: GoogleGenAI;
  private readonly model: string;

  constructor() {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not configured");
    }

    this.ai = new GoogleGenAI({ apiKey });

    this.model =
      process.env.GEMINI_EMBEDDING_MODEL ??
      "gemini-embedding-001";

    this.defaultMinSimilarity = Number(
      process.env.RAG_MIN_SIMILARITY ?? 0.5
    );
  }

  async embedQuery(text: string): Promise<number[]> {
    const vectors = await this.embed(
      [text],
      "RETRIEVAL_QUERY"
    );

    const vector = vectors[0];

    if (!vector) {
      throw new Error("Gemini returned no query embedding");
    }

    assertVectorWidth(
      vector,
      this.dimensions,
      "Gemini embedQuery"
    );

    return vector;
  }

  async embedDocuments(
    texts: string[]
  ): Promise<number[][]> {
    if (texts.length === 0) return [];

    const vectors: number[][] = [];

    for (
      let i = 0;
      i < texts.length;
      i += GEMINI_BATCH_SIZE
    ) {
      const batch = texts.slice(
        i,
        i + GEMINI_BATCH_SIZE
      );

      const batchVectors = await this.embed(
        batch,
        "RETRIEVAL_DOCUMENT"
      );

      vectors.push(...batchVectors);
    }

    if (vectors.length !== texts.length) {
      throw new Error(
        `Gemini returned ${vectors.length} embeddings for ${texts.length} documents`
      );
    }

    for (const vector of vectors) {
      assertVectorWidth(
        vector,
        this.dimensions,
        "Gemini embedDocuments"
      );
    }

    return vectors;
  }

  private async embed(
    contents: string[],
    taskType: GeminiTaskType
  ): Promise<number[][]> {
    let lastError: unknown;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const response = await this.ai.models.embedContent({
          model: this.model,
          contents,
          config: {
            taskType,
            outputDimensionality: this.dimensions,
          },
        });

        return (response.embeddings ?? []).map(
          (embedding) => embedding.values ?? []
        );
      } catch (error) {
        lastError = error;

        if (attempt < MAX_RETRIES) {
          await new Promise((resolve) =>
            setTimeout(resolve, attempt * 1000)
          );
        }
      }
    }

    throw new Error(
      `Gemini embedding request failed after ${MAX_RETRIES} attempts: ${
        lastError instanceof Error
          ? lastError.message
          : "Unknown error"
      }`
    );
  }
}

export class EmbeddingProviderFactory {
  private cachedProvider: EmbeddingProvider | null = null;
  private cachedKey: string | null = null;

  private readonly mockProvider = new MockEmbeddingProvider();

  getProvider(): EmbeddingProvider {
    const model =
      process.env.GEMINI_EMBEDDING_MODEL ??
      "gemini-embedding-001";

    const hasApiKey = Boolean(process.env.GEMINI_API_KEY);

    const cacheKey = hasApiKey
      ? `gemini:${model}`
      : "mock";

    if (
      this.cachedProvider &&
      this.cachedKey === cacheKey
    ) {
      return this.cachedProvider;
    }

    if (hasApiKey) {
      this.cachedProvider = new GeminiEmbeddingProvider();
    } else {
      console.warn(
        "Using MockEmbeddingProvider. Retrieval will be keyword-based, not semantic."
      );

      this.cachedProvider = this.mockProvider;
    }

    this.cachedKey = cacheKey;

    return this.cachedProvider;
  }
}

export const embeddingProviderFactory =
  new EmbeddingProviderFactory();