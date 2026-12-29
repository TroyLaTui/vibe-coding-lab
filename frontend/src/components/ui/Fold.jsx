import { useEffect, useState } from "react";

const query = "(max-width: 767px)";

/** Open on wide screens. On phones it starts closed, so the next lesson stays near the top. */
export default function Fold({ title, children, className = "", id, always = false }) {
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && Boolean(window.matchMedia?.(query).matches));
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setNarrow(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  if (always || !narrow) return <section className={className} id={id}>{title}{children}</section>;
  return (
    <details className={`fold ${className}`} id={id} open={open} onToggle={(event) => { if (event.target === event.currentTarget) setOpen(event.currentTarget.open); }}>
      <summary>{title}<span className="fold__sign" aria-hidden="true">{open ? "−" : "+"}</span></summary>
      {open && children}
    </details>
  );
}
