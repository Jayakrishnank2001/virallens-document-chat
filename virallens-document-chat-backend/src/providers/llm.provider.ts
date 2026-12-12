
import { GoogleGenAI } from "@google/genai";
import {
  toFriendlyGeminiError,
  withGeminiRetry,
} from "../utils/gemini-retry.util.js";

export interface LlmContext {
  text: string;
  documentName: string;
  page: number;
}

export interface LlmProvider {
  generateAnswer(
    question: string,
    context: LlmContext[],
  ): Promise<string>;
}

export class MockLlmProvider implements LlmProvider {
  async generateAnswer(
    question: string,
    context: LlmContext[],
  ): Promise<string> {
    if (context.length === 0) {
      return `I searched the available documents but could not find a direct match for "${question}". Try rephrasing your question or check that the relevant document has finished processing.`;
    }

    const answer = context.map((item) => item.text).join("\n\n");

    return `## Answer\n\n${answer}\n\nThis answer is based on the retrieved source documents.`;
  }
}

export class GeminiLlmProvider implements LlmProvider {
  private readonly ai: GoogleGenAI;
  private readonly model: string;

  constructor() {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      throw new Error(
        "GEMINI_API_KEY is missing. Cannot initialize Gemini provider.",
      );
    }

    this.ai = new GoogleGenAI({ apiKey });
    this.model =
      process.env.GEMINI_CHAT_MODEL ?? "gemini-2.5-flash";

    console.log(`Gemini LLM provider initialized: ${this.model}`);
  }

  async generateAnswer(
    question: string,
    context: LlmContext[],
  ): Promise<string> {
    const contextText = context
      .map(
        (item, index) =>
          `[Source ${index + 1}: ${item.documentName}, page ${item.page}]\n${item.text}`,
      )
      .join("\n\n");

    const systemPrompt = `You are a helpful document question-answering assistant.

Answer the user's question using ONLY the supplied document context.

Rules:
- Do not use outside knowledge.
- If the answer is not present in the context, clearly say that the documents do not contain enough information.
- Cite relevant sources inline using [Source N].
- Only cite sources that directly support the statement.
- Never invent document names, page numbers, quotations, or facts.
- If one source is sufficient, do not cite unrelated sources.
- Be concise, clear, and helpful.
- If the question asks for information that is not in the context, do not guess.

Document context:
${contextText || "(No relevant document context was found.)"}`;

    try {
      const response = await withGeminiRetry(
        () =>
          this.ai.models.generateContent({
            model: this.model,
            contents: `Question: ${question}\n\nDocument context:\n${contextText || "(No matching documents were found.)"}`,
            config: {
              systemInstruction: systemPrompt,
              temperature: 0.1,
              maxOutputTokens: 4096,
            },
          }),
        { operation: `Gemini chat (${this.model})` },
      );

      return response.text?.trim() || "No answer was generated.";
    } catch (error) {
      toFriendlyGeminiError(error, `Gemini chat (${this.model})`);
    }
  }
}

export class LlmProviderFactory {
  private cachedProvider: LlmProvider | null = null;
  private cachedKey: string | null = null;

  getProvider(): LlmProvider {
    const hasApiKey = Boolean(process.env.GEMINI_API_KEY);
    const model =
      process.env.GEMINI_CHAT_MODEL ?? "gemini-2.5-flash";
    const cacheKey = hasApiKey ? `gemini:${model}` : "mock";

    if (
      this.cachedProvider &&
      this.cachedKey === cacheKey
    ) {
      return this.cachedProvider;
    }

    if (hasApiKey) {
      console.log(`Using Gemini LLM provider (${model})`);
      this.cachedProvider = new GeminiLlmProvider();
    } else {
      console.warn("GEMINI_API_KEY is not configured. Using mock LLM.");
      this.cachedProvider = new MockLlmProvider();
    }

    this.cachedKey = cacheKey;

    return this.cachedProvider;
  }
}

export const llmProviderFactory = new LlmProviderFactory();
