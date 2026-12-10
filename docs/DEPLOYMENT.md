# Deploying to Vercel

The app is a standard Next.js project, so Vercel detects everything automatically. The only thing you add is the API key.

## 1. Import the repository

1. Sign in at https://vercel.com with your GitHub account.
2. **Add New → Project**, pick `ai-document-qa-assistant` and click **Import**.
3. Leave the framework preset (Next.js), build command (`npm run build`) and output settings as they are.

## 2. Add the environment variable

Before clicking **Deploy**, open **Environment Variables** and add:

| Name | Value | Environments |
|---|---|---|
| `OPENAI_API_KEY` | your key (`sk-...`) | Production, Preview |

Optional: `OPENAI_CHAT_MODEL`, `RAG_MIN_SCORE` and the other settings from the README.

You type the key into Vercel yourself. It is stored encrypted, is available only to the server code, and never appears in the repository or the browser.

## 3. Deploy

Click **Deploy**. During the build:

1. `prebuild` runs `npm run ingest`. It embeds the files in `documents/` with OpenAI and writes `data/index.json`. The build log shows a line like `[ingest] 5 documents -> 49 chunks ...`.
2. `next build` compiles the app. `outputFileTracingIncludes` in `next.config.ts` bundles `data/index.json` with the `/api/ask` and `/api/status` functions.

Open the deployment URL. The badge at the top right should say **Ready**.

## Updating

Every push to `main` deploys to production; every pull request gets its own preview URL. To change the knowledge base, edit `documents/`, update `evals/questions.json`, run `npm run eval` locally, then push.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Badge says "Not ready: The document index hasn't been built yet" | The build ran without `OPENAI_API_KEY`. Add it under **Settings → Environment Variables**, then **Deployments → ⋯ → Redeploy** |
| Build log shows `401` from OpenAI | Wrong key. Replace it and redeploy |
| Build log shows `429` | No credit on the OpenAI account, or a rate limit. Add billing at platform.openai.com |
| Every answer is "I don't know" | Threshold too high for your documents. Run `npm run eval`, look at the confidence scores and set `RAG_MIN_SCORE` lower |
| `model_not_found` in the function logs | Set `OPENAI_CHAT_MODEL` to a model your account can use |

## Running the eval in GitHub Actions (optional)

Add `OPENAI_API_KEY` under the repository's **Settings → Secrets and variables → Actions**, then run **Actions → Answer-quality eval (OpenAI) → Run workflow**. The results are attached to the run as an artifact.
