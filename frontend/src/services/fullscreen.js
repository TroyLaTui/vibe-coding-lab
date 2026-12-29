/* Browser differences only. iPhone Safari has no fullscreen for pages: the exam then runs in the focus layout. */
const page = () => document.documentElement;
export const fullscreenElement = () => document.fullscreenElement ?? document.webkitFullscreenElement ?? null;
export const fullscreenSupported = () => Boolean(page().requestFullscreen ?? page().webkitRequestFullscreen)
  && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled ?? false);

/** Must be called directly inside a click handler, before any await. */
export async function enterFullscreen() {
  if (fullscreenElement()) return true;
  if (!fullscreenSupported()) return false;
  try {
    await (page().requestFullscreen ? page().requestFullscreen({ navigationUI: "hide" }) : page().webkitRequestFullscreen());
    return true;
  } catch { return false; }
}

export async function leaveFullscreen() {
  if (!fullscreenElement()) return;
  try { await (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen()); } catch { /* Already gone. */ }
}

/** crypto.randomUUID is missing on plain-http LAN addresses, where phones are often tested. */
export function uuid() {
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}
