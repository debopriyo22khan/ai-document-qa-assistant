import { ingestDocuments } from "@/lib/rag/ingest";
import { fakeEmbedder } from "@/lib/rag/providers";
import type { ChatModel } from "@/lib/rag/types";

export const DOCS = [
  {
    source: "pets.md",
    content: `# Pets\n\n## Cats\nCats sleep for about sixteen hours a day and groom themselves often.\n\n## Dogs\nDogs need a walk every day and love playing fetch in the park.`,
  },
  {
    source: "space.md",
    content: `# Space\n\n## Mars\nMars is called the red planet because of iron oxide dust on its surface.`,
  },
];

export async function buildTestIndex() {
  const { index } = await ingestDocuments(DOCS, fakeEmbedder(), {
    embeddingModel: "fake-hash-embedding",
    chunkSize: 200,
    chunkOverlap: 20,
  });
  return index;
}

/** A chat model that returns a fixed reply and remembers what it was asked. */
export function scriptedChat(reply: string) {
  const calls: { system: string; user: string }[] = [];
  const chat: ChatModel = {
    async complete(system, user) {
      calls.push({ system, user });
      return reply;
    },
  };
  return { chat, calls };
}
