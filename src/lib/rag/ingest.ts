import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { chunkDocuments, type SourceDocument } from "./chunking";
import { buildIndex } from "./vector-store";
import type { Embedder, IndexedChunk, VectorIndex } from "./types";

const SUPPORTED = /\.(md|markdown|txt)$/i;

export async function loadDocuments(dir: string): Promise<SourceDocument[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = entries
    .filter((e) => e.isFile() && SUPPORTED.test(e.name))
    .map((e) => e.name)
    .sort();
  return Promise.all(
    files.map(async (name) => ({
      source: name,
      content: await readFile(path.join(dir, name), "utf8"),
    })),
  );
}

export interface IngestStats {
  documents: number;
  chunks: number;
  embedded: number;
  reused: number;
}

/**
 * Chunk the documents and embed every chunk. Chunks whose text is unchanged since
 * the previous index (same hash, same model) reuse their old embedding, so editing
 * one file doesn't re-embed (and re-pay for) the whole folder.
 */
export async function ingestDocuments(
  docs: SourceDocument[],
  embedder: Embedder,
  options: {
    embeddingModel: string;
    chunkSize: number;
    chunkOverlap: number;
    previous?: VectorIndex | null;
  },
): Promise<{ index: VectorIndex; stats: IngestStats }> {
  const chunks = await chunkDocuments(docs, options);
  if (chunks.length === 0) throw new Error("No text found to index. Add .md or .txt files.");

  const cache = new Map<string, number[]>();
  if (options.previous && options.previous.embeddingModel === options.embeddingModel) {
    for (const c of options.previous.chunks) cache.set(c.hash, c.embedding);
  }

  const missing = chunks.filter((c) => !cache.has(c.hash));
  const vectors = missing.length ? await embedder.embedDocuments(missing.map((c) => c.text)) : [];
  if (vectors.length !== missing.length) {
    throw new Error(`Embedder returned ${vectors.length} vectors for ${missing.length} chunks`);
  }
  missing.forEach((c, i) => cache.set(c.hash, vectors[i]));

  const indexed: IndexedChunk[] = chunks.map((c) => ({ ...c, embedding: cache.get(c.hash)! }));
  return {
    index: buildIndex(indexed, options.embeddingModel),
    stats: {
      documents: docs.length,
      chunks: chunks.length,
      embedded: missing.length,
      reused: chunks.length - missing.length,
    },
  };
}
