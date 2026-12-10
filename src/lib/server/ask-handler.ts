import { z } from "zod";
import { answerQuestion } from "@/lib/rag/answer";
import { loadConfig } from "@/lib/rag/config";
import { getIndex, IndexNotReadyError } from "@/lib/rag/index-store";
import { getProviders, MissingApiKeyError } from "@/lib/rag/providers";
import { rateLimit } from "./rate-limit";

export const AskRequest = z.object({
  question: z
    .string({ error: "question must be a string" })
    .trim()
    .min(3, "Ask a question of at least 3 characters.")
    .max(500, "Keep the question under 500 characters."),
});

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

function clientKey(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

export async function handleAsk(request: Request): Promise<Response> {
  const limit = rateLimit(clientKey(request), Number(process.env.RAG_RATE_LIMIT ?? 20), 60_000);
  if (!limit.ok) {
    return json({ error: "Too many questions. Please wait a minute." }, 429, {
      "Retry-After": String(limit.retryAfterS),
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Send JSON like {\"question\": \"...\"}." }, 400);
  }
  const parsed = AskRequest.safeParse(body);
  if (!parsed.success) {
    return json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, 400);
  }

  try {
    const config = loadConfig();
    const index = await getIndex(config.indexPath, config.embeddingModel);
    const { embedder, chat } = getProviders(config);
    const result = await answerQuestion(parsed.data.question, { index, embedder, chat, config });
    return json(result);
  } catch (err) {
    if (err instanceof MissingApiKeyError || err instanceof IndexNotReadyError) {
      return json({ error: err.message }, 503);
    }
    console.error("[api/ask]", err);
    return json({ error: "Something went wrong while answering. Please try again." }, 500);
  }
}

export async function handleStatus(): Promise<Response> {
  try {
    const config = loadConfig();
    const index = await getIndex(config.indexPath, config.embeddingModel);
    const documents = [...new Set(index.chunks.map((c) => c.source))];
    return json({
      ready: true,
      documents,
      chunks: index.chunks.length,
      embeddingModel: index.embeddingModel,
      chatModel: config.provider === "fake" ? "fake (test mode)" : config.chatModel,
      minScore: config.minScore,
      builtAt: index.createdAt,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Not ready.";
    return json({ ready: false, error: message });
  }
}
