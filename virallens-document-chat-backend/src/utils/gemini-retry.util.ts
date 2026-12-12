
import { AppError } from "../services/auth.service.js";

export interface GeminiRetryOptions {
  maxAttempts?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  operation?: string;
}

const DEFAULT_MAX_ATTEMPTS = 4;
const DEFAULT_INITIAL_DELAY_MS = 1000;
const DEFAULT_MAX_DELAY_MS = 15000;

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export function isRetryableGeminiError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;

  const err = error as Record<string, unknown>;
  const nested =
    err.error && typeof err.error === "object"
      ? (err.error as Record<string, unknown>)
      : undefined;

  const status =
    typeof err.status === "number"
      ? err.status
      : typeof nested?.code === "number"
        ? nested.code
        : typeof err.code === "number"
          ? err.code
          : undefined;

  if ([429, 500, 503].includes(status ?? 0)) return true;

  const values = [
    err.status,
    err.code,
    err.message,
    nested?.status,
    nested?.code,
    nested?.message,
  ];

  const haystack = values
    .filter((value): value is string | number =>
      typeof value === "string" || typeof value === "number",
    )
    .join(" ")
    .toLowerCase();

  return [
    "resource_exhausted",
    "unavailable",
    "overloaded",
    "high demand",
    "try again later",
    "rate limit",
    "quota",
    "429",
    "503",
  ].some((term) => haystack.includes(term));
}

export async function withGeminiRetry<T>(
  fn: () => Promise<T>,
  options: GeminiRetryOptions = {},
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const initialDelayMs =
    options.initialDelayMs ?? DEFAULT_INITIAL_DELAY_MS;
  const maxDelayMs = options.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
  const operation = options.operation ?? "Gemini request";

  let attempt = 0;

  while (true) {
    attempt += 1;

    try {
      return await fn();
    } catch (error) {
      if (!isRetryableGeminiError(error) || attempt >= maxAttempts) {
        throw error;
      }

      const exponential = Math.min(
        initialDelayMs * 2 ** (attempt - 1),
        maxDelayMs,
      );
      const delay = exponential + Math.floor(Math.random() * 500);

      console.warn(
        `${operation} failed temporarily. Attempt ${attempt}/${maxAttempts}; retrying in ${delay}ms.`,
      );

      await sleep(delay);
    }
  }
}

export function toFriendlyGeminiError(
  error: unknown,
  operation: string,
): never {
  if (isRetryableGeminiError(error)) {
    throw new AppError(
      503,
      "The AI model is currently experiencing high demand. Please wait a moment and try again.",
    );
  }

  console.error(`${operation} failed:`, error);
  throw error;
}
