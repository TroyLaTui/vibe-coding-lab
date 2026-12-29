import { useEffect } from "react";

/** Asks before the tab is closed or another menu item is opened while work is unsaved. */
export default function useUnsavedWarning(dirty) {
  useEffect(() => {
    if (!dirty) return undefined;
    const unload = (event) => { event.preventDefault(); event.returnValue = ""; };
    const click = (event) => {
      const link = event.target.closest?.("nav a[href], aside a[href], header a[href]");
      if (link && !link.target && !window.confirm("Nội dung chưa lưu sẽ mất. Rời trang?")) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => { window.removeEventListener("beforeunload", unload); document.removeEventListener("click", click, true); };
  }, [dirty]);
}
