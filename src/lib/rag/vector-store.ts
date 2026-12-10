import type { IndexedChunk, ScoredChunk, VectorIndex } from "./types";

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error(`Vector length mismatch: ${a.length} vs ${b.length}`);
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/** Brute-force k-nearest-neighbour search. A few thousand chunks take well under 10 ms. */
export function searchIndex(index: VectorIndex, query: number[], k: number): ScoredChunk[] {
  if (query.length !== index.dimensions) {
    throw new Error(
      `Query has ${query.length} dimensions but the index has ${index.dimensions}. ` +
        "Was the index built with a different embedding model? Run `npm run ingest`.",
    );
  }
  return index.chunks
    .map((chunk) => ({ chunk, score: cosineSimilarity(chunk.embedding, query) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

export function buildIndex(chunks: IndexedChunk[], embeddingModel: string): VectorIndex {
  const dimensions = chunks[0]?.embedding.length ?? 0;
  for (const chunk of chunks) {
    if (chunk.embedding.length !== dimensions) {
      throw new Error(`Chunk ${chunk.id} has a different embedding size`);
    }
  }
  return {
    version: 1,
    embeddingModel,
    dimensions,
    createdAt: new Date().toISOString(),
    chunks,
  };
}

export function parseIndex(json: string): VectorIndex {
  const data = JSON.parse(json) as Partial<VectorIndex>;
  if (data.version !== 1 || !Array.isArray(data.chunks) || typeof data.dimensions !== "number") {
    throw new Error("Index file is not a valid version-1 index. Run `npm run ingest`.");
  }
  return data as VectorIndex;
}
