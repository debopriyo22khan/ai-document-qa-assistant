import { describe, expect, it } from "vitest";
import { buildIndex, cosineSimilarity, parseIndex, searchIndex } from "@/lib/rag/vector-store";
import type { IndexedChunk } from "@/lib/rag/types";

const chunk = (id: string, embedding: number[]): IndexedChunk => ({
  id, source: "a.md", section: "S", text: id, hash: id, embedding,
});

describe("cosineSimilarity", () => {
  it("is 1 for the same direction and 0 for orthogonal vectors", () => {
    expect(cosineSimilarity([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
    expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1);
  });
  it("returns 0 for a zero vector instead of NaN", () => {
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
  });
  it("throws on length mismatch", () => {
    expect(() => cosineSimilarity([1], [1, 2])).toThrow(/mismatch/);
  });
});

describe("searchIndex", () => {
  const index = buildIndex(
    [chunk("x", [1, 0, 0]), chunk("y", [0, 1, 0]), chunk("xy", [1, 1, 0])],
    "m",
  );
  it("returns the k most similar chunks, best first", () => {
    const hits = searchIndex(index, [1, 0.1, 0], 2);
    expect(hits.map((h) => h.chunk.id)).toEqual(["x", "xy"]);
    expect(hits[0].score).toBeGreaterThan(hits[1].score);
  });
  it("rejects a query from a different embedding model", () => {
    expect(() => searchIndex(index, [1, 0], 2)).toThrow(/dimensions/);
  });
});

describe("buildIndex / parseIndex", () => {
  it("rejects mixed embedding sizes", () => {
    expect(() => buildIndex([chunk("a", [1]), chunk("b", [1, 2])], "m")).toThrow();
  });
  it("round-trips through JSON and rejects junk", () => {
    const index = buildIndex([chunk("a", [1, 2])], "m");
    expect(parseIndex(JSON.stringify(index)).dimensions).toBe(2);
    expect(() => parseIndex('{"hello":1}')).toThrow(/ingest/);
  });
});
