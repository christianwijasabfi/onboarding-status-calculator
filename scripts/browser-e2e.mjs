import { chromium } from "playwright-core";

const base = process.env.APP_URL ?? "http://127.0.0.1:4173";

async function waitOutcome(page, kind) {
  await page.waitForFunction(
    (expected) => {
      const el = document.querySelector(".outcome");
      return el && el.textContent.trim() === expected;
    },
    kind,
    { timeout: 60000 },
  );
}

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome-stable",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage();
page.setDefaultTimeout(60000);
const errors = [];
page.on("pageerror", (err) => errors.push(String(err)));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});

await page.goto(base, { waitUntil: "domcontentloaded" });
const title = await page.title();
console.log("title", title);
if (title !== "Onboarding status calculator") {
  console.log(await page.content());
  throw new Error("unexpected title");
}
try {
  await page.getByRole("button", { name: "Load example decision table" }).click();
} catch (error) {
  console.log("content", await page.content());
  console.log("errors", errors);
  throw error;
}
await page.getByText("Loaded: Example decision table").waitFor();

await page.getByRole("tab", { name: "Simple fields" }).click();
await page.locator("#current").selectOption("SURVEY");
await page.locator("#event-type").fill("status_changed");
await page.locator("#loan-status").fill("approved");
await page.getByRole("button", { name: "3. Run decision" }).click();
await waitOutcome(page, "APPLIED");
console.log("example APPLIED ok");

await page.locator("#current").selectOption("CREATED");
await page.getByRole("button", { name: "3. Run decision" }).click();
await waitOutcome(page, "BLOCKED_BY_STATE_MACHINE");
console.log("example BLOCKED_BY_STATE_MACHINE ok");

await page.getByRole("heading", { name: "How to use" }).waitFor();
await page.getByRole("button", { name: "Load bundled PoC decision" }).click();
await page.getByText("Loaded: Bundled PoC decision").waitFor();
await page.locator("#event-type").fill("ASSISTANCE_CHANNEL_CHANGED");
await page.locator("#loan-status").fill("");
await page.locator("#channel").fill("BRANCH");
await page.locator("#current").selectOption("CREATED");
await page.getByRole("button", { name: "3. Run decision" }).click();
await waitOutcome(page, "APPLIED");
console.log("BAE-4784 APPLIED ok");

await page.locator("#current").selectOption("SURVEY");
await page.getByRole("button", { name: "3. Run decision" }).click();
await waitOutcome(page, "SKIPPED_BY_GUARD");
console.log("BAE-4784 SKIPPED_BY_GUARD ok");

await page.getByRole("button", { name: "Run bundled PoC CSV" }).click();
await page.waitForFunction(() => {
  const p = [...document.querySelectorAll("p")].find((el) => el.textContent.includes("passed"));
  return p && /154 \/ 154 passed/.test(p.textContent ?? "");
}, undefined, { timeout: 120000 });
console.log("PoC batch 154/154 passed");

const realErrors = errors.filter((item) => !item.includes("favicon"));
if (realErrors.length) {
  console.error("page errors:", realErrors);
  process.exitCode = 1;
} else {
  console.log("browser e2e passed");
}
await browser.close();
