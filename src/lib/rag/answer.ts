import { I_DONT_KNOW, type RagConfig } from "./config";
import { SYSTEM_PROMPT, buildUserPrompt } from "./prompt";
import { searchIndex } from "./vector-store";
import type { AskResult, ChatModel, Embedder, ScoredChunk, Source, VectorIndex } from "./types";

export interface AnswerDeps {
  index: VectorIndex;
  embedder: Embedder;
  chat: ChatModel;
  config: Pick<RagConfig, "minScore" | "topK">;
}

/** Numbers cited as [n] (also [1, 2] and [1][2]), in first-seen order. */
export function extractCitations(answer: string): number[] {
  const seen: number[] = [];
  for (const group of answer.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)) {
    for (const n of group[1].split(",").map((s) => Number(s.trim()))) {
      if (!seen.includes(n)) seen.push(n);
    }
  }
  return seen;
}

export function isIDontKnow(answer: string): boolean {
  return /^\W*i\s+(do\s+not|don['’]?t)\s+know\b/i.test(answer.trim());
}

/** Plain-text preview of a chunk: drops the heading line and markdown symbols. */
export function excerpt(text: string, max = 240): string {
  const body = text
    .split("\n")
    .slice(1)
    .filter((line) => !/^[\s|:-]+$/.test(line)) // table separator rows
    .map((line) =>
      line
        .replace(/^\s*(?:[-*>]|\d+\.)\s+/, "")
        .replace(/^\s*\||\|\s*$/g, "")
        .replace(/\s*\|\s*/g, " · "),
    )
    .join(" ")
    .replace(/\*\*|__|`{1,3}/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return body.length > max ? `${body.slice(0, max).trimEnd()}…` : body;
}

function fallback(status: AskResult["status"], confidence: number): AskResult {
  return { answer: I_DONT_KNOW, sources: [], confidence: round(confidence), status };
}

function round(x: number): number {
  return Math.round(x * 1000) / 1000;
}

/**
 * The whole RAG flow for one question:
 * embed → retrieve top-k → confidence gate → LLM with numbered context → citation check.
 */
export async function answerQuestion(question: string, deps: AnswerDeps): Promise<AskResult> {
  const { index, embedder, chat, config } = deps;
  const queryVector = await embedder.embedQuery(question);
  const results = searchIndex(index, queryVector, config.topK);
  const best = results[0]?.score ?? 0;

  // Guard 1: retrieval confidence. If nothing is similar enough, don't call the LLM at all,
  // so it never gets the chance to answer from its own (possibly wrong) memory.
  if (best < config.minScore) return fallback("low_confidence", best);

  // Weaker neighbours can still help, but very weak ones only add noise.
  const context: ScoredChunk[] = results.filter((r) => r.score >= config.minScore * 0.8);
  const raw = (await chat.complete(SYSTEM_PROMPT, buildUserPrompt(question, context))).trim();

  if (isIDontKnow(raw)) return fallback("low_confidence", best);

  // Guard 2: every answer must cite at least one passage that we actually sent.
  const valid = extractCitations(raw).filter((n) => n >= 1 && n <= context.length);
  if (valid.length === 0) return fallback("no_citations", best);

  // Drop any citation that points at a passage that doesn't exist.
  const answer = raw
    .replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (whole, nums: string) => {
      const kept = nums
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => valid.includes(n));
      return kept.length ? `[${kept.join(", ")}]` : "";
    })
    .replace(/[ \t]+([.,;:])/g, "$1");

  const sources: Source[] = valid
    .sort((a, b) => a - b)
    .map((ref) => {
      const { chunk, score } = context[ref - 1];
      return {
        ref,
        source: chunk.source,
        section: chunk.section,
        score: round(score),
        excerpt: excerpt(chunk.text),
      };
    });

  return { answer, sources, confidence: round(best), status: "answered" };
}
