import Dialog from "../components/ui/Dialog";
import { attemptStatus } from "./attemptStatus";

const dateTime = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });

/** Finished attempts of one lesson; each row opens its review. */
export default function AttemptHistoryDialog({ title, attempts, onOpen, onClose }) {
  return (
    <Dialog title={title} closeLabel="Đóng" onClose={onClose}>
      {attempts.length === 0 ? <p className="text-muted">Chưa có bài đã nộp.</p> : (
        <ul className="attempt-list">
          {attempts.map((attempt) => (
            <li key={attempt.id}>
              <button type="button" className="attempt-list__item" onClick={() => onOpen(attempt)}>
                <strong>{attempt.score} điểm</strong>
                <span>{dateTime.format(new Date(attempt.completedAt))}<small>{attemptStatus(attempt.endReason)}</small></span>
                <span aria-hidden="true" className="attempt-list__go">→</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
