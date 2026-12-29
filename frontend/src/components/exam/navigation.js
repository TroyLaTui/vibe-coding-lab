/* Where the action bar and the keyboard take the learner. Plain functions, tested with Node. */
import { hasAnswer } from "../quiz/answerState.js";

const answered = (question) => question.confirmed || hasAnswer(question.answer);

/** The next question still to do after `from`, going round to the start. -1 when `from` is the last one. */
export function nextOpen(questions, from, practice) {
  const open = (question) => (practice ? !question.confirmed : !answered(question));
  for (let step = 1; step < questions.length; step++) {
    const i = (from + step) % questions.length;
    if (open(questions[i])) return i;
  }
  return -1;
}

const TF_KEYS = ["TRUE", "FALSE", "NOT_GIVEN"];
/** The answer a key chooses on a choice question, or undefined. Letters follow the labels on screen. */
export function answerForKey(question, key) {
  const k = key.toLowerCase();
  if (question.type === "MULTIPLE_CHOICE") {
    const count = question.payload?.options?.length ?? 0;
    const i = /^[1-9]$/.test(k) ? Number(k) - 1 : "abcdefghij".indexOf(k);
    return i >= 0 && i < count ? i : undefined;
  }
  if (question.type === "TRUE_FALSE_NOT_GIVEN") {
    if (/^[1-3]$/.test(k)) return TF_KEYS[Number(k) - 1];
    return { t: "TRUE", f: "FALSE", n: "NOT_GIVEN" }[k];
  }
  return undefined;
}
