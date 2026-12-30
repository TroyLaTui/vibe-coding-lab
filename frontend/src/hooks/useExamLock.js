import { useCallback, useEffect, useRef, useState } from "react";
import { enterFullscreen, fullscreenElement, leaveFullscreen, uuid } from "../services/fullscreen";

/*
 * Keeps a Level or Boss attempt on screen: fullscreen, no Back, a warning before the tab closes,
 * and one recorded event per absence.
 *
 * None of this can be airtight. No browser lets a page block Esc for certain (Keyboard Lock only
 * exists in some and can still be overridden by holding the key), and a learner can always switch
 * windows. The real protection is on the server: it counts the events and submits the attempt at
 * the limit, and it closes the attempt at its deadline.
 */
export default function useExamLock(session, active) {
  const [fullscreen, setFullscreen] = useState(() => Boolean(fullscreenElement()));
  const [covered, setCovered] = useState(false);
  const [backBlocked, setBackBlocked] = useState(false);
  const away = useRef(null);

  useEffect(() => {
    if (!session || !active) return undefined;
    let inside = Boolean(fullscreenElement());
    const leave = (type) => {
      if (!away.current) {
        away.current = { eventId: uuid(), type, at: performance.now() };
        void session.recordFocus({ eventId: away.current.eventId, type });
      }
      setCovered(true);
    };
    const visibility = () => { if (document.hidden) leave("TAB_HIDDEN"); };
    // Focus may only be moving inside the page, so look again once the event has settled.
    let blurTimer;
    const blur = () => { blurTimer = setTimeout(() => { if (!document.hasFocus()) leave("WINDOW_BLUR"); }, 0); };
    const lockEscape = () => { navigator.keyboard?.lock?.(["Escape"])?.catch(() => {}); };
    const change = () => {
      const now = Boolean(fullscreenElement());
      if (inside && !now) leave("FULLSCREEN_EXIT");
      if (now) lockEscape();
      inside = now;
      setFullscreen(now);
    };
    const unload = (event) => { event.preventDefault(); event.returnValue = ""; };

    // A second copy of this entry absorbs Back. Capture runs before the router's own listener.
    const { href } = window.location;
    const { state } = window.history;
    window.history.pushState(state, "", href);
    const back = (event) => {
      event.stopImmediatePropagation();
      window.history.pushState(state, "", href);
      setBackBlocked(true);
    };

    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("fullscreenchange", change);
    document.addEventListener("webkitfullscreenchange", change);
    window.addEventListener("blur", blur);
    window.addEventListener("beforeunload", unload);
    window.addEventListener("popstate", back, true);
    change();
    return () => {
      clearTimeout(blurTimer);
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("fullscreenchange", change);
      document.removeEventListener("webkitfullscreenchange", change);
      window.removeEventListener("blur", blur);
      window.removeEventListener("beforeunload", unload);
      window.removeEventListener("popstate", back, true);
      navigator.keyboard?.unlock?.();
      away.current = null;
      setCovered(false);
    };
  }, [session, active]);

  useEffect(() => { if (session && !active) void leaveFullscreen(); }, [session, active]);

  const goBack = useCallback(async () => {
    // Must be the first call: fullscreen needs the click itself.
    if (!await enterFullscreen()) return;
    const event = away.current;
    away.current = null;
    if (event) void session.recordFocus({ eventId: event.eventId, type: event.type, awayMs: Math.round(performance.now() - event.at) });
    setFullscreen(true);
    setCovered(false);
    void session.resync();
  }, [session]);

  return { fullscreen, covered, backBlocked, dismissBack: () => setBackBlocked(false), goBack };
}
