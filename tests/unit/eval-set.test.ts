/**
 * Runs the curated question set offline (fake embeddings) on every commit.
 * It can't judge answer quality - that needs the real LLM (`npm run eval`) -
 * but it catches regressions in chunking and retrieval, and checks that clearly
 * off-topic questions are stopped by the confidence threshold.
 */
import { readFile } from "node:fs/promises";
import { beforeAll, describe, expect, it } from "vitest";
import { answerQuestion } from "@/lib/rag/answer";
import { ingestDocuments, loadDocuments } from "@/lib/rag/ingest";
import { fakeChat, fakeEmbedder } from "@/lib/rag/providers";
import { searchIndex } from "@/lib/rag/vector-store";
import type { VectorIndex } from "@/lib/rag/types";

interface Q { id: string; expect: "answer" | "idk"; question: string; source?: string }

let index: VectorIndex;
let questions: Q[];
const embedder = fakeEmbedder();
const config = { minScore: 0.2, topK: 4 };

beforeAll(async () => {
  questions = JSON.parse(await readFile("evals/questions.json", "utf8")).questions;
  ({ index } = await ingestDocuments(await loadDocuments("documents"), embedder, {
    embeddingModel: "fake-hash-embedding",
    chunkSize: 1000,
    chunkOverlap: 150,
  }));
});

describe("curated eval set (offline)", () => {
  it("has both in-scope and out-of-scope questions with unique ids", () => {
    expect(questions.filter((q) => q.expect === "answer").length).toBeGreaterThanOrEqual(10);
    expect(questions.filter((q) => q.expect === "idk").length).toBeGreaterThanOrEqual(5);
    expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length);
  });

  it("retrieves a chunk from the expected document for every in-scope question", async () => {
    const misses: string[] = [];
    for (const q of questions.filter((x) => x.expect === "answer")) {
      const top = searchIndex(index, await embedder.embedQuery(q.question), config.topK);
      if (!top.some((t) => t.chunk.source.startsWith(q.source!))) misses.push(q.id);
    }
    expect(misses).toEqual([]);
  });

  it("falls back to I don't know for clearly off-topic questions", async () => {
    for (const q of questions.filter((x) => x.id.startsWith("oos-"))) {
      const r = await answerQuestion(q.question, { index, embedder, chat: fakeChat(), config });
      expect(r.status, q.id).toBe("low_confidence");
    }
  });
});
