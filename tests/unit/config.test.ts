import { afterEach, describe, expect, it, vi } from "vitest";
import { loadConfig } from "@/lib/rag/config";

afterEach(() => vi.unstubAllEnvs());

describe("loadConfig", () => {
  it("uses safe defaults", () => {
    vi.stubEnv("RAG_PROVIDER", "");
    vi.stubEnv("RAG_MIN_SCORE", "");
    vi.stubEnv("OPENAI_CHAT_MODEL", "");
    delete process.env.RAG_PROVIDER;
    delete process.env.OPENAI_CHAT_MODEL;
    const c = loadConfig();
    expect(c).toMatchObject({ provider: "openai", embeddingModel: "text-embedding-3-small", minScore: 0.3, topK: 4 });
  });
  it.each([
    ["RAG_PROVIDER", "anthropic"],
    ["RAG_MIN_SCORE", "abc"],
    ["RAG_MIN_SCORE", "2"],
    ["RAG_TOP_K", "0"],
    ["RAG_TOP_K", "2.5"],
  ])("rejects %s=%s", (name, value) => {
    vi.stubEnv(name, value);
    expect(() => loadConfig()).toThrow(name);
  });
});
