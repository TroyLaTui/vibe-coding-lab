import { useEffect, useRef } from "react";

/** A native modal opened last, so it also covers any dialog of the exam. Esc does not dismiss it. */
export default function Cover({ label, children }) {
  const node = useRef(null);
  useEffect(() => {
    const dialog = node.current;
    let mounted = true;
    dialog.showModal();
    // Some browsers close a modal on a second Esc even when cancel is prevented.
    const reopen = () => { if (mounted && !dialog.open) dialog.showModal(); };
    dialog.addEventListener("close", reopen);
    return () => { mounted = false; dialog.removeEventListener("close", reopen); dialog.close(); };
  }, []);
  return <dialog ref={node} className="exam-cover" aria-label={label} onCancel={(event) => event.preventDefault()}><div className="academy-card">{children}</div></dialog>;
}
