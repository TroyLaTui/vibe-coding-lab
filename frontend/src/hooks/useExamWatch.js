import { useCallback, useEffect, useRef, useState } from "react";
import { enterFullscreen, fullscreenElement, fullscreenSupported, leaveFullscreen, uuid } from "../services/fullscreen";

/* Notices when the learner leaves the exam screen and covers the questions until they return.
   One absence is one event, however many browser signals it produces. It only informs the
   teacher; the clock keeps running and nothing is deducted. */
export default function useExamWatch(session, active) {
  const [covered, setCovered] = useState(false);
  const [fullscreen, setFullscreen] = useState(() => Boolean(fullscreenElement()));
  const away = useRef(null);
  const inside = useRef(Boolean(fullscreenElement()));

  useEffect(() => {
    if (!session || !active) return undefined;
    inside.current = Boolean(fullscreenElement());
    const leave = (type) => {
      if (!away.current) {
        away.current = { eventId: uuid(), type, at: performance.now() };
        const { eventId } = away.current;
        void session.recordFocus({ eventId, type });
      }
      setCovered(true);
    };
    const visibility = () => { if (document.hidden) leave("TAB_HIDDEN"); };
    const change = () => {
      const now = Boolean(fullscreenElement());
      if (inside.current && !now) leave("FULLSCREEN_EXIT");
      inside.current = now;
      setFullscreen(now);
    };
    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("fullscreenchange", change);
    document.addEventListener("webkitfullscreenchange", change);
    change();
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("fullscreenchange", change);
      document.removeEventListener("webkitfullscreenchange", change);
      away.current = null;
      setCovered(false);
    };
  }, [session, active]);

  // The exam is over or left on purpose: listeners are gone, so this is not counted as leaving.
  useEffect(() => { if (session && !active) void leaveFullscreen(); }, [session, active]);

  const goBack = useCallback(async () => {
    const entering = enterFullscreen();
    const event = away.current;
    away.current = null;
    if (event) void session.recordFocus({ eventId: event.eventId, type: event.type, awayMs: Math.round(performance.now() - event.at) });
    await entering;
    setCovered(false);
    void session.resync();
  }, [session]);

  return { covered, fullscreen, supported: fullscreenSupported(), goBack, retryFullscreen: enterFullscreen };
}
