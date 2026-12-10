/**
 * All tunable settings come from environment variables, so nothing secret or
 * model-specific is hard-coded. API keys are read only on the server.
 */

function numberFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new Error(`${name} must be a number, got "${raw}"`);
  }
  return value;
}

export type ProviderName = "openai" | "fake";

export interface RagConfig {
  provider: ProviderName;
  embeddingModel: string;
  chatModel: string;
  /** Minimum cosine similarity of the best chunk; below it we answer "I don't know". */
  minScore: number;
  /** How many chunks are retrieved and handed to the LLM. */
  topK: number;
  chunkSize: number;
  chunkOverlap: number;
  indexPath: string;
  documentsDir: string;
}

export function loadConfig(): RagConfig {
  const provider = (process.env.RAG_PROVIDER ?? "openai") as ProviderName;
  if (provider !== "openai" && provider !== "fake") {
    throw new Error(`RAG_PROVIDER must be "openai" or "fake", got "${provider}"`);
  }
  const minScore = numberFromEnv("RAG_MIN_SCORE", provider === "fake" ? 0.2 : 0.3);
  const topK = numberFromEnv("RAG_TOP_K", 4);
  if (minScore < -1 || minScore > 1) throw new Error("RAG_MIN_SCORE must be between -1 and 1");
  if (!Number.isInteger(topK) || topK < 1 || topK > 20) {
    throw new Error("RAG_TOP_K must be an integer from 1 to 20");
  }
  return {
    provider,
    embeddingModel:
      provider === "fake"
        ? "fake-hash-embedding"
        : (process.env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small"),
    chatModel: process.env.OPENAI_CHAT_MODEL ?? "gpt-5.4-mini",
    minScore,
    topK,
    chunkSize: numberFromEnv("RAG_CHUNK_SIZE", 1000),
    chunkOverlap: numberFromEnv("RAG_CHUNK_OVERLAP", 150),
    indexPath: process.env.RAG_INDEX_PATH ?? "data/index.json",
    documentsDir: process.env.RAG_DOCUMENTS_DIR ?? "documents",
  };
}

export const I_DONT_KNOW =
  "I don't know. I couldn't find this in the documents I have, so I won't guess.";
