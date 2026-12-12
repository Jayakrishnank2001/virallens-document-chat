
import { cosineSimilarity } from "./embedding.util.js";

export interface RawChunk {
  chunkId: string;
  documentId: string;
  content: string;
  pageNumber: number;
  embedding: number[];
}

export interface ScoredChunk {
  chunkId: string;
  documentId: string;
  content: string;
  pageNumber: number;
  score: number;
}

export interface RankOptions {
  minSimilarity: number;
  topK: number;
  maxPerDocument: number;
  relevanceMargin?: number;
}

export interface RankResult {
  ranked: ScoredChunk[];
  dimensionMismatches: number;
}

export function rankChunks(
  queryVector: number[],
  candidates: RawChunk[],
  options: RankOptions,
): RankResult {
  let dimensionMismatches = 0;
  const scored: ScoredChunk[] = [];

  for (const candidate of candidates) {
    if (candidate.embedding.length !== queryVector.length) {
      dimensionMismatches += 1;
      continue;
    }

    const score = cosineSimilarity(queryVector, candidate.embedding);

    if (!Number.isFinite(score)) continue;

    scored.push({
      chunkId: candidate.chunkId,
      documentId: candidate.documentId,
      content: candidate.content,
      pageNumber: candidate.pageNumber,
      score,
    });
  }

  scored.sort((a, b) => b.score - a.score);

  const perDocument = new Map<string, number>();
  const ranked: ScoredChunk[] = [];

  for (const chunk of scored) {
    if (chunk.score < options.minSimilarity) break;

    if (
      options.relevanceMargin !== undefined &&
      ranked.length > 0 &&
      chunk.score < ranked[0]!.score - options.relevanceMargin
    ) {
      break;
    }

    const used = perDocument.get(chunk.documentId) ?? 0;

    if (used >= options.maxPerDocument) continue;

    perDocument.set(chunk.documentId, used + 1);
    ranked.push(chunk);

    if (ranked.length >= options.topK) break;
  }

  return { ranked, dimensionMismatches };
}
