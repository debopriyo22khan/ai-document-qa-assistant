import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Ready", { exact: true })).toBeVisible();
});

test("shows the indexed documents and suggested questions", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "DocQA" })).toBeVisible();
  await page.getByText(/5 documents · \d+ chunks/).click();
  await expect(page.getByText("job-tracker-overview.md")).toBeVisible();
  await expect(page.getByRole("button", { name: /authentication work/ })).toBeVisible();
});

test("answers an in-scope question with clickable citations and sources", async ({ page }) => {
  await page.getByLabel("Your question").fill("How does JWT authentication work in the Social Media API?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();

  const answer = page.getByTestId("answer");
  await expect(answer).toHaveAttribute("data-status", "answered");
  await expect(answer.getByTestId("source").first()).toContainText("social-media-api");
  await expect(answer).toContainText(/Retrieval confidence 0\.\d\d/);

  await answer.getByRole("button", { name: "Show source 1" }).first().click();
  await expect(page.locator("[id^='src-'][id$='-1']").first()).toHaveClass(/source-flash/);
});

test("says I don't know for an off-topic question and shows no sources", async ({ page }) => {
  await page.getByRole("button", { name: "What is the capital of Australia?" }).click();
  const answer = page.getByTestId("answer");
  await expect(answer).toHaveAttribute("data-status", "low_confidence");
  await expect(answer).toContainText("I don't know");
  await expect(answer).toContainText("wasn't asked to guess");
  await expect(answer.getByTestId("source")).toHaveCount(0);
});

test("submits with Enter, keeps Shift+Enter for new lines, and disables short questions", async ({ page }) => {
  const box = page.getByLabel("Your question");
  const ask = page.getByRole("button", { name: "Ask", exact: true });
  await box.fill("hi");
  await expect(ask).toBeDisabled();

  await box.fill("What statuses can a job application have?");
  await box.press("Shift+Enter");
  await expect(box).toHaveValue("What statuses can a job application have?\n");
  await box.press("Enter");
  await expect(page.getByText("What statuses can a job application have?")).toBeVisible();
  await expect(box).toHaveValue("");
  await expect(page.getByTestId("answer")).toBeVisible();
});

test("API rejects invalid input with a clear message", async ({ request }) => {
  const res = await request.post("/api/ask", { data: { question: "" } });
  expect(res.status()).toBe(400);
  expect((await res.json()).error).toMatch(/at least 3/);
});
