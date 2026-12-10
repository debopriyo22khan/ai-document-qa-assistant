import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ingestDocuments, loadDocuments } from "@/lib/rag/ingest";
import { fakeEmbedder } from "@/lib/rag/providers";
import type { Embedder } from "@/lib/rag/types";
import { DOCS } from "./helpers";

function countingEmbedder(): Embedder & { embedded: number } {
  const inner = fakeEmbedder();
  const e = {
    embedded: 0,
    embedQuery: inner.embedQuery,
    async embedDocuments(texts: string[]) {
      e.embedded += texts.length;
      return inner.embedDocuments(texts);
    },
  };
  return e;
}

const opts = { embeddingModel: "fake-hash-embedding", chunkSize: 200, chunkOverlap: 20 };

describe("ingestDocuments", () => {
  it("embeds every chunk on the first run", async () => {
    const e = countingEmbedder();
    const { index, stats } = await ingestDocuments(DOCS, e, opts);
    expect(stats.documents).toBe(2);
    expect(stats.embedded).toBe(stats.chunks);
    expect(e.embedded).toBe(stats.chunks);
    expect(index.dimensions).toBe(512);
  });

  it("reuses embeddings for unchanged chunks and re-embeds only the edited one", async () => {
    const first = await ingestDocuments(DOCS, countingEmbedder(), opts);
    const edited = [DOCS[0], { ...DOCS[1], content: DOCS[1].content.replace("red planet", "rusty planet") }];
    const e = countingEmbedder();
    const { stats } = await ingestDocuments(edited, e, { ...opts, previous: first.index });
    expect(stats.embedded).toBe(1);
    expect(stats.reused).toBe(stats.chunks - 1);
  });

  it("re-embeds everything when the embedding model changes", async () => {
    const first = await ingestDocuments(DOCS, countingEmbedder(), opts);
    const { stats } = await ingestDocuments(DOCS, countingEmbedder(), {
      ...opts, embeddingModel: "other-model", previous: first.index,
    });
    expect(stats.reused).toBe(0);
  });

  it("refuses an empty document set", async () => {
    await expect(ingestDocuments([], countingEmbedder(), opts)).rejects.toThrow(/No text/);
  });
});

describe("loadDocuments", () => {
  it("reads only .md and .txt files, sorted by name", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "docs-"));
    await writeFile(path.join(dir, "b.txt"), "bee");
    await writeFile(path.join(dir, "a.md"), "# A");
    await writeFile(path.join(dir, "c.pdf"), "binary");
    const docs = await loadDocuments(dir);
    expect(docs.map((d) => d.source)).toEqual(["a.md", "b.txt"]);
  });
});
