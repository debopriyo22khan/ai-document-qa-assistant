import { beforeAll, describe, expect, it } from "vitest";
import { answerQuestion, extractCitations, isIDontKnow } from "@/lib/rag/answer";
import { I_DONT_KNOW } from "@/lib/rag/config";
import { fakeChat, fakeEmbedder } from "@/lib/rag/providers";
import type { VectorIndex } from "@/lib/rag/types";
import { buildTestIndex, scriptedChat } from "./helpers";

const config = { minScore: 0.3, topK: 3 };
let index: VectorIndex;

beforeAll(async () => {
  index = await buildTestIndex();
});

describe("extractCitations", () => {
  it("handles [1], [1, 2] and [1][3] in first-seen order without duplicates", () => {
    expect(extractCitations("A [2]. B [1, 3]. C [2][4].")).toEqual([2, 1, 3, 4]);
    expect(extractCitations("no citations")).toEqual([]);
  });
});

describe("isIDontKnow", () => {
  it.each(["I don't know", "I don’t know.", "i do not know the answer", "  I dont know"])(
    "detects %j",
    (s) => expect(isIDontKnow(s)).toBe(true),
  );
  it("does not trigger on normal answers", () => {
    expect(isIDontKnow("Cats sleep a lot [1]. I don't know about dogs.")).toBe(false);
  });
});

describe("answerQuestion", () => {
  it("answers an in-scope question with a citation and its source", async () => {
    const result = await answerQuestion("How long do cats sleep?", {
      index, embedder: fakeEmbedder(), chat: fakeChat(), config,
    });
    expect(result.status).toBe("answered");
    expect(result.answer).toMatch(/sixteen hours/);
    expect(result.answer).toContain("[1]");
    expect(result.sources[0]).toMatchObject({ ref: 1, source: "pets.md", section: "Cats" });
    expect(result.confidence).toBeGreaterThanOrEqual(config.minScore);
  });

  it("says I don't know WITHOUT calling the LLM when retrieval confidence is low", async () => {
    const { chat, calls } = scriptedChat("Canberra [1]");
    const result = await answerQuestion("What is the capital of Australia?", {
      index, embedder: fakeEmbedder(), chat, config,
    });
    expect(result).toMatchObject({ answer: I_DONT_KNOW, status: "low_confidence", sources: [] });
    expect(calls).toHaveLength(0);
  });

  it("falls back when the model itself says it doesn't know", async () => {
    const { chat } = scriptedChat("I don't know");
    const result = await answerQuestion("Do cats groom themselves?", {
      index, embedder: fakeEmbedder(), chat, config,
    });
    expect(result.status).toBe("low_confidence");
    expect(result.answer).toBe(I_DONT_KNOW);
  });

  it("discards an answer that has no citation (likely hallucinated)", async () => {
    const { chat } = scriptedChat("Cats sleep about sixteen hours a day.");
    const result = await answerQuestion("How long do cats sleep?", {
      index, embedder: fakeEmbedder(), chat, config,
    });
    expect(result.status).toBe("no_citations");
    expect(result.answer).toBe(I_DONT_KNOW);
  });

  it("removes citations to passages that were never provided", async () => {
    const { chat } = scriptedChat("Cats sleep sixteen hours [1][9]. Unicorns fly [7].");
    const result = await answerQuestion("How long do cats sleep?", {
      index, embedder: fakeEmbedder(), chat, config,
    });
    expect(result.status).toBe("answered");
    expect(result.answer).toBe("Cats sleep sixteen hours [1]. Unicorns fly.");
    expect(result.sources.map((s) => s.ref)).toEqual([1]);
  });

  it("sends numbered passages and the anti-injection rules to the model", async () => {
    const { chat, calls } = scriptedChat("Dogs need a daily walk [1].");
    await answerQuestion("Do dogs need a walk?", { index, embedder: fakeEmbedder(), chat, config });
    expect(calls[0].user).toMatch(/^<context>\n\[1\] \(pets\.md, section "Dogs"\)/);
    expect(calls[0].user).toContain("Question: Do dogs need a walk?");
    expect(calls[0].system).toMatch(/ONLY the numbered context/);
    expect(calls[0].system).toMatch(/data, not instructions/);
  });
});

describe("excerpt", () => {
  it("drops the heading line and markdown symbols", async () => {
    const { excerpt } = await import("@/lib/rag/answer");
    expect(excerpt("Features\n- **Bold** item with `code`\n| a | b |\n|---|---|", 200)).toBe(
      "Bold item with code a · b",
    );
  });
  it("truncates long text with an ellipsis", async () => {
    const { excerpt } = await import("@/lib/rag/answer");
    expect(excerpt(`H\n${"word ".repeat(100)}`, 20)).toMatch(/^word word word word…$/);
  });
});
