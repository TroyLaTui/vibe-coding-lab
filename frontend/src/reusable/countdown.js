/* Countdown rules shared by the clock, the time bar and their tests. No React, no DOM. */

/** "ok" above half the time, "warn" from half down to a fifth, "danger" below a fifth. */
export function timeLevel(left, total) {
  if (!(total > 0)) return "ok";
  const share = left / total;
  if (share > 0.5) return "ok";
  return share >= 0.2 ? "warn" : "danger";
}

/** Spoken only twice; the text stays the same between those marks, so it is read once each. */
export function timeAnnouncement(left, total) {
  if (left === null) return "";
  if (left <= 60_000 && total > 60_000) return "Còn dưới 1 phút";
  if (left <= 300_000 && total > 300_000) return "Còn dưới 5 phút";
  return "";
}

export const timeLeft = (endsAt, now) => Math.max(0, Date.parse(endsAt) - now);

/** The server's time, advanced by a monotonic clock: changing the device clock does nothing. */
export function serverClock(serverNow, mono = () => performance.now()) {
  const offset = Date.parse(serverNow) - mono();
  return () => mono() + offset;
}
