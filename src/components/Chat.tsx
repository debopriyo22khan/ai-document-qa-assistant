"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { AskResult } from "@/lib/rag/types";
import { AnswerText } from "./AnswerText";
import { SourceList } from "./SourceList";

type Message =
  | { id: number; role: "user"; text: string }
  | { id: number; role: "assistant"; result: AskResult }
  | { id: number; role: "error"; text: string };

interface Status {
  ready: boolean;
  error?: string;
  documents?: string[];
  chunks?: number;
  embeddingModel?: string;
  chatModel?: string;
  minScore?: number;
}

const SUGGESTIONS = [
  "How does authentication work in the Social Media API?",
  "Why does another user's job application return 404 instead of 403?",
  "How is the Social Media API deployed to AWS?",
  "What is the capital of Australia?",
];

let nextId = 1;

export function Chat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus({ ready: false, error: "Couldn't reach the server." }));
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  async function ask(text: string) {
    const q = text.trim();
    if (q.length < 3 || loading) return;
    setQuestion("");
    setMessages((m) => [...m, { id: nextId++, role: "user", text: q }]);
    setLoading(true);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
      setMessages((m) => [...m, { id: nextId++, role: "assistant", result: data as AskResult }]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Something went wrong.";
      setMessages((m) => [...m, { id: nextId++, role: "error", text: msg }]);
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void ask(question);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void ask(question);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4">
      <header className="flex items-start justify-between gap-4 border-b border-black/10 py-5 dark:border-white/10">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Doc<span className="text-teal-600 dark:text-teal-400">QA</span>
          </h1>
          <p className="mt-0.5 text-sm text-black/60 dark:text-white/60">
            Answers only from the documents below, with a citation for every claim.
          </p>
        </div>
        <StatusBadge status={status} />
      </header>

      {status?.ready && status.documents && (
        <details className="mt-3 text-sm text-black/70 dark:text-white/70">
          <summary className="cursor-pointer select-none">
            {status.documents.length} documents · {status.chunks} chunks · {status.embeddingModel} ·{" "}
            {status.chatModel}
          </summary>
          <ul className="mt-2 grid gap-1 pl-4 sm:grid-cols-2">
            {status.documents.map((d) => (
              <li key={d} className="truncate font-mono text-xs">
                {d}
              </li>
            ))}
          </ul>
        </details>
      )}
      {status && !status.ready && (
        <div role="alert" className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
          {status.error}
        </div>
      )}

      <main className="flex-1 space-y-5 py-6" aria-live="polite">
        {messages.length === 0 && (
          <div className="pt-6">
            <p className="mb-3 text-sm font-medium text-black/60 dark:text-white/60">Try asking</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void ask(s)}
                  className="rounded-lg border border-black/10 bg-white px-3 py-2.5 text-left text-sm hover:border-teal-500 hover:bg-teal-50 dark:border-white/10 dark:bg-white/5 dark:hover:bg-teal-950"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-teal-700 px-4 py-2.5 text-white">{m.text}</p>
            </div>
          ) : m.role === "error" ? (
            <p key={m.id} role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
              {m.text}
            </p>
          ) : (
            <AssistantMessage key={m.id} id={m.id} result={m.result} />
          ),
        )}

        {loading && (
          <div className="flex items-center gap-2 text-sm text-black/50 dark:text-white/50" data-testid="thinking">
            <span className="h-2 w-2 animate-pulse rounded-full bg-teal-500" />
            Searching the documents…
          </div>
        )}
        <div ref={bottomRef} />
      </main>

      <form onSubmit={onSubmit} className="sticky bottom-0 bg-background pb-5 pt-2">
        <div className="flex items-end gap-2 rounded-xl border border-black/15 bg-white p-2 shadow-sm focus-within:border-teal-500 dark:border-white/15 dark:bg-white/5">
          <label htmlFor="question" className="sr-only">
            Your question
          </label>
          <textarea
            id="question"
            rows={1}
            maxLength={500}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Ask a question about the documents…"
            className="max-h-40 flex-1 resize-none bg-transparent px-2 py-1.5 outline-none"
          />
          <button
            type="submit"
            disabled={loading || question.trim().length < 3}
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Ask
          </button>
        </div>
        <p className="mt-1.5 text-center text-xs text-black/40 dark:text-white/40">
          Enter to send · Shift+Enter for a new line · Answers can still be wrong: check the sources.
        </p>
      </form>
    </div>
  );
}

function StatusBadge({ status }: { status: Status | null }) {
  const label = status === null ? "Loading" : status.ready ? "Ready" : "Not ready";
  const colour =
    status === null ? "bg-zinc-400" : status.ready ? "bg-emerald-500" : "bg-amber-500";
  return (
    <span className="mt-1 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-black/10 px-2.5 py-1 text-xs dark:border-white/10">
      <span className={`h-2 w-2 rounded-full ${colour}`} />
      {label}
    </span>
  );
}

function AssistantMessage({ id, result }: { id: number; result: AskResult }) {
  const answered = result.status === "answered";

  function showSource(ref: number) {
    const el = document.getElementById(`src-${id}-${ref}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    el.classList.remove("source-flash");
    void el.offsetWidth; // restart the animation
    el.classList.add("source-flash");
  }

  return (
    <article
      data-testid="answer"
      data-status={result.status}
      className={`rounded-2xl rounded-bl-sm border px-4 py-3 ${
        answered
          ? "border-black/10 bg-white dark:border-white/10 dark:bg-white/5"
          : "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/60"
      }`}
    >
      <AnswerText text={result.answer} onCite={showSource} />
      <p className="mt-2 text-xs text-black/50 dark:text-white/50">
        Retrieval confidence {result.confidence.toFixed(2)}
        {!answered &&
          (result.status === "low_confidence"
            ? " · no passage was relevant enough, so the model wasn't asked to guess"
            : " · the model's answer had no valid citation, so it was discarded")}
      </p>
      {result.sources.length > 0 && <SourceList messageId={id} sources={result.sources} />}
    </article>
  );
}
