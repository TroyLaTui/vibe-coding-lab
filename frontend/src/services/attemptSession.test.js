import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";

const Module = createRequire(import.meta.url)("node:module");
const filename = fileURLToPath(new URL("./attemptSession.js", import.meta.url));
const compiled = new Module(filename);
compiled._compile(buildSync({ entryPoints: [filename], bundle: true, write: false, format: "cjs", platform: "node",
  define: { "import.meta.env.PROD": "true", "import.meta.env.VITE_API_URL": '""' } }).outputFiles[0].text, filename);
const { AttemptSession } = compiled.exports;

const START = "2026-12-29T03:00:00.000Z";
const question = (id, extra = {}) => ({ id, position: 1, type: "MULTIPLE_CHOICE", payload: { options: ["a", "b", "c"] }, answer: null, flagged: false, revision: 0, confirmed: false, ...extra });
const attempt = (extra = {}) => ({ id: "a1", kind: "boss", status: "ACTIVE", serverNow: START, deadlineAt: "2026-12-29T03:15:00.000Z", questions: [question("q1"), question("q2")], ...extra });
const memory = () => { const m = new Map(); return { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: k => void m.delete(k) }; };
const open = (api, extra = {}) => new AttemptSession({ attempt: attempt(), userId: "u1", storage: memory(), delay: 0, api, ...extra });
const answerOf = (session, id = "q1") => session.getSnapshot().questions.find(item => item.id === id);
const httpError = (status, code, data) => Object.assign(new Error(code), { status, code, data });

test("quick changes are saved one at a time and the newest one wins", async () => {
  const sent = [];
  let release;
  const session = open({ saveDraft: async (_k, _id, body) => {
    sent.push(body);
    if (sent.length === 1) await new Promise(resolve => { release = resolve; });
    return { revision: body.revision, serverNow: START };
  } });
  session.setAnswer("q1", 0);
  const saving = session.flush();
  session.setAnswer("q1", 1);
  session.setAnswer("q1", 2);
  assert.equal(sent.length, 1);
  release();
  await saving;
  await session.flush();
  assert.deepEqual(sent.map(item => [item.answer, item.revision]), [[0, 1], [2, 2]]);
  assert.equal(answerOf(session).state, "saved");
  session.close();
});

test("a failed save keeps the answer, says so, and a reload brings it back", async () => {
  const storage = memory();
  const down = { saveDraft: async () => { throw httpError(503, "DOWN"); } };
  const session = open(down, { storage });
  session.setAnswer("q1", 2);
  assert.equal(await session.flush(), false);
  assert.equal(answerOf(session).answer, 2);
  assert.equal(answerOf(session).state, "error");
  await assert.rejects(session.submit(), { code: "UNSYNCED" });
  session.close();
  const reloaded = open({ saveDraft: async (_k, _i, body) => ({ revision: body.revision, serverNow: START }) }, { storage });
  assert.equal(answerOf(reloaded).answer, 2);
  assert.equal(await reloaded.flush(), true);
  reloaded.close();
  const other = open(down, { storage, userId: "u2" });
  assert.equal(answerOf(other).answer, null);
  other.close();
});

test("a newer answer from another tab is shown instead of being replaced", async () => {
  const session = open({ saveDraft: async () => { throw httpError(409, "DRAFT_STALE", { question: question("q1", { answer: 1, revision: 4 }), serverNow: START }); } });
  session.setAnswer("q1", 0);
  await session.flush();
  assert.equal(answerOf(session).answer, 1);
  assert.match(session.getSnapshot().notice, /tab khác/);
  session.close();
});

test("time follows the server, not the device clock", () => {
  let now = 1000;
  const session = open({}, { mono: () => now });
  now += 60_000;
  assert.equal(session.remaining(), 14 * 60_000);
  now += 20 * 60_000;
  assert.equal(session.remaining(), 0);
  session.close();
  const untimed = open({}, { attempt: attempt({ deadlineAt: null }) });
  assert.equal(untimed.remaining(), null);
  untimed.close();
});

test("repeated submit clicks send one request and lock the answers", async () => {
  let calls = 0;
  const session = open({ submitAttempt: async () => { calls++; return attempt({ status: "COMPLETED" }); } });
  await Promise.all([session.submit(), session.submit(), session.submit()]);
  assert.equal(calls, 1);
  assert.equal(session.getSnapshot().phase, "ended");
  assert.equal(session.setAnswer("q1", 1), false);
});

test("a practice answer locks only after the server accepted it", async () => {
  let fail = true;
  const session = open({ saveDraft: async (_k, _i, body) => ({ revision: body.revision, serverNow: START }), confirmAnswer: async (_k, _i, body) => {
    if (fail) throw httpError(500, "DOWN");
    return { serverNow: START, question: question("q1", { answer: body.answer, confirmed: true, revision: 3 }) };
  } });
  assert.equal(await session.confirm("q1"), false);
  session.setAnswer("q1", 1);
  assert.equal(await session.confirm("q1"), false);
  assert.equal(answerOf(session).confirmed, false);
  assert.equal(answerOf(session).state, "confirm-error");
  assert.equal(session.setAnswer("q1", 2), true);
  fail = false;
  assert.equal(await session.confirm("q1"), true);
  assert.equal(answerOf(session).confirmed, true);
  assert.equal(session.setAnswer("q1", 0), false);
  session.close();
});

test("leaving the screen saves the answer first, then takes the server's count or result", async () => {
  const calls = [];
  let reply = { recorded: true, violations: 1, violationLimit: 3 };
  const session = open({
    saveDraft: async (_kind, _id, body) => { calls.push("save"); return { revision: body.revision, serverNow: START }; },
    recordFocus: async () => { calls.push("event"); return reply; },
  }, { delay: 60_000 });
  session.setAnswer("q1", 2);
  await session.recordFocus({ eventId: "e1", type: "FULLSCREEN_EXIT" });
  assert.deepEqual(calls, ["save", "event"]);
  assert.equal(session.getSnapshot().attempt.violations, 1);
  reply = { recorded: true, violations: 3, violationLimit: 3, attempt: attempt({ status: "COMPLETED", endReason: "VIOLATION", violations: 3 }) };
  await session.recordFocus({ eventId: "e2", type: "TAB_HIDDEN" });
  assert.equal(session.getSnapshot().phase, "ended");
  assert.equal(session.getSnapshot().attempt.endReason, "VIOLATION");
  session.close();
});
