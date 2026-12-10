import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run the production build in offline test mode
 * (RAG_PROVIDER=fake): real UI, real API route, real retrieval, but a fake
 * embedder and LLM, so no API key and no cost.
 */
const port = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      // PW_CHANNEL=chrome uses your installed Google Chrome instead of downloading Chromium.
      use: { ...devices["Desktop Chrome"], channel: process.env.PW_CHANNEL || undefined },
    },
  ],
  webServer: {
    command: `npm run build && npx next start -p ${port}`,
    url: `http://localhost:${port}/api/status`,
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
    env: { RAG_PROVIDER: "fake", RAG_RATE_LIMIT: "1000" },
  },
});
