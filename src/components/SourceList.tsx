import type { Source } from "@/lib/rag/types";

export function SourceList({ messageId, sources }: { messageId: number; sources: Source[] }) {
  return (
    <div className="mt-3 border-t border-black/10 pt-3 dark:border-white/10">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-black/50 dark:text-white/50">
        Sources
      </p>
      <ol className="space-y-2">
        {sources.map((s) => (
          <li
            key={s.ref}
            id={`src-${messageId}-${s.ref}`}
            data-testid="source"
            className="rounded-lg border border-black/10 bg-black/[0.02] p-2.5 text-sm dark:border-white/10 dark:bg-white/[0.03]"
          >
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-teal-100 px-1 text-[11px] font-semibold text-teal-800 dark:bg-teal-900/60 dark:text-teal-200">
                {s.ref}
              </span>
              <span className="font-mono text-xs">{s.source}</span>
              <span className="text-black/60 dark:text-white/60">› {s.section}</span>
              <span className="ml-auto text-xs text-black/40 dark:text-white/40">
                similarity {s.score.toFixed(2)}
              </span>
            </div>
            <p className="mt-1.5 text-black/70 dark:text-white/70">{s.excerpt}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
