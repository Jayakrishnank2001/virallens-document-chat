export const EMBEDDING_DIM = 1536;

export const CHUNK_TARGET_CHARS = 1000;
export const CHUNK_OVERLAP_CHARS = 200;

export interface PageText {
  pageNumber: number;
  text: string;
}

export interface ChunkSeed {
  content: string;
  pageNumber: number;
  chunkIndex: number;
}

const STOPWORDS = new Set([
  "a", "an", "the", "and", "but", "or", "nor", "so", "yet",
  "of", "to", "for", "in", "on", "at", "by", "with", "from",
  "as", "into", "onto", "over", "under", "is", "are", "was",
  "were", "be", "been", "being", "am", "do", "does", "did",
  "can", "could", "would", "should", "will", "shall", "may",
  "might", "must", "have", "has", "had", "not", "no", "yes",
  "how", "what", "when", "where", "who", "why", "which",
  "this", "that", "these", "those", "there", "here", "it",
  "its", "they", "them", "their", "your", "you", "we", "our",
  "us", "i", "he", "she", "his", "her", "me", "my", "all",
  "each", "some", "any", "more", "most", "other", "such",
  "only", "own", "same", "than", "too", "very",
]);

function normalizeToken(token: string): string | null {
  let word = token.toLowerCase();

  if (STOPWORDS.has(word)) {
    return null;
  }

  if (word.length > 4 && word.endsWith("ies")) {
    word = `${word.slice(0, -3)}y`;
  } else if (
    word.length > 3 &&
    word.endsWith("s") &&
    !word.endsWith("ss")
  ) {
    word = word.slice(0, -1);
  }

  return word;
}

/**
 * Offline mock embedding.
 * This is keyword-based, NOT semantic.
 */
export function embedText(text: string): number[] {
  const vector = new Array<number>(EMBEDDING_DIM).fill(0);

  const tokens = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];

  for (const token of tokens) {
    const word = normalizeToken(token);

    if (!word) continue;

    let hash = 2166136261;

    for (let i = 0; i < word.length; i++) {
      hash ^= word.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    const index = Math.abs(hash) % EMBEDDING_DIM;

    vector[index]! += 1;
  }

  const norm = Math.sqrt(
    vector.reduce((sum, value) => sum + value * value, 0)
  );

  return norm > 0
    ? vector.map((value) => value / norm)
    : vector;
}

export function cosineSimilarity(
  a: number[],
  b: number[]
): number {
  if (!Array.isArray(a) || !Array.isArray(b)) return 0;

  if (a.length === 0 || a.length !== b.length) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    const valueA = a[i] ?? 0;
    const valueB = b[i] ?? 0;

    dot += valueA * valueB;
    normA += valueA * valueA;
    normB += valueB * valueB;
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);

  if (denominator === 0) return 0;

  return dot / denominator;
}

export function similarityLabel(score: number): string {
  if (!Number.isFinite(score)) return "No match";

  const percentage = Math.min(
    99,
    Math.max(1, Math.round(score * 100))
  );

  return `${percentage}% match`;
}

function splitLongText(
  text: string,
  target: number,
  overlap: number
): string[] {
  const pieces: string[] = [];

  let start = 0;

  while (start < text.length) {
    let end = Math.min(start + target, text.length);

    if (end < text.length) {
      const window = text.slice(start, end);

      const sentenceEnds = [...window.matchAll(/[.!?]\s+/g)].map(
        (match) =>
          match.index === undefined
            ? -1
            : match.index + match[0].length
      );

      const boundary =
        sentenceEnds.length > 0
          ? Math.max(...sentenceEnds)
          : -1;

      if (boundary > target * 0.5) {
        end = start + boundary;
      }
    }

    const piece = text.slice(start, end).trim();

    if (piece) {
      pieces.push(piece);
    }

    if (end >= text.length) break;

    let next = Math.max(end - overlap, start + 1);

    while (
      next < end &&
      !/\s/.test(text[next - 1] ?? "")
    ) {
      next++;
    }

    start = next;
  }

  return pieces;
}

export function chunkPages(
  pages: PageText[],
  target = CHUNK_TARGET_CHARS,
  overlap = CHUNK_OVERLAP_CHARS
): ChunkSeed[] {
  const seeds: ChunkSeed[] = [];

  for (const page of pages) {
    const flat = page.text.replace(/\s+/g, " ").trim();

    if (!flat) continue;

    const pieces = splitLongText(flat, target, overlap);

    for (const piece of pieces) {
      seeds.push({
        content: piece,
        pageNumber: page.pageNumber,
        chunkIndex: seeds.length,
      });
    }
  }

  return seeds;
}