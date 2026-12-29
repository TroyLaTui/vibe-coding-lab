import assert from "node:assert/strict";
import test from "node:test";
import { formatClock, hasAnswer, isComplete, place, reusesWords, slots, stableOrder } from "./answerState.js";

const pairs = { type: "MATCHING", payload: { left: ["a", "b", "c"], right: ["1", "2", "3"] } };

test("a question can be confirmed only when every part is filled in", () => {
  assert.equal(isComplete(pairs, [0, null, 2]), false);
  assert.equal(isComplete(pairs, [0, 1, 2]), true);
  assert.equal(isComplete(pairs, [0, 1, 3]), false);
  assert.equal(isComplete({ type: "FILL_BLANK" }, "   "), false);
  assert.equal(isComplete({ type: "MULTIPLE_CHOICE", payload: { options: ["a", "b"] } }, 0), true);
  assert.equal(isComplete({ type: "UNKNOWN" }, 0), false);
});

test("an unfinished answer counts as started, an empty one does not", () => {
  assert.equal(hasAnswer([null, 1]), true);
  assert.equal(hasAnswer([null, null]), false);
  assert.equal(hasAnswer(0), true);
  assert.equal(hasAnswer(" "), false);
  assert.deepEqual(slots(pairs, null), [null, null, null]);
});

test("a single-use word leaves its old place; old sets may reuse a word", () => {
  assert.deepEqual(place([0, 1, null], 2, 0), [null, 1, 0]);
  assert.deepEqual(place([0, 1, null], 2, 0, true), [0, 1, 0]);
  assert.deepEqual(place([0, null, null], 0, null), [null, null, null]);
  assert.equal(reusesWords(pairs), false);
  assert.equal(reusesWords({ payload: { left: ["a", "b"], right: ["1"] } }), true);
});

test("word order is stable for a question and keeps every word", () => {
  assert.deepEqual(stableOrder("q1", 6), stableOrder("q1", 6));
  assert.deepEqual([...stableOrder("q1", 6)].sort(), [0, 1, 2, 3, 4, 5]);
});

test("the clock shows the last second and never goes below zero", () => {
  assert.equal(formatClock(900_000), "15:00");
  assert.equal(formatClock(1), "00:01");
  assert.equal(formatClock(-5), "00:00");
  assert.equal(formatClock(3_661_000), "1:01:01");
});
