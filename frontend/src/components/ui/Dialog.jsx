import { useEffect, useId, useRef } from "react";

/** Native modal: focus stays inside, Esc closes, focus returns to the opener. */
export default function Dialog({ title, children, onClose, busy = false, className = "", closeLabel }) {
  const node = useRef(null);
  const id = useId();
  useEffect(() => {
    const dialog = node.current;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener?.isConnected && !opener.disabled) opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog ref={node} aria-modal="true" aria-labelledby={id} aria-busy={busy} className={`ui-dialog ${className}`}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose?.(); }}
      onClick={(event) => { if (event.target === node.current && !busy) onClose?.(); }}>
      <div className="ui-dialog__body">
        <div className="ui-dialog__head">
          <h2 id={id}>{title}</h2>
          {closeLabel && <button type="button" className="ui-dialog__close" aria-label={closeLabel} disabled={busy} onClick={onClose}>✕</button>}
        </div>
        {children}
      </div>
    </dialog>
  );
}
