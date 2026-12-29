import assert from "node:assert/strict";
import test from "node:test";
import { answerForKey, nextOpen } from "./navigation.js";

const q = (answer = null, confirmed = false) => ({ answer, confirmed });

test("goes to the next question still to do, wrapping round, and skips done ones", () => {
  const list = [q(1, true), q(), q(2, true), q(2, true), q()];
  assert.equal(nextOpen(list, 1, true), 4);
  assert.equal(nextOpen(list, 4, true), 1);
  assert.equal(nextOpen([q(1, true), q()], 1, true), -1, "the current one is not its own next");
});

test("in an exam an answered question counts as done; a blank text does not", () => {
  const list = [q(0), q("  "), q([null, 1]), q()];
  assert.equal(nextOpen(list, 0, false), 1);
  assert.equal(nextOpen(list, 1, false), 3);
  assert.equal(nextOpen(list, 3, false), 1);
});

test("letters and numbers choose only answers that exist", () => {
  const mc = { type: "MULTIPLE_CHOICE", payload: { options: ["a", "b", "c", "d"] } };
  assert.equal(answerForKey(mc, "B"), 1);
  assert.equal(answerForKey(mc, "4"), 3);
  assert.equal(answerForKey(mc, "e"), undefined);
  assert.equal(answerForKey(mc, "5"), undefined);
  const tf = { type: "TRUE_FALSE_NOT_GIVEN", payload: {} };
  assert.equal(answerForKey(tf, "n"), "NOT_GIVEN");
  assert.equal(answerForKey(tf, "2"), "FALSE");
  assert.equal(answerForKey({ type: "FILL_BLANK" }, "a"), undefined);
});
