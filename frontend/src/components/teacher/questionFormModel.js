/* ============================================================
   What a teacher types is not what the grader stores. The form keeps natural fields
   (pairs, one word per blank, accepted spellings); this file converts both ways, so no
   teacher ever sees an index or JSON.
   ============================================================ */
export const questionTypes = {
  MULTIPLE_CHOICE: "Trắc nghiệm", FILL_BLANK: "Điền từ", MATCHING: "Ghép cặp", CLOZE: "Điền đoạn văn", TRUE_FALSE_NOT_GIVEN: "Đúng, sai, không đề cập",
};
export const levelQuestionTypes = [null, "MULTIPLE_CHOICE", "FILL_BLANK", "MATCHING", "CLOZE", "TRUE_FALSE_NOT_GIVEN"];
export const difficultyLabels = { EASY: "Dễ", MEDIUM: "Trung bình", HARD: "Khó" };
export const verdictLabels = { TRUE: "Đúng với bài (TRUE)", FALSE: "Trái với bài (FALSE)", NOT_GIVEN: "Bài không nói (NOT GIVEN)" };
export const limits = { options: [2, 6], answers: [1, 8], pairs: [3, 8], extras: [1, 8], blanks: [1, 8] };

const BLANK = /_{2,}/;
const blankCount = (text) => text.split(BLANK).length - 1;
const range = (length) => Array.from({ length }, (_, i) => i);
const list = (value) => (Array.isArray(value) ? value : []);
const atLeast = (values, length, fill = "") => [...values, ...range(Math.max(0, length - values.length)).map(() => (typeof fill === "function" ? fill() : fill))];
const pair = (left = "", right = "") => ({ left, right });

export const emptyForm = (type) => ({
  type, prompt: "", difficulty: "EASY", topic: "", explanation: "", studentHint: "",
  options: ["", "", "", ""], correct: null, sentence: "", answers: [""], pairs: range(4).map(() => pair()),
  passage: "", blanks: [], extras: [""], reading: "", statement: "", verdict: null,
});

/** Keeps one answer field per blank while the passage is being typed. */
export const withPassage = (form, passage) => ({ ...form, passage, blanks: range(Math.min(blankCount(passage), limits.blanks[1])).map((i) => form.blanks[i] ?? "") });

export function formFromRecord({ type, prompt, difficulty, topic, payload, correctAnswer }) {
  const form = { ...emptyForm(type), prompt: prompt ?? "", difficulty, topic: topic ?? "", explanation: payload.explanation ?? "", studentHint: payload.studentHint ?? "" };
  switch (type) {
    case "MULTIPLE_CHOICE": return { ...form, options: atLeast(list(payload.options), 2), correct: Number.isInteger(correctAnswer) ? correctAnswer : null };
    case "FILL_BLANK": {
      const main = typeof correctAnswer === "string" ? correctAnswer : "";
      return { ...form, sentence: payload.sentence ?? "", answers: atLeast([main, ...list(payload.acceptedAnswers).filter((item) => item && item !== main)], 1) };
    }
    case "MATCHING": {
      const right = list(payload.right);
      return { ...form, pairs: atLeast(list(payload.left).map((left, i) => pair(left, right[list(correctAnswer)[i]] ?? "")), 3, pair) };
    }
    case "CLOZE": {
      const bank = list(payload.bank);
      const used = list(correctAnswer);
      return { ...form, passage: list(payload.segments).join("___"), blanks: used.map((i) => bank[i] ?? ""), extras: atLeast(bank.filter((_, i) => !used.includes(i)), 1) };
    }
    default: return { ...form, reading: payload.passage ?? "", statement: payload.statement ?? "", verdict: correctAnswer ?? null };
  }
}

const clean = (value) => value.trim();
/** The question as the server stores it. Also valid for unfinished drafts. */
export function questionFromForm(form) {
  const base = { type: form.type, prompt: clean(form.prompt), difficulty: form.difficulty, topic: clean(form.topic) || null };
  const notes = { explanation: clean(form.explanation), ...(clean(form.studentHint) ? { studentHint: clean(form.studentHint) } : {}) };
  switch (form.type) {
    case "MULTIPLE_CHOICE": return { ...base, payload: { options: form.options.map(clean), ...notes }, correctAnswer: form.correct };
    case "FILL_BLANK": return { ...base, payload: { sentence: clean(form.sentence).replace(BLANK, "___"), acceptedAnswers: form.answers.map(clean).filter((item, i) => item || i === 0), ...notes }, correctAnswer: clean(form.answers[0]) };
    case "MATCHING": return { ...base, payload: { left: form.pairs.map((item) => clean(item.left)), right: form.pairs.map((item) => clean(item.right)), ...notes }, correctAnswer: range(form.pairs.length) };
    case "CLOZE": return { ...base, payload: { segments: form.passage.split(BLANK), bank: [...form.blanks, ...form.extras].map(clean), ...notes }, correctAnswer: range(form.blanks.length) };
    default: return { ...base, payload: { passage: clean(form.reading), statement: clean(form.statement), ...notes }, correctAnswer: form.verdict };
  }
}

/** Points a server message ("payload.right.2") at the field the teacher sees ("pairs.2.right"). */
export function formField(path, form) {
  const [head, name, at] = path.split(".");
  if (head === "correctAnswer") return { MULTIPLE_CHOICE: "correct", FILL_BLANK: "answers.0", MATCHING: "pairs", CLOZE: "blanks", TRUE_FALSE_NOT_GIVEN: "verdict" }[form.type];
  if (head !== "payload") return head;
  switch (name) {
    case "acceptedAnswers": return at === undefined ? "answers" : `answers.${at}`;
    case "left": case "right": return at === undefined ? "pairs" : `pairs.${at}.${name}`;
    case "segments": return "passage";
    case "bank": return at === undefined ? "extras" : Number(at) < form.blanks.length ? `blanks.${at}` : `extras.${Number(at) - form.blanks.length}`;
    case "passage": return "reading";
    default: return at === undefined ? name : `${name}.${at}`;
  }
}

const normalize = (value) => value.normalize("NFC").replace(/[\u2018\u2019\u02bc\uff07]/g, "'").trim().replace(/\s+/g, " ").toLowerCase();

/** Everything still missing before a question can be published. A draft may be saved without it. */
export function publishErrors(form) {
  const errors = {};
  const need = (field, value, message = "Mục này không được để trống.") => { if (!clean(value ?? "")) errors[field] ??= message; };
  const distinct = (entries, message) => {
    const seen = new Set();
    for (const [field, value] of entries) {
      const key = normalize(value);
      if (key && seen.has(key)) errors[field] ??= message;
      seen.add(key);
    }
  };
  need("prompt", form.prompt);
  need("explanation", form.explanation, "Học sinh cần lời giải để hiểu vì sao đúng.");
  switch (form.type) {
    case "MULTIPLE_CHOICE":
      form.options.forEach((option, i) => need(`options.${i}`, option));
      distinct(form.options.map((option, i) => [`options.${i}`, option]), "Lựa chọn này bị trùng.");
      if (form.correct === null || form.correct >= form.options.length) errors.correct = "Hãy chọn đáp án đúng.";
      break;
    case "FILL_BLANK":
      if (blankCount(form.sentence) !== 1) errors.sentence = "Câu cần đúng một chỗ trống. Bấm “Chèn chỗ trống” để thêm.";
      need("answers.0", form.answers[0], "Hãy nhập đáp án đúng.");
      distinct(form.answers.map((answer, i) => [`answers.${i}`, answer]), "Cách viết này đã có.");
      break;
    case "MATCHING":
      form.pairs.forEach((item, i) => { need(`pairs.${i}.left`, item.left); need(`pairs.${i}.right`, item.right); });
      distinct(form.pairs.map((item, i) => [`pairs.${i}.left`, item.left]), "Vế này bị trùng.");
      // Two equal right sides would both look correct to the student.
      distinct(form.pairs.map((item, i) => [`pairs.${i}.right`, item.right]), "Vế này bị trùng, học sinh sẽ không biết chọn cặp nào.");
      break;
    case "CLOZE": {
      const count = blankCount(form.passage);
      if (!count) errors.passage = "Đoạn văn cần ít nhất một chỗ trống. Bấm “Chèn chỗ trống” để thêm.";
      else if (count > limits.blanks[1]) errors.passage = `Tối đa ${limits.blanks[1]} chỗ trống.`;
      form.blanks.forEach((word, i) => need(`blanks.${i}`, word));
      form.extras.forEach((word, i) => need(`extras.${i}`, word, "Cần ít nhất một từ gây nhiễu."));
      distinct([...form.blanks.map((word, i) => [`blanks.${i}`, word]), ...form.extras.map((word, i) => [`extras.${i}`, word])], "Từ này bị trùng.");
      break;
    }
    default:
      need("reading", form.reading);
      need("statement", form.statement);
      if (!form.verdict) errors.verdict = "Hãy chọn kết luận đúng.";
  }
  return errors;
}

const PUBLIC = { MULTIPLE_CHOICE: ["options"], FILL_BLANK: ["sentence"], MATCHING: ["left", "right"], CLOZE: ["segments", "bank"], TRUE_FALSE_NOT_GIVEN: ["passage", "statement"] };
/** Mirrors the student serializer: answers, explanation and notes never reach the preview renderer. */
export function publicQuestion({ type, prompt, payload }, id = "teacher-question-preview") {
  return { id, type, prompt, payload: Object.fromEntries((PUBLIC[type] ?? []).map((field) => [field, payload[field]])) };
}

/** Order the words as a student would meet them, and move the answer with them. Cloze words are ordered by the question component itself. */
export function shuffledForPreview(question, order) {
  if (question.type !== "MATCHING") return question;
  const words = question.payload.right;
  const arranged = order(words.length);
  return { ...question, payload: { ...question.payload, right: arranged.map((i) => words[i]) }, correctAnswer: question.correctAnswer.map((i) => arranged.indexOf(i)) };
}

// The ref is updated synchronously, before React can render a disabled button.
export async function runQuestionAction(busyRef, action) {
  if (busyRef.current) return undefined;
  busyRef.current = true;
  try { return await action(); } finally { busyRef.current = false; }
}
