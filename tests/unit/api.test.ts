import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearIndexCache } from "@/lib/rag/index-store";
import { handleAsk, handleStatus } from "@/lib/server/ask-handler";
import { resetRateLimit } from "@/lib/server/rate-limit";
import { buildTestIndex } from "./helpers";

let indexPath: string;

beforeAll(async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "rag-"));
  indexPath = path.join(dir, "index.json");
  await writeFile(indexPath, JSON.stringify(await buildTestIndex()));
});

beforeEach(() => {
  vi.stubEnv("RAG_PROVIDER", "fake");
  vi.stubEnv("RAG_INDEX_PATH", indexPath);
  vi.stubEnv("RAG_MIN_SCORE", "0.3");
  clearIndexCache();
  resetRateLimit();
});

afterEach(() => vi.unstubAllEnvs());

const post = (body: unknown, ip = "1.2.3.4") =>
  handleAsk(
    new Request("http://test/api/ask", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

describe("POST /api/ask", () => {
  it("returns an answer with sources", async () => {
    const res = await post({ question: "How long do cats sleep?" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const data = await res.json();
    expect(data.status).toBe("answered");
    expect(data.sources.length).toBeGreaterThan(0);
  });

  it("returns the fallback for out-of-scope questions", async () => {
    const data = await (await post({ question: "Who won the 1998 World Cup?" })).json();
    expect(data.status).toBe("low_confidence");
    expect(data.answer).toMatch(/I don't know/);
  });

  it.each([
    [{}, /string/],
    [{ question: "hi" }, /at least 3/],
    [{ question: "x".repeat(501) }, /500/],
    ["not json", /JSON/],
  ])("rejects bad input %j with 400", async (body, message) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(message);
  });

  it("rate-limits one client without affecting another", async () => {
    vi.stubEnv("RAG_RATE_LIMIT", "2");
    await post({ question: "cats?" });
    await post({ question: "cats?" });
    const blocked = await post({ question: "cats?" });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBeTruthy();
    expect((await post({ question: "cats?" }, "5.6.7.8")).status).toBe(200);
  });

  it("returns 503 with a helpful message when the index is missing", async () => {
    vi.stubEnv("RAG_INDEX_PATH", "/nope/index.json");
    const res = await post({ question: "How long do cats sleep?" });
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/npm run ingest/);
  });

  it("returns 503 when the OpenAI key is missing (and never leaks details)", async () => {
    vi.stubEnv("RAG_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "");
    // the test index was built with the fake model, so point the expected model at it
    vi.stubEnv("OPENAI_EMBEDDING_MODEL", "fake-hash-embedding");
    const res = await post({ question: "How long do cats sleep?" });
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/OPENAI_API_KEY is not set/);
  });

  it("detects an index built with a different embedding model", async () => {
    vi.stubEnv("RAG_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    const res = await post({ question: "How long do cats sleep?" });
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/text-embedding-3-small/);
  });
});

describe("GET /api/status", () => {
  it("reports documents and models when ready", async () => {
    const data = await (await handleStatus()).json();
    expect(data).toMatchObject({ ready: true, documents: ["pets.md", "space.md"] });
  });
  it("reports not ready with a reason", async () => {
    vi.stubEnv("RAG_INDEX_PATH", "/nope/index.json");
    const data = await (await handleStatus()).json();
    expect(data.ready).toBe(false);
    expect(data.error).toMatch(/ingest/);
  });
});
