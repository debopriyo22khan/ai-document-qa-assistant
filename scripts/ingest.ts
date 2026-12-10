/**
 * Builds data/index.json from the files in documents/.
 *
 *   npm run ingest            build the index (needs OPENAI_API_KEY)
 *   npm run ingest -- --if-key   used by `prebuild`: skip quietly when no key is set
 *
 * Set RAG_PROVIDER=fake to build an offline index for tests (no key, no cost).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { loadConfig } from "../src/lib/rag/config";
import { ingestDocuments, loadDocuments } from "../src/lib/rag/ingest";
import { getProviders } from "../src/lib/rag/providers";
import { parseIndex } from "../src/lib/rag/vector-store";
import type { VectorIndex } from "../src/lib/rag/types";

async function main() {
  loadEnvConfig(process.cwd());
  const config = loadConfig();
  const ifKey = process.argv.includes("--if-key");

  if (config.provider === "openai" && !process.env.OPENAI_API_KEY?.trim()) {
    if (ifKey) {
      console.warn("[ingest] OPENAI_API_KEY not set: skipping index build.");
      return;
    }
    throw new Error("OPENAI_API_KEY is not set. Put it in .env.local (see .env.example).");
  }

  const indexPath = path.resolve(config.indexPath);
  let previous: VectorIndex | null = null;
  try {
    previous = parseIndex(await readFile(indexPath, "utf8"));
  } catch {
    previous = null; // first build, or an old/corrupt file
  }

  const docs = await loadDocuments(path.resolve(config.documentsDir));
  const { embedder } = getProviders(config);
  const started = Date.now();
  const { index, stats } = await ingestDocuments(docs, embedder, {
    embeddingModel: config.embeddingModel,
    chunkSize: config.chunkSize,
    chunkOverlap: config.chunkOverlap,
    previous,
  });

  await mkdir(path.dirname(indexPath), { recursive: true });
  await writeFile(indexPath, JSON.stringify(index));
  console.log(
    `[ingest] ${stats.documents} documents -> ${stats.chunks} chunks ` +
      `(${stats.embedded} embedded, ${stats.reused} reused) with ${config.embeddingModel}, ` +
      `${index.dimensions} dims, in ${Date.now() - started} ms -> ${config.indexPath}`,
  );
}

main().catch((err) => {
  console.error(`[ingest] ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
