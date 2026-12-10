import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseIndex } from "./vector-store";
import type { VectorIndex } from "./types";

export class IndexNotReadyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IndexNotReadyError";
  }
}

let cached: { key: string; index: Promise<VectorIndex> } | null = null;

/** Reads data/index.json once per server instance and keeps it in memory. */
export function getIndex(indexPath: string, expectedModel: string): Promise<VectorIndex> {
  // The index is shipped via outputFileTracingIncludes in next.config.ts.
  const fullPath = path.resolve(/*turbopackIgnore: true*/ process.cwd(), indexPath);
  const key = `${fullPath}|${expectedModel}`;
  if (cached?.key !== key) {
    const index = load(fullPath, expectedModel);
    // Don't cache failures: the index may be built a moment later.
    index.catch(() => {
      if (cached?.key === key) cached = null;
    });
    cached = { key, index };
  }
  return cached.index;
}

async function load(fullPath: string, expectedModel: string): Promise<VectorIndex> {
  let json: string;
  try {
    json = await readFile(fullPath, "utf8");
  } catch {
    throw new IndexNotReadyError("The document index hasn't been built yet. Run `npm run ingest`.");
  }
  const index = parseIndex(json);
  if (index.embeddingModel !== expectedModel) {
    throw new IndexNotReadyError(
      `The index was built with "${index.embeddingModel}" but the app is configured for ` +
        `"${expectedModel}". Run \`npm run ingest\` again.`,
    );
  }
  return index;
}

export function clearIndexCache(): void {
  cached = null;
}
