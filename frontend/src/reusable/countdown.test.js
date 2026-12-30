import assert from "node:assert/strict";
import test from "node:test";
import { serverClock, timeAnnouncement, timeLeft, timeLevel } from "./countdown.js";

test("colour thresholds: above half, down to a fifth, below a fifth", () => {
  const total = 1_200_000;
  assert.equal(timeLevel(total, total), "ok");
  assert.equal(timeLevel(600_001, total), "ok");
  assert.equal(timeLevel(600_000, total), "warn");
  assert.equal(timeLevel(240_000, total), "warn");
  assert.equal(timeLevel(239_999, total), "danger");
  assert.equal(timeLevel(0, total), "danger");
  assert.equal(timeLevel(0, 0), "ok");
});

test("announces only the five minute and one minute marks, and only when they are news", () => {
  const total = 1_200_000;
  assert.equal(timeAnnouncement(300_001, total), "");
  assert.equal(timeAnnouncement(300_000, total), "Còn dưới 5 phút");
  assert.equal(timeAnnouncement(60_001, total), "Còn dưới 5 phút");
  assert.equal(timeAnnouncement(60_000, total), "Còn dưới 1 phút");
  assert.equal(timeAnnouncement(200_000, 240_000), "");
  assert.equal(timeAnnouncement(null, total), "");
});

test("time left follows the server clock, not the device date, and never goes below zero", () => {
  let mono = 5000;
  const now = serverClock("2026-01-01T00:00:00.000Z", () => mono);
  const endsAt = "2026-01-01T00:20:00.000Z";
  assert.equal(timeLeft(endsAt, now()), 1_200_000);
  mono += 90_000;
  assert.equal(timeLeft(endsAt, now()), 1_110_000);
  mono += 2_000_000;
  assert.equal(timeLeft(endsAt, now()), 0);
});
