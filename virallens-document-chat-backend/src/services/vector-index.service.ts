
import mongoose from "mongoose";
import { EMBEDDING_DIM } from "../utils/embedding.util.js";

export const VECTOR_INDEX_NAME =
  "document_chunks_vector_index";

const VECTOR_INDEX_DEFINITION = {
  fields: [
    {
      type: "vector",
      path: "embedding",
      numDimensions: EMBEDDING_DIM,
      similarity: "cosine",
    },
    {
      type: "filter",
      path: "documentId",
    },
  ],
};

interface SearchIndexInfo {
  name: string;
  status?: string;
  queryable?: boolean;
}

export class VectorIndexService {
  private ready = false;

  isReady(): boolean {
    return this.ready;
  }

  async ensureIndex(): Promise<boolean> {
    const db = mongoose.connection.db;

    if (!db) {
      console.warn(
        "MongoDB is not connected. Skipping vector index check.",
      );
      this.ready = false;
      return false;
    }

    const collection = db.collection("document_chunks");

    try {
      const indexes = (await collection
        .listSearchIndexes()
        .toArray()) as unknown as SearchIndexInfo[];

      const existing = indexes.find(
        (index) => index.name === VECTOR_INDEX_NAME,
      );

      if (!existing) {
        await collection.createSearchIndex({
          name: VECTOR_INDEX_NAME,
          type: "vectorSearch",
          definition: VECTOR_INDEX_DEFINITION,
        });

        this.ready = false;

        console.log(
          `Creating Atlas Vector Search index "${VECTOR_INDEX_NAME}". ` +
            "The application will use cosine-scan retrieval until it is ready.",
        );

        return false;
      }

      this.ready =
        existing.queryable === true ||
        existing.status === "READY";

      console.log(
        this.ready
          ? `Atlas Vector Search index "${VECTOR_INDEX_NAME}" is ready.`
          : `Atlas Vector Search index is ${existing.status ?? "not ready"}. Using cosine scan.`,
      );

      return this.ready;
    } catch (error) {
      this.ready = false;

      console.warn(
        "Atlas Vector Search is unavailable. Using cosine scan instead:",
        error,
      );

      return false;
    }
  }
}

export const vectorIndexService = new VectorIndexService();
