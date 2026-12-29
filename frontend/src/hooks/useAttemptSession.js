import { useEffect, useState, useSyncExternalStore } from "react";
import { AttemptSession } from "../services/attemptSession";

const RESYNC_MS = 60_000;
const none = () => () => {};
const nothing = () => null;

/** Runs one attempt while the page is open. Returns null until the session exists. */
export default function useAttemptSession(attempt, userId, legacyDraft) {
  const [session, setSession] = useState(null);
  useEffect(() => {
    if (!attempt || !userId) return undefined;
    const current = new AttemptSession({ attempt, userId, legacyDraft });
    setSession(current);
    const resync = () => { if (!document.hidden) void current.resync(); };
    const leave = () => current.flushOnLeave();
    const visibility = () => (document.hidden ? leave() : resync());
    const warn = (event) => { if (current.getSnapshot().phase === "active" && current.getSnapshot().unsynced) event.preventDefault(); };
    const timer = attempt.deadlineAt ? setInterval(resync, RESYNC_MS) : null;
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("online", resync);
    window.addEventListener("pageshow", resync);
    window.addEventListener("pagehide", leave);
    window.addEventListener("beforeunload", warn);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("online", resync);
      window.removeEventListener("pageshow", resync);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("beforeunload", warn);
      current.close();
      setSession(null);
    };
    // One session per attempt id: later copies of the same attempt come from the session itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt?.id, userId]);
  const snapshot = useSyncExternalStore(session?.subscribe ?? none, session?.getSnapshot ?? nothing);
  return session && snapshot ? { session, snapshot } : null;
}
