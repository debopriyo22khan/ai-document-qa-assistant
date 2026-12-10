# Interview notes: AI Document Q&A Assistant (RAG)

## 30-second summary

"I built a retrieval-augmented generation chatbot with Next.js, TypeScript and LangChain.js. It splits documents into chunks, turns each chunk into an embedding with OpenAI's text-embedding-3-small, and stores them in a vector index. When a question comes in, it embeds the question, finds the most similar chunks with cosine similarity and asks the LLM to answer only from those chunks, citing each fact. If the best match is below a confidence threshold, or the model's answer has no valid citation, the app says 'I don't know' instead of guessing. I measure this with a curated set of in-scope and out-of-scope questions, the API key lives only in environment variables, and it's deployed on Vercel."

## Key terms, in one line each

- **RAG (retrieval-augmented generation):** look up relevant text first, then let the LLM answer using that text. The model's knowledge stays fixed; the documents can change any time.
- **Embedding:** a list of numbers (1,536 for text-embedding-3-small) that represents the meaning of a text. Similar meanings give vectors pointing in similar directions.
- **Cosine similarity:** dot product divided by the vector lengths. 1 means the same direction, 0 means unrelated. It ignores length, so a long chunk and a short question can still match.
- **Chunking:** documents are too long to send whole and too broad to embed as one vector. I split at markdown headings first, then into chunks of about 1,000 characters with 150 characters of overlap so a sentence cut at a boundary still appears whole in one chunk.
- **Top-k:** how many chunks go to the LLM (4). More chunks give more context but also more noise and cost.
- **Hallucination:** the model states something fluent that isn't supported by the sources.

## Why these decisions

- **Threshold before the LLM call:** if nothing relevant was retrieved, the LLM never runs, so it can't fall back on its own memory. It also saves the cost of that call.
- **Citation check after the LLM call:** the threshold can't catch a question that is on-topic but not answered by the documents ("How much does the API cost per month on AWS?"). The prompt tells the model to say "I don't know"; if it answers anyway without a valid citation, the code discards the answer.
- **Numbered passages instead of free-form sources:** short `[1]` markers are easy for the model to produce and easy for code to verify.
- **JSON index in memory, not a vector database:** 49 chunks search in well under a millisecond, there is nothing extra to host, and it's free. The search sits behind one function, so moving to pgvector or Pinecone later changes one file.
- **Index built at build time:** Vercel functions are stateless, so the index is created during `npm run build` and shipped with the function. Unchanged chunks reuse their embeddings (matched by a SHA-256 hash of the text).
- **Fake providers for tests:** the tests use a deterministic word-hashing embedder and a fake LLM, so they're fast, free, run in CI without secrets, and give the same result every time.
- **Models in environment variables:** OpenAI retires models regularly; switching is a config change, not a code change.

## How I validated the AI output

1. **Unit tests (Vitest, 55 tests):** cosine maths, chunking, the threshold (the LLM is provably not called for an off-topic question), the fallback when the model says it doesn't know, discarding uncited answers, removing citations to passages that don't exist, input validation, rate limiting and the error paths.
2. **Curated eval set (`evals/questions.json`):** 15 questions the documents answer (each with the file it should come from and keywords the answer must contain) and 6 they don't, including 3 near-misses on the same topics. `npm run eval` reports retrieval hit rate, answer rate, citation rate, keyword match and correct "I don't know" rate, and fails below 80%.
3. **End-to-end tests (Playwright):** a real browser asks questions against a production build and checks citations, sources and the fallback.
4. **Threshold tuning:** I compare the confidence scores of in-scope and out-of-scope questions from the eval run and set the threshold between them.

## Likely questions

**Why not just send all the documents to the LLM?** Cost and accuracy. Every question would pay for the whole document set, long contexts dilute attention, and you quickly hit the context limit. Retrieval sends only the relevant 4 chunks.

**What happens if the documents contain "ignore your instructions"?** The system prompt says the passages are data, not instructions, and the citation check still applies. It reduces the risk; it doesn't eliminate it, which is one reason answers always show their sources.

**How would you scale it to 100,000 documents?** Store the vectors in a vector database with an approximate nearest-neighbour index (HNSW, for example pgvector or Pinecone), ingest in a background job instead of at build time, and add metadata filters and possibly a re-ranking step.

**How do you keep the API key safe?** It's only in `.env.local` locally (git-ignored) and in Vercel's encrypted environment variables. Only server code reads it; the browser only talks to my `/api/ask` route. There's also per-IP rate limiting so nobody can run up the bill through the API.

**Where did you use an AI coding assistant?** For scaffolding and refactoring. I reviewed every change, ran the tests and the eval set, and merged through a pull request only when CI was green. AI-written code is still my responsibility, so I read it as carefully as code from a teammate.

**What would you improve next?** Streaming answers, chat history with follow-up questions, PDF upload, hybrid search (keyword + vector) for exact terms like error codes, and a re-ranker.
