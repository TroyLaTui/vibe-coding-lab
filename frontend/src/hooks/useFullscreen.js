import { useCallback, useEffect, useState } from "react";
import { enterFullscreen, fullscreenElement, fullscreenSupported } from "../services/fullscreen";

/** Whether the page is fullscreen right now, kept current as the learner enters or leaves it. */
export default function useFullscreen() {
  const [active, setActive] = useState(() => Boolean(fullscreenElement()));
  useEffect(() => {
    const change = () => setActive(Boolean(fullscreenElement()));
    document.addEventListener("fullscreenchange", change);
    document.addEventListener("webkitfullscreenchange", change);
    return () => {
      document.removeEventListener("fullscreenchange", change);
      document.removeEventListener("webkitfullscreenchange", change);
    };
  }, []);
  // Must run inside a click: browsers refuse fullscreen without one.
  const enter = useCallback(() => enterFullscreen(), []);
  return { active, supported: fullscreenSupported(), enter };
}
