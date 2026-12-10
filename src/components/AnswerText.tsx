import { Fragment, type ReactNode } from "react";

/** Turns "[1]" / "[1, 3]" into clickable citation markers and **bold** into <strong>. */
function inline(text: string, onCite: (ref: number) => void, keyPrefix: string): ReactNode[] {
  const parts = text.split(/(\[\d+(?:\s*,\s*\d+)*\]|\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    const key = `${keyPrefix}-${i}`;
    const cite = /^\[(\d+(?:\s*,\s*\d+)*)\]$/.exec(part);
    if (cite) {
      return (
        <Fragment key={key}>
          {cite[1].split(",").map((n) => {
            const ref = Number(n.trim());
            return (
              <button
                key={`${key}-${ref}`}
                type="button"
                onClick={() => onCite(ref)}
                className="mx-0.5 inline-flex h-5 min-w-5 -translate-y-0.5 items-center justify-center rounded bg-teal-100 px-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-200 dark:bg-teal-900/60 dark:text-teal-200"
                aria-label={`Show source ${ref}`}
              >
                {ref}
              </button>
            );
          })}
        </Fragment>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={key} className="rounded bg-black/5 px-1 font-mono text-[0.9em] dark:bg-white/10">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={key}>{part}</Fragment>;
  });
}

export function AnswerText({ text, onCite }: { text: string; onCite: (ref: number) => void }) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flushBullets = () => {
    if (!bullets.length) return;
    const k = blocks.length;
    blocks.push(
      <ul key={`ul-${k}`} className="my-2 list-disc space-y-1 pl-5">
        {bullets.map((b, i) => (
          <li key={i}>{inline(b, onCite, `li-${k}-${i}`)}</li>
        ))}
      </ul>,
    );
    bullets = [];
  };

  text.split("\n").forEach((line, i) => {
    const bullet = /^\s*(?:[-*•]|\d+\.)\s+(.*)$/.exec(line);
    if (bullet) {
      bullets.push(bullet[1]);
      return;
    }
    flushBullets();
    if (line.trim()) {
      blocks.push(
        <p key={`p-${i}`} className="my-1.5">
          {inline(line, onCite, `p-${i}`)}
        </p>,
      );
    }
  });
  flushBullets();
  return <div className="leading-relaxed">{blocks}</div>;
}
