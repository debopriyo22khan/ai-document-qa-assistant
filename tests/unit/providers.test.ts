import { afterEach, describe, expect, it, vi } from "vitest";

const created: { kind: string; opts: Record<string, unknown> }[] = [];

vi.mock("@langchain/openai", () => ({
  OpenAIEmbeddings: class {
    constructor(opts: Record<string, unknown>) {
      created.push({ kind: "embeddings", opts });
    }
    embedDocuments = async (texts: string[]) => texts.map(() => [0.1, 0.2]);
    embedQuery = async () => [0.3, 0.4];
  },
  ChatOpenAI: class {
    constructor(opts: Record<string, unknown>) {
      created.push({ kind: "chat", opts });
    }
    invoke = async (messages: { content: string }[]) => ({
      text: `got ${messages.length} messages, user said: ${messages[1].content}`,
    });
  },
}));

const { getProviders, MissingApiKeyError, tokenize } = await import("@/lib/rag/providers");
const { loadConfig } = await import("@/lib/rag/config");

afterEach(() => {
  vi.unstubAllEnvs();
  created.length = 0;
});

describe("OpenAI providers (LangChain mocked: no network)", () => {
  it("passes the configured models and the key from the environment", async () => {
    vi.stubEnv("RAG_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "  sk-test-123  ");
    vi.stubEnv("OPENAI_CHAT_MODEL", "my-chat-model");
    const { embedder, chat } = getProviders(loadConfig());
    expect(created).toEqual([
      { kind: "embeddings", opts: expect.objectContaining({ model: "text-embedding-3-small", apiKey: "sk-test-123" }) },
      { kind: "chat", opts: expect.objectContaining({ model: "my-chat-model", apiKey: "sk-test-123" }) },
    ]);
    expect(await embedder.embedDocuments(["a", "b"])).toHaveLength(2);
    expect(await embedder.embedQuery("q")).toEqual([0.3, 0.4]);
    expect(await chat.complete("sys", "hello")).toBe("got 2 messages, user said: hello");
  });

  it("refuses to start without a key", () => {
    vi.stubEnv("RAG_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "");
    expect(() => getProviders(loadConfig())).toThrow(MissingApiKeyError);
  });
});

describe("tokenize (fake embedder)", () => {
  it("lower-cases, drops stopwords and trims simple suffixes", () => {
    expect(tokenize("What is the Testing of APIs?")).toEqual(["test", "apis"]);
  });
});
