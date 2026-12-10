import { createHash } from "node:crypto";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import type { Chunk } from "./types";

export interface SourceDocument {
  source: string;
  content: string;
}

export function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

interface Section {
  heading: string;
  body: string;
}

/** Split markdown into sections at headings so every chunk knows where it came from. */
export function splitIntoSections(markdown: string, fallbackTitle: string): Section[] {
  const sections: Section[] = [];
  let heading = fallbackTitle;
  let lines: string[] = [];
  let inCodeBlock = false;

  const flush = () => {
    const body = lines.join("\n").trim();
    if (body) sections.push({ heading, body });
    lines = [];
  };

  for (const line of markdown.split(/\r?\n/)) {
    if (line.trimStart().startsWith("```")) inCodeBlock = !inCodeBlock;
    const match = !inCodeBlock && /^(#{1,4})\s+(.+?)\s*#*\s*$/.exec(line);
    if (match) {
      flush();
      heading = match[2];
      continue;
    }
    lines.push(line);
  }
  flush();
  return sections;
}

export async function chunkDocuments(
  docs: SourceDocument[],
  options: { chunkSize: number; chunkOverlap: number },
): Promise<Chunk[]> {
  if (options.chunkOverlap >= options.chunkSize) {
    throw new Error("chunkOverlap must be smaller than chunkSize");
  }
  const splitter = RecursiveCharacterTextSplitter.fromLanguage("markdown", {
    chunkSize: options.chunkSize,
    chunkOverlap: options.chunkOverlap,
  });

  const chunks: Chunk[] = [];
  for (const doc of docs) {
    const title = doc.source.replace(/\.(md|txt)$/i, "");
    let n = 0;
    for (const section of splitIntoSections(doc.content, title)) {
      for (const piece of await splitter.splitText(section.body)) {
        const text = piece.trim();
        if (text.length < 20) continue; // skip separators and stray fragments
        n += 1;
        chunks.push({
          id: `${doc.source}#${n}`,
          source: doc.source,
          section: section.heading,
          // The heading is embedded with the text: it carries a lot of the meaning.
          text: `${section.heading}\n${text}`,
          hash: sha256(`${section.heading}\n${text}`),
        });
      }
    }
  }
  return chunks;
}
