import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyForm, formField, formFromRecord, publicQuestion, publishErrors, questionFromForm, runQuestionAction, shuffledForPreview, withPassage } from "./questionFormModel.js";

const require = createRequire(import.meta.url);
const Module = require("node:module");

function load(relativePath, imports = {}) {
  const filename = fileURLToPath(new URL(relativePath, import.meta.url));
  const code = buildSync({
    entryPoints: [filename], bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic",
    external: ["react", "react/jsx-runtime", ...Object.keys(imports)],
    define: { "import.meta.env.PROD": "true", "import.meta.env.VITE_API_URL": '""' },
  }).outputFiles[0].text;
  const compiled = new Module(filename);
  compiled.filename = filename;
  compiled.paths = Module._nodeModulePaths(dirname(filename));
  const original = compiled.require.bind(compiled);
  compiled.require = name => Object.hasOwn(imports, name) ? imports[name] : original(name);
  compiled._compile(code, filename);
  return compiled.exports;
}

const service = load("../../services/teacherQuestionService.js");
const QuestionPreview = load("./QuestionPreview.jsx").default;
const common = { prompt: "Choose the right answer.", difficulty: "EASY", topic: null };
const explanation = "This is the editorial explanation.";
const cases = [
  { ...common, type: "MULTIPLE_CHOICE", payload: { options: ["Go", "Goes", "Going", "Gone"], explanation }, correctAnswer: 1 },
  { ...common, type: "FILL_BLANK", payload: { sentence: "She ___ home.", acceptedAnswers: ["goes"], explanation }, correctAnswer: "goes" },
  { ...common, type: "MATCHING", payload: { left: ["A", "B", "C", "D"], right: ["1", "2", "3", "4"], explanation }, correctAnswer: [0, 1, 2, 3] },
  { ...common, type: "CLOZE", payload: { segments: ["He ", " each day."], bank: ["walks", "walk"], explanation }, correctAnswer: [0] },
  { ...common, type: "TRUE_FALSE_NOT_GIVEN", payload: { passage: "Mai likes trains.", statement: "Mai likes buses.", explanation }, correctAnswer: "NOT_GIVEN" },
];

for (const question of cases) {
  test(`creates a valid ${question.type} through the shared cookie API`, async t => {
    const calls = [];
    t.mock.method(globalThis, "fetch", async (url, options) => {
      calls.push({ url, options });
      return Response.json({ id: "new-id", status: "DRAFT", version: 0 }, { status: 201 });
    });
    const form = formFromRecord(question);
    assert.deepEqual(publishErrors(form), {});
    assert.deepEqual(questionFromForm(form), question);
    assert.equal((await service.createTeacherQuestion("level", questionFromForm(form))).id, "new-id");
    assert.equal(calls[0].url, "/api/teacher/questions");
    assert.equal(calls[0].options.credentials, "include");
    assert.deepEqual(JSON.parse(calls[0].options.body), { levelId: "level", question });
    assert.ok(Object.keys(publishErrors(emptyForm(question.type))).length > 1);
  });
}

test("uses the API cursor, level and status without inferring a page number", async t => {
  let call;
  t.mock.method(globalThis, "fetch", async url => {
    call = url;
    return Response.json({ items: [], next: null });
  });
  assert.deepEqual(await service.listTeacherQuestions({ levelId: "level/1", before: "long cursor", status: "IN_REVIEW" }), { items: [], next: null });
  const url = new URL(call, "https://test.invalid");
  assert.equal(url.pathname, "/api/teacher/questions");
  assert.deepEqual(Object.fromEntries(url.searchParams), { levelId: "level/1", status: "IN_REVIEW", before: "long cursor" });
});

test("offers non-Boss Levels 1–5 of every tense, each with its tense", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async url => {
    calls.push(url);
    return calls.length === 1 ? Response.json({ tenses: [{ id: "ps", name: "Present Simple" }] })
      : Response.json({ levels: [{ id: 3, order: 3 }, { id: 1, order: 1 }, { id: 5, order: 5, isBoss: true }, { id: 6, order: 6 }] });
  });
  const levels = await service.getAuthoringLevels();
  assert.deepEqual(levels.map(level => level.id), [1, 3]);
  assert.equal(levels[0].tense.name, "Present Simple");
  assert.deepEqual(calls, ["/api/tenses", "/api/tenses/ps/levels"]);
});

test("does not invent Levels without a tense", async t => {
  const fetchStub = t.mock.method(globalThis, "fetch", async () => Response.json({ tenses: [] }));
  assert.deepEqual(await service.getAuthoringLevels(), []);
  assert.equal(fetchStub.mock.callCount(), 1);
});

test("sends backend versions, supersedesId and trimmed reject reason from the caller", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push([url, options.method, JSON.parse(options.body)]);
    return Response.json({});
  });
  await service.createTeacherQuestion("level", cases[0], "old-id");
  await service.editTeacherQuestion("q/1", 7, cases[0]);
  await service.submitTeacherQuestion("q", 8);
  await service.publishTeacherQuestion("q", 9);
  await service.rejectTeacherQuestion("q", 9, "Clarify this.");
  await service.archiveTeacherQuestion("q", 10);
  await service.publishOwnQuestion("q", 11);
  await service.retireOwnQuestion("q", 12);
  assert.deepEqual(calls, [
    ["/api/teacher/questions", "POST", { levelId: "level", question: cases[0], supersedesId: "old-id" }],
    ["/api/teacher/questions/q%2F1", "PUT", { version: 7, question: cases[0] }],
    ["/api/teacher/questions/q/submit", "POST", { version: 8 }],
    ["/api/admin/questions/q/publish", "POST", { version: 9 }],
    ["/api/admin/questions/q/reject", "POST", { version: 9, reason: "Clarify this." }],
    ["/api/admin/questions/q/archive", "POST", { version: 10 }],
    ["/api/teacher/questions/q/publish", "POST", { version: 11 }],
    ["/api/teacher/questions/q/archive", "POST", { version: 12 }],
  ]);
});

test("distinguishes stale-version 409 from a bank-shortage 409", async t => {
  const messages = ["Question is no longer an editable draft at this version.", "Change would leave the reviewed question bank below its requirements."];
  let attempt = 0;
  t.mock.method(globalThis, "fetch", async () => Response.json({ message: messages[attempt++] }, { status: 409 }));
  await assert.rejects(service.editTeacherQuestion("q", 1, cases[0]), error => {
    assert.equal(error.status, 409);
    assert.equal(service.questionActionError(error).refresh, true);
    return true;
  });
  await assert.rejects(service.archiveTeacherQuestion("q", 2), error => {
    const display = service.questionActionError(error);
    assert.equal(display.refresh, false);
    assert.match(display.message, /không còn đủ số câu/);
    return true;
  });
});

test("leaves pending form contents intact after a network failure", async t => {
  t.mock.method(globalThis, "fetch", async () => { throw new TypeError("Socket closed"); });
  const input = { ...formFromRecord(cases[0]), prompt: " Chuẩn bị bài mới. " };
  const question = questionFromForm(input);
  const gate = { current: false };
  await assert.rejects(runQuestionAction(gate, () => service.editTeacherQuestion("q", 4, question)), error => {
    assert.equal(error.status, 0);
    assert.match(service.questionActionError(error).message, /vẫn được giữ/);
    return true;
  });
  assert.equal(input.prompt, " Chuẩn bị bài mới. ");
  assert.equal(question.prompt, "Chuẩn bị bài mới.");
  assert.equal(gate.current, false);
});

test("a double submit sends only one versioned request", async t => {
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  const fetchStub = t.mock.method(globalThis, "fetch", async (_url, options) => {
    assert.deepEqual(JSON.parse(options.body), { version: 4 });
    await wait;
    return Response.json({ status: "IN_REVIEW" });
  });
  const gate = { current: false };
  const first = runQuestionAction(gate, () => service.submitTeacherQuestion("q", 4));
  assert.equal(await runQuestionAction(gate, () => service.submitTeacherQuestion("q", 4)), undefined);
  assert.equal(fetchStub.mock.callCount(), 1);
  release();
  assert.equal((await first).status, "IN_REVIEW");
});

const without = (type, change) => publishErrors({ ...formFromRecord(cases.find(item => item.type === type)), ...change });

test("puts each missing or duplicate value next to its own field", () => {
  assert.match(without("MULTIPLE_CHOICE", { options: ["A", " a ", "C", "D"] })["options.1"], /trùng/);
  assert.match(without("MULTIPLE_CHOICE", { correct: null }).correct, /đáp án đúng/);
  assert.match(without("MATCHING", { pairs: [{ left: "A", right: "1" }, { left: "B", right: "1" }, { left: "C", right: "" }] })["pairs.1.right"], /trùng/);
  assert.ok(without("MATCHING", { pairs: [{ left: "A", right: "1" }, { left: "B", right: "2" }, { left: "C", right: "" }] })["pairs.2.right"]);
  assert.match(without("CLOZE", { extras: [""] })["extras.0"], /gây nhiễu/);
  assert.match(without("TRUE_FALSE_NOT_GIVEN", { verdict: null }).verdict, /kết luận/);
  assert.match(without("FILL_BLANK", { explanation: " " }).explanation, /lời giải/);
});

test("needs exactly one blank and treats equal spellings as one", () => {
  assert.match(without("FILL_BLANK", { sentence: "She ___ and ___." }).sentence, /đúng một/);
  assert.match(without("FILL_BLANK", { sentence: "She goes home." }).sentence, /đúng một/);
  assert.match(without("FILL_BLANK", { answers: ["don't", "DON’T"] })["answers.1"], /đã có/);
});

test("gives a cloze passage one answer field per blank and keeps typed words", () => {
  const form = withPassage({ ...emptyForm("CLOZE"), blanks: ["walks"] }, "He ___ and ____ each day.");
  assert.deepEqual(form.blanks, ["walks", ""]);
  const question = questionFromForm({ ...form, blanks: ["walks", "runs"], extras: ["run"] });
  assert.deepEqual(question.payload.segments, ["He ", " and ", " each day."]);
  assert.deepEqual(question.payload.bank, ["walks", "runs", "run"]);
  assert.deepEqual(question.correctAnswer, [0, 1]);
});

test("shows an older matching record as pairs, whatever order its answer had", () => {
  const form = formFromRecord({ ...cases[2], correctAnswer: [1, 0, 3, 2] });
  assert.deepEqual(form.pairs.map(item => item.right), ["2", "1", "4", "3"]);
  const shuffled = shuffledForPreview(questionFromForm(form), () => [3, 2, 1, 0]);
  assert.deepEqual(shuffled.correctAnswer.map(i => shuffled.payload.right[i]), ["2", "1", "4", "3"]);
});

test("points a server error at the field the teacher sees", () => {
  const cloze = formFromRecord(cases[3]);
  assert.equal(formField("payload.bank.0", cloze), "blanks.0");
  assert.equal(formField("payload.bank.1", cloze), "extras.0");
  assert.equal(formField("payload.right.2", formFromRecord(cases[2])), "pairs.2.right");
  assert.equal(formField("correctAnswer", formFromRecord(cases[0])), "correct");
});

test("only sends writable data from an existing published record", () => {
  const stored = { ...cases[1], status: "PUBLISHED", version: 2, createdById: "private",
    payload: { ...cases[1].payload, metadata: { gradingPolicy: "FILL_BLANK_EXACT_V1" } } };
  assert.deepEqual(questionFromForm(formFromRecord(stored)), cases[1]);
});

test("student preview uses a type allowlist and renders malicious markup as text", () => {
  const stored = { ...cases[0], prompt: '<img src=x onerror="alert(1)">', reviewNote: "Private note",
    payload: { ...cases[0].payload, correctAnswer: 1, acceptedAnswers: ["Private variant"] } };
  assert.deepEqual(Object.keys(publicQuestion(stored).payload), ["options"]);
  assert.equal(Object.hasOwn(publicQuestion(stored), "correctAnswer"), false);
  const html = renderToStaticMarkup(createElement(QuestionPreview, { form: formFromRecord(stored) }));
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.doesNotMatch(html, /<img|editorial explanation|Private note|Private variant/);
});

test("guard redirects a student and restricts role-specific routes", () => {
  let role = "STUDENT";
  const { default: Access } = load("./QuestionAccess.jsx", {
    "../../hooks/useAuth": { useAuth: () => ({ user: { role } }) },
    "react-router-dom": { Navigate: ({ to }) => createElement("span", null, to), Outlet: () => "allowed" },
  });
  assert.match(renderToStaticMarkup(createElement(Access)), /\/home/);
  role = "TEACHER";
  assert.equal(renderToStaticMarkup(createElement(Access)), "allowed");
  assert.match(renderToStaticMarkup(createElement(Access, { only: "ADMIN" })), /\/teacher\/questions/);
  role = "ADMIN";
  assert.equal(renderToStaticMarkup(createElement(Access, { only: "ADMIN" })), "allowed");
  assert.match(renderToStaticMarkup(createElement(Access, { only: "TEACHER" })), /\/teacher\/questions/);
});
