import Button from "./Button";

/** The shared loading, empty and error message. An error always offers a way forward. */
export default function StatePanel({ kind = "empty", title, children, onRetry, retryLabel = "Thử lại", action }) {
  if (kind === "loading") return <p role="status" className="state-panel state-panel--loading">{title ?? "Đang tải…"}</p>;
  return (
    <div role={kind === "error" ? "alert" : undefined} className={`state-panel academy-card state-panel--${kind}`}>
      {title && <h2>{title}</h2>}
      {children && <div className="state-panel__text">{children}</div>}
      {(onRetry || action) && <div className="state-panel__actions">
        {onRetry && <Button type="button" variant={action ? "secondary" : "primary"} onClick={onRetry}>{retryLabel}</Button>}
        {action}
      </div>}
    </div>
  );
}
