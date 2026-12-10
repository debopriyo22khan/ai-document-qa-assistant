export interface Chunk {
  id: string;
  /** File name inside the documents folder, e.g. "job-tracker-overview.md". */
  source: string;
  /** Nearest markdown heading above the chunk, used in citations. */
  section: string;
  text: string;
  /** sha256 of the text; lets ingest reuse embeddings for unchanged chunks. */
  hash: string;
}

export interface IndexedChunk extends Chunk {
  embedding: number[];
}

export interface VectorIndex {
  version: 1;
  embeddingModel: string;
  dimensions: number;
  createdAt: string;
  chunks: IndexedChunk[];
}

export interface ScoredChunk {
  chunk: IndexedChunk;
  score: number;
}

export interface Source {
  /** Citation number used in the answer text, e.g. 1 for "[1]". */
  ref: number;
  source: string;
  section: string;
  score: number;
  excerpt: string;
}

export interface AskResult {
  answer: string;
  sources: Source[];
  /** Best similarity score from retrieval (0 when nothing was retrieved). */
  confidence: number;
  /** "answered" or why we fell back to "I don't know". */
  status: "answered" | "low_confidence" | "no_citations";
}

export interface Embedder {
  embedDocuments(texts: string[]): Promise<number[][]>;
  embedQuery(text: string): Promise<number[]>;
}

export interface ChatModel {
  complete(system: string, user: string): Promise<string>;
}
