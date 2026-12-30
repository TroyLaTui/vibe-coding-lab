/*
 * Browser checks for a locked Level attempt: leaving fullscreen and running out of time.
 *
 * Needs a running app on a throwaway database with the lesson content loaded:
 *   DATABASE_URL  the same database the backend uses; must be named todo_app_coin_test_<digits>
 *   E2E_URL       the frontend, default http://127.0.0.1:5173
 *   PLAYWRIGHT_MODULE  path to playwright or playwright-core when it is not installed here
 * Run: npm run test:e2e
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test, { after, before } from "node:test";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const { PrismaClient } = require("../../fullstack-todo-app-jwt-authentication/node_modules/@prisma/client");

const base = process.env.E2E_URL || "http://127.0.0.1:5173";
assert.match(new URL(process.env.DATABASE_URL ?? "postgresql://x/missing").pathname, /^\/todo_app_coin_test_\d+$/, "Point DATABASE_URL at a throwaway test database.");

const db = new PrismaClient();
let browser;
let page;
let tenseId;
let levelId;
const email = `e2e-${Date.now()}@test.local`;

before(async () => {
  browser = await chromium.launch({ channel: "chrome", headless: !process.env.E2E_HEADED });
  page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await page.goto(`${base}/login`);
  const status = await page.evaluate(async (body) => (await fetch("/auth/register", {
    method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body,
  })).status, JSON.stringify({ email, password: `E2e-${Date.now()}-pass`, name: "E2E" }));
  assert.ok(status === 200 || status === 201, `register failed with ${status}`);
  const level = await db.level.findFirstOrThrow({ where: { order: 1, tense: { code: "PRESENT_SIMPLE" } } });
  ({ tenseId, id: levelId } = level);
});

after(async () => {
  await browser?.close();
  await db.$disconnect();
});

const current = () => db.levelAttempt.findFirstOrThrow({
  where: { user: { email }, levelId }, orderBy: { startedAt: "desc" }, include: { focusEvents: true },
});
const fullscreen = () => page.evaluate(() => Boolean(document.fullscreenElement));
const cover = () => page.locator("dialog.exam-cover");

test("opening the lesson creates nothing until Bắt đầu, which enters fullscreen", async () => {
  await page.goto(`${base}/play/${levelId}`);
  await page.getByRole("button", { name: "Bắt đầu" }).waitFor();
  assert.equal(await db.levelAttempt.count({ where: { user: { email } } }), 0);
  await page.getByRole("button", { name: "Bắt đầu" }).click();
  await page.getByRole("button", { name: "Nộp bài" }).waitFor();
  assert.equal(await fullscreen(), true);
  assert.equal(await page.getByRole("button", { name: /Thoát|Danh sách bài/ }).count(), 0);
  const attempt = await current();
  assert.equal(attempt.deadlineAt - attempt.startedAt, 1200_000);
});

test("Back does not leave the attempt", async () => {
  const url = page.url();
  await page.evaluate(() => window.history.back());
  await page.getByText("Em đang làm bài nên không quay lại được").waitFor();
  assert.equal(page.url(), url);
});

test("leaving fullscreen covers the lesson, is counted, survives a reload and submits at three", async () => {
  await page.locator(".runner__question input[type=radio], .runner__question button, .runner__question label").first().click();
  for (let round = 1; round <= 1; round++) {
    await page.evaluate(() => document.exitFullscreen());
    await cover().getByRole("heading", { name: "Bạn đã thoát toàn màn hình" }).waitFor();
    await cover().getByText(`Số lần rời màn hình: ${round}/3`).waitFor();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    assert.equal(await cover().isVisible(), true, "Esc must not dismiss the cover");
    await cover().getByRole("button", { name: "Quay lại làm bài" }).click();
    await cover().waitFor({ state: "detached" });
    assert.equal(await fullscreen(), true);
  }
  const events = (await current()).focusEvents;
  assert.equal(events.length, 1);
  assert.ok(events.every((event) => event.type === "FULLSCREEN_EXIT" && event.awayMs >= 0));

  // A reload is itself a departure. It comes back to the introduction with the same clock and the count from the server.
  const before = await current();
  page.once("dialog", (dialog) => dialog.accept());
  await page.reload();
  await page.getByRole("button", { name: "Tiếp tục làm bài" }).click();
  await page.getByRole("button", { name: "Nộp bài" }).waitFor();
  assert.equal((await current()).id, before.id);
  assert.deepEqual((await current()).deadlineAt, before.deadlineAt);
  assert.equal((await current()).focusEvents.length, 2, "the reload is counted once");

  await page.evaluate(() => document.exitFullscreen());
  await page.getByText("Tự nộp do rời màn hình").waitFor();
  const finished = await current();
  assert.equal(finished.status, "COMPLETED");
  assert.equal(finished.endReason, "VIOLATION");
});

test("when the time is over the page submits what was saved and shows the result", async () => {
  await page.goto(`${base}/play/${levelId}`);
  await page.getByRole("button", { name: "Bắt đầu" }).click();
  await page.getByRole("button", { name: "Nộp bài" }).waitFor();
  const attempt = await current();
  await db.levelAttempt.update({ where: { id: attempt.id }, data: { deadlineAt: new Date(Date.now() + 4000) } });
  await page.reload();
  await page.getByRole("button", { name: "Tiếp tục làm bài" }).click();
  await page.getByText("Tự nộp khi hết giờ").waitFor({ timeout: 20_000 });
  assert.equal((await current()).endReason, "TIMEOUT");
});

test("the lesson list opens finished attempts in a dialog that returns focus", async () => {
  await page.goto(`${base}/tenses/${tenseId}/levels`);
  const opener = page.getByRole("button", { name: /Bài đã làm \(\d+\)/ }).first();
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Bài đã làm · Level 1" });
  await dialog.waitFor();
  assert.equal(await dialog.getByRole("listitem").count(), 2);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.equal(await opener.evaluate((node) => node === document.activeElement), true);
});
