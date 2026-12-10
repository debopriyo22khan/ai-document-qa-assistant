import { describe, expect, it } from "vitest";
import { chunkDocuments, splitIntoSections } from "@/lib/rag/chunking";

describe("splitIntoSections", () => {
  it("splits at headings and keeps the heading name", () => {
    const s = splitIntoSections("intro text\n# One\nfirst\n## Two\nsecond", "doc");
    expect(s).toEqual([
      { heading: "doc", body: "intro text" },
      { heading: "One", body: "first" },
      { heading: "Two", body: "second" },
    ]);
  });
  it("ignores # lines inside code blocks", () => {
    const s = splitIntoSections("# Setup\n```bash\n# install deps\nnpm i\n```", "doc");
    expect(s).toHaveLength(1);
    expect(s[0].body).toContain("# install deps");
  });
});

describe("chunkDocuments", () => {
  const long = "# Guide\n" + Array.from({ length: 60 }, (_, i) => `Sentence number ${i} about testing.`).join(" ");

  it("respects the chunk size and labels every chunk", async () => {
    const chunks = await chunkDocuments([{ source: "guide.md", content: long }], {
      chunkSize: 300,
      chunkOverlap: 50,
    });
    expect(chunks.length).toBeGreaterThan(3);
    for (const c of chunks) {
      expect(c.source).toBe("guide.md");
      expect(c.section).toBe("Guide");
      expect(c.text.length).toBeLessThanOrEqual(300 + "Guide\n".length);
      expect(c.hash).toMatch(/^[a-f0-9]{64}$/);
    }
    expect(new Set(chunks.map((c) => c.id)).size).toBe(chunks.length);
  });

  it("gives identical text the same hash (so embeddings can be reused)", async () => {
    const opts = { chunkSize: 300, chunkOverlap: 50 };
    const a = await chunkDocuments([{ source: "g.md", content: long }], opts);
    const b = await chunkDocuments([{ source: "g.md", content: long }], opts);
    expect(a.map((c) => c.hash)).toEqual(b.map((c) => c.hash));
  });

  it("rejects overlap >= size", async () => {
    await expect(chunkDocuments([], { chunkSize: 100, chunkOverlap: 100 })).rejects.toThrow();
  });
});
