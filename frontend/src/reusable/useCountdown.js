import { useEffect, useRef, useState } from "react";
import { serverClock, timeLeft } from "./countdown";

/**
 * Milliseconds until `endsAt`, or null without a limit. Nothing is accumulated on this device:
 * every tick is `endsAt - server time`. Pass `now` (a server-synced clock) or the `serverNow`
 * of the reply that carried `endsAt`.
 */
export default function useCountdown(endsAt, { now, serverNow } = {}) {
  const [left, setLeft] = useState(null);
  const clock = useRef(now);
  clock.current = now ?? clock.current;
  useEffect(() => {
    if (!endsAt) { setLeft(null); return undefined; }
    const synced = serverNow ? serverClock(serverNow) : null;
    const tick = () => setLeft(timeLeft(endsAt, synced ? synced() : clock.current?.() ?? Date.now()));
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [endsAt, serverNow]);
  return left;
}
