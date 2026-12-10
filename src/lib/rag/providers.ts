import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import type { RagConfig } from "./config";
import type { ChatModel, Embedder } from "./types";

export class MissingApiKeyError extends Error {
  constructor() {
    super(
      "OPENAI_API_KEY is not set. Add it to .env.local (local) or to the project's " +
        "Environment Variables (Vercel). Never commit it to git.",
    );
    this.name = "MissingApiKeyError";
  }
}

function requireApiKey(): string {
  const key = process.env.OPENAI_API_KEY;
  if (!key || key.trim() === "") throw new MissingApiKeyError();
  return key.trim();
}

/** OpenAI embeddings through LangChain.js. Batches requests and retries on rate limits. */
export function openAIEmbedder(model: string): Embedder {
  const embeddings = new OpenAIEmbeddings({
    model,
    apiKey: requireApiKey(),
    batchSize: 128,
    maxRetries: 3,
  });
  return {
    embedDocuments: (texts) => embeddings.embedDocuments(texts),
    embedQuery: (text) => embeddings.embedQuery(text),
  };
}

export function openAIChat(model: string): ChatModel {
  const llm = new ChatOpenAI({ model, apiKey: requireApiKey(), maxRetries: 2, timeout: 30_000 });
  return {
    async complete(system, user) {
      const response = await llm.invoke([new SystemMessage(system), new HumanMessage(user)]);
      return response.text;
    },
  };
}

// ---------------------------------------------------------------------------
// Fake providers: deterministic, offline, free. Used by unit tests, CI and the
// end-to-end UI test (RAG_PROVIDER=fake). They are NOT used in production.
// ---------------------------------------------------------------------------

const STOPWORDS = new Set(
  "a an and are as at be by can do does for from how i in is it its of on or that the this to was what when where which who why with you your".split(
    " ",
  ),
);

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map((t) => (t.length > 4 ? t.replace(/(ing|ed|es|s)$/, "") : t));
}

function hashToken(token: string, dims: number): number {
  let h = 2166136261;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % dims;
}

/** Bag-of-words vector with the hashing trick: shared words give a high cosine score. */
export function fakeEmbedder(dims = 512): Embedder {
  const embed = (text: string) => {
    const v = new Array<number>(dims).fill(0);
    for (const token of tokenize(text)) v[hashToken(token, dims)] += 1;
    return v;
  };
  return {
    embedDocuments: async (texts) => texts.map(embed),
    embedQuery: async (text) => embed(text),
  };
}

/** Answers with the first sentence of context block [1] and cites it. */
export function fakeChat(): ChatModel {
  return {
    async complete(_system, user) {
      const match = /\[1\][^\n]*\n([\s\S]*?)(?:\n\[2\]|\n<\/context>)/.exec(user);
      if (!match) return "I don't know";
      const line =
        match[1]
          .split("\n")
          .slice(1)
          .map((l) => l.replace(/^\s*(?:[-*>#]|\d+\.)\s*/, "").replace(/\*\*|`/g, "").trim())
          .find((l) => l.length > 20) ?? "";
      const sentence = line.split(/(?<=[.!?])\s/)[0].slice(0, 300);
      return sentence ? `${sentence} [1]` : "I don't know";
    },
  };
}

export function getProviders(config: RagConfig): { embedder: Embedder; chat: ChatModel } {
  if (config.provider === "fake") return { embedder: fakeEmbedder(), chat: fakeChat() };
  return { embedder: openAIEmbedder(config.embeddingModel), chat: openAIChat(config.chatModel) };
}
