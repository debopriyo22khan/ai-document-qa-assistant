/**
 * Runs the curated question set in evals/questions.json against the real pipeline
 * and reports how well retrieval, answering and the "I don't know" fallback work.
 *
 *   npm run eval                       uses OpenAI (needs OPENAI_API_KEY and an index)
 *   RAG_PROVIDER=fake npm run eval     offline smoke run (fake embeddings, no cost)
 *
 * Exits with code 1 when the pass rate is below EVAL_MIN_PASS_RATE (default 0.8),
 * so it can gate a deployment.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { answerQuestion } from "../src/lib/rag/answer";
import { loadConfig } from "../src/lib/rag/config";
import { getIndex } from "../src/lib/rag/index-store";
import { getProviders } from "../src/lib/rag/providers";
import { searchIndex } from "../src/lib/rag/vector-store";

interface EvalQuestion {
  id: string;
  expect: "answer" | "idk";
  question: string;
  source?: string;
  keywords?: string[];
}

async function main() {
  loadEnvConfig(process.cwd());
  const config = loadConfig();
  const { questions } = JSON.parse(await readFile("evals/questions.json", "utf8")) as {
    questions: EvalQuestion[];
  };
  const index = await getIndex(config.indexPath, config.embeddingModel);
  const { embedder, chat } = getProviders(config);

  interface Row extends EvalQuestion {
    pass: boolean;
    checks: Record<string, boolean>;
    status: string;
    confidence: number;
    ms: number;
    answer: string;
  }
  const rows: Row[] = [];
  for (const q of questions) {
    const started = Date.now();
    const result = await answerQuestion(q.question, { index, embedder, chat, config });
    const ms = Date.now() - started;
    const top = searchIndex(index, await embedder.embedQuery(q.question), config.topK);

    let checks: Record<string, boolean>;
    if (q.expect === "answer") {
      const text = result.answer.toLowerCase();
      checks = {
        retrievalHit: top.some((t) => t.chunk.source.startsWith(q.source ?? "")),
        answered: result.status === "answered",
        cited: result.sources.length > 0,
        citesExpectedDoc: result.sources.some((s) => s.source.startsWith(q.source ?? "")),
        keyword: (q.keywords ?? []).some((k) => text.includes(k.toLowerCase())),
      };
    } else {
      checks = { saidIDontKnow: result.status !== "answered" };
    }
    const pass = Object.values(checks).every(Boolean);
    rows.push({ ...q, pass, checks, status: result.status, confidence: result.confidence, ms, answer: result.answer });
    const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k);
    console.log(
      `${pass ? "PASS" : "FAIL"}  ${q.id.padEnd(22)} conf=${result.confidence.toFixed(2)}  ` +
        `${result.status.padEnd(14)} ${ms}ms${failed.length ? `  failed: ${failed.join(", ")}` : ""}`,
    );
  }

  const inScope = rows.filter((r) => r.expect === "answer");
  const outScope = rows.filter((r) => r.expect === "idk");
  const rate = (xs: Row[], f: (r: Row) => boolean) =>
    xs.length ? xs.filter(f).length / xs.length : 1;
  const summary = {
    provider: config.provider,
    embeddingModel: config.embeddingModel,
    chatModel: config.provider === "fake" ? "fake" : config.chatModel,
    minScore: config.minScore,
    total: rows.length,
    passRate: rate(rows, (r) => r.pass),
    retrievalHitRate: rate(inScope, (r) => r.checks.retrievalHit),
    answeredRate: rate(inScope, (r) => r.checks.answered),
    citationRate: rate(inScope.filter((r) => r.checks.answered), (r) => r.checks.cited),
    keywordRate: rate(inScope, (r) => r.checks.keyword),
    correctFallbackRate: rate(outScope, (r) => r.checks.saidIDontKnow),
    avgLatencyMs: Math.round(rows.reduce((s, r) => s + r.ms, 0) / rows.length),
  };

  console.log("\nSummary");
  for (const [k, v] of Object.entries(summary)) {
    console.log(`  ${k.padEnd(20)} ${typeof v === "number" && v <= 1 && k.endsWith("Rate") ? `${(v * 100).toFixed(0)}%` : v}`);
  }

  await mkdir("evals/results", { recursive: true });
  const out = path.join("evals/results", `${config.provider}-latest.json`);
  await writeFile(out, JSON.stringify({ summary, rows }, null, 2));
  console.log(`\nDetails written to ${out}`);

  const minPass = Number(process.env.EVAL_MIN_PASS_RATE ?? 0.8);
  if (summary.passRate < minPass) {
    console.error(`Pass rate ${(summary.passRate * 100).toFixed(0)}% is below ${minPass * 100}%`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`[eval] ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
