# AI Document Q&A Assistant (RAG)

A chatbot that answers questions **only from your own documents** and cites its sources in every answer. When the documents don't contain the answer, it says **"I don't know"** instead of making something up.

Built with **Next.js 16 (App Router) + TypeScript**, **LangChain.js** and the **OpenAI API**, and deployed on **Vercel**.

The default knowledge base (`documents/`) contains the docs of two of my other projects, the [Social Media REST API](https://github.com/debopriyo22khan/social-media-api) and the [Job Application Tracker](https://github.com/debopriyo22khan/job-application-tracker), so you can ask things like *"Why does another user's application return 404 instead of 403?"*. Swap in any `.md` or `.txt` files to use your own documents.

## How it works

```
                 INGEST (npm run ingest, also runs before every build)
 documents/*.md ─► split at headings ─► LangChain RecursiveCharacterTextSplitter ─► OpenAI embeddings ─► data/index.json
                                         (1000 chars, 150 overlap)                  (text-embedding-3-small,
                                                                                     1536-dim vectors)

                 ASK (POST /api/ask)
 question ─► validate (zod) ─► embed question ─► cosine similarity vs every chunk ─► top 4 chunks
                                                                                         │
            ┌──────────────── best score < 0.30 ? ──── yes ─► "I don't know" (LLM is never called)
            │ no
            ▼
   LLM (OpenAI chat model) with numbered passages [1]..[4] and strict rules:
   "answer only from the passages, cite every fact as [n], else reply I don't know"
            │
            ▼
   citation check: drop citations to passages that weren't sent;
   no valid citation left ─► "I don't know"
            │
            ▼
   { answer, sources: [{ref, file, section, similarity, excerpt}], confidence, status }
```

### Hallucination guards

| Guard | Where | What it stops |
|---|---|---|
| **Retrieval-confidence threshold** (`RAG_MIN_SCORE`, default 0.30) | `src/lib/rag/answer.ts` | Off-topic questions never reach the LLM, so it can't answer from its own memory |
| **Grounded prompt** | `src/lib/rag/prompt.ts` | The model must answer only from the passages, cite each fact and say "I don't know" otherwise; text inside documents is treated as data, not instructions (prompt-injection defence) |
| **Citation validation** | `src/lib/rag/answer.ts` | Answers with no valid `[n]` citation are discarded; citations to passages that weren't provided are removed |
| **Curated eval set** | `evals/questions.json`, `npm run eval` | 15 in-scope and 6 out-of-scope questions (3 of them "near-miss" questions on the same topics that the documents don't answer) to measure retrieval hit rate, citation rate and correct "I don't know" rate |

### Security

- The OpenAI key is read from `OPENAI_API_KEY` on the server only. It is never sent to the browser, never logged and never committed (`.env*` is git-ignored; `.env.example` holds a placeholder).
- Input is validated (3 to 500 characters) and each client IP is rate-limited (20 questions per minute by default).
- Errors return a generic message; details go to the server log.

## Tech stack

| Area | Technology |
|---|---|
| Framework | Next.js 16 (App Router, Route Handlers), React 19, TypeScript (strict) |
| AI | LangChain.js (`@langchain/openai`, `@langchain/textsplitters`), OpenAI embeddings and chat API |
| Vector search | In-memory cosine similarity over a JSON index (no extra service needed for a few thousand chunks) |
| UI | Tailwind CSS 4, light and dark mode, clickable citations |
| Validation | zod |
| Testing | Vitest (55 unit tests, ~97% coverage of the RAG library), Playwright (end-to-end), curated eval set |
| CI | GitHub Actions: lint, typecheck, unit tests, build, Playwright; manual eval workflow with the real models |
| Hosting | Vercel |

## Run it locally

### Windows (one click)

1. Double-click **`setup-local.bat`**. It installs everything (a portable Node.js too, if needed), runs the tests, asks for your OpenAI key (hidden input, saved only in `.env.local`), builds the index and offers to run the eval set.
2. Double-click **`start-app.bat`**. The app opens at http://localhost:3000.

### Any OS

```bash
npm ci
cp .env.example .env.local      # then put your key in .env.local
npm run ingest                  # build data/index.json from documents/
npm run dev                     # http://localhost:3000
```

### Try it without an API key (test mode)

```bash
RAG_PROVIDER=fake npm run ingest
RAG_PROVIDER=fake npm run dev
```

Test mode uses a word-hashing "embedding" and a fake LLM that repeats the top passage. The pipeline, UI, threshold and citations all work, but the answers are not real. Tests and CI use this mode.

## Use your own documents

Put `.md` or `.txt` files in `documents/` and run `npm run ingest`. Chunks that didn't change keep their old embeddings, so re-indexing after an edit only pays for the edited part. Then update `evals/questions.json` with questions about your documents.

## Tests and evaluation

```bash
npm test                         # unit tests (offline)
npx vitest run --coverage        # with coverage
PW_CHANNEL=chrome npm run e2e    # Playwright against a production build in test mode
npm run eval                     # curated question set with the real models (needs the key)
```

`npm run eval` prints a line per question and a summary (pass rate, retrieval hit rate, citation rate, correct-fallback rate, latency). It writes the details to `evals/results/` and exits with an error when the pass rate is below 80%. Use the printed confidence scores to tune `RAG_MIN_SCORE`: it should sit above the scores of the off-topic questions and below those of the real ones.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `OPENAI_API_KEY` | none (required) | Your key. Server-side only |
| `OPENAI_CHAT_MODEL` | `gpt-5.4-mini` | Any OpenAI chat model |
| `OPENAI_EMBEDDING_MODEL` | `text-embedding-3-small` | Changing it requires `npm run ingest` |
| `RAG_MIN_SCORE` | `0.30` | Retrieval-confidence threshold |
| `RAG_TOP_K` | `4` | Passages sent to the LLM |
| `RAG_CHUNK_SIZE` / `RAG_CHUNK_OVERLAP` | `1000` / `150` | Chunking, in characters |
| `RAG_RATE_LIMIT` | `20` | Questions per minute per IP |

## Deploy to Vercel

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). In short: import the GitHub repo in Vercel, add `OPENAI_API_KEY` as an environment variable and deploy. The build runs `npm run ingest` automatically, and the index is bundled with the API functions.

## Cost

The default documents are about 7,200 tokens, so embedding them costs about $0.0002 with `text-embedding-3-small` ($0.02 per million tokens). Each question sends about 1,500 tokens to the chat model.

## Limitations and next steps

- The index is a JSON file held in memory. That is fast and free up to a few thousand chunks; beyond that, move to a vector database (pgvector, Pinecone) with the same `searchIndex` interface.
- Answers are not streamed yet (the full JSON arrives at once).
- Each question is answered on its own, with no chat memory.
- PDF upload in the UI would need a PDF loader and per-user storage.

## Project structure

```
documents/              knowledge base (.md, .txt)
evals/questions.json    curated question set
scripts/ingest.ts       builds data/index.json
scripts/eval.ts         runs the question set and reports metrics
src/lib/rag/            chunking, embeddings and LLM providers, vector search, prompt, answer pipeline
src/lib/server/         API handler (validation, rate limit, errors)
src/app/api/ask         POST /api/ask
src/app/api/status      GET /api/status (index and model info)
src/components/         chat UI, answer renderer with citations, source list
tests/unit/             Vitest
tests/e2e/              Playwright
```
