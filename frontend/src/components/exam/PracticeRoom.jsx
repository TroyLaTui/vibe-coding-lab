import { useEffect, useState } from "react";
import useAttemptSession from "../../hooks/useAttemptSession";
import useFullscreen from "../../hooks/useFullscreen";
import { formatClock } from "../quiz/answerState";
import Button from "../ui/Button";
import Dialog from "../ui/Dialog";
import AttemptRunner from "./AttemptRunner";

const elapsedKey = (id) => `vibe.practice-elapsed:${id}`;
/** Counts only time spent with the page open; practice has no limit. */
function useElapsed(attemptId) {
  const [seconds, setSeconds] = useState(() => { try { return Number(localStorage.getItem(elapsedKey(attemptId))) || 0; } catch { return 0; } });
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) setSeconds((value) => {
        try { localStorage.setItem(elapsedKey(attemptId), String(value + 1)); } catch { /* Only a display. */ }
        return value + 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [attemptId]);
  return { seconds, forget: () => { try { localStorage.removeItem(elapsedKey(attemptId)); } catch { /* Only a display. */ } } };
}

/** Shown when the page opened without a click (a reload or a shared link): one tap brings back fullscreen. */
function EnterCard({ title, done, total, onEnter, onSkip, onLeave, leaveLabel }) {
  return (
    <main className="exam-room practice-room practice-gate">
      <section className="academy-card practice-gate__card" aria-labelledby="practice-gate-title">
        <p className="academy-eyebrow">{done ? "Làm tiếp bài đang dở" : "Sẵn sàng vào bài"}</p>
        <h1 id="practice-gate-title">{title}</h1>
        <p>{done ? `Em đã chốt ${done}/${total} câu. Bài làm được giữ nguyên.` : `${total} câu, không giới hạn thời gian.`}</p>
        <Button type="button" size="lg" autoFocus onClick={onEnter}>{done ? "Làm tiếp" : "Vào bài"}</Button>
        <div className="practice-gate__more">
          <button type="button" className="quiz-text-button" onClick={onSkip}>Làm không cần toàn màn hình</button>
          <button type="button" className="quiz-text-button" onClick={onLeave}><span aria-hidden="true">←</span> {leaveLabel}</button>
        </div>
      </section>
    </main>
  );
}

export default function PracticeRoom({ attempt, userId, title, subtitle, legacyDraft, onLeave, leaveLabel, onRestart, onCompleted }) {
  const live = useAttemptSession(attempt, userId, legacyDraft);
  const { seconds, forget } = useElapsed(attempt.id);
  const [asking, setAsking] = useState(false);
  const fullscreen = useFullscreen();
  // Entering from a button is already fullscreen. Only a page opened without a click asks once.
  const [gate, setGate] = useState(() => fullscreen.supported && !fullscreen.active);
  if (!live) return <main className="exam-room exam-room--loading"><p role="status">Đang mở bài…</p></main>;
  const { session, snapshot } = live;
  const done = snapshot.questions.filter((question) => question.confirmed).length;
  if (gate) return <EnterCard title={title} done={done} total={snapshot.questions.length} leaveLabel={leaveLabel} onLeave={onLeave}
    onSkip={() => setGate(false)} onEnter={() => { void fullscreen.enter(); setGate(false); }} />;
  return <main className="exam-room practice-room">
    <AttemptRunner session={session} snapshot={snapshot} onCompleted={(finished) => { forget(); onCompleted(finished); }}
      renderHeader={({ index, total }) => (
        <header className="practice-head">
          <div className="practice-head__row">
            <button type="button" className="quiz-text-button" onClick={onLeave}><span aria-hidden="true">←</span> {leaveLabel}</button>
            <p className="practice-head__time">Đã làm <strong>{formatClock(seconds * 1000)}</strong></p>
          </div>
          <div className="practice-head__row">
            <div className="min-w-0"><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
            <p className="practice-head__place">Câu {index + 1}/{total}</p>
          </div>
          <div className="practice-head__bar" role="progressbar" aria-label="Số câu đã chốt" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}><span style={{ width: `${(done / total) * 100}%` }} /></div>
          <div className="practice-head__row practice-head__foot">
            <p>{done}/{total} câu đã chốt</p>
            {fullscreen.supported && !fullscreen.active && <button type="button" className="quiz-text-button practice-head__fullscreen" onClick={fullscreen.enter}>Mở toàn màn hình</button>}
            {onRestart && done > 0 && <button type="button" className="quiz-text-button" onClick={() => setAsking(true)}>Làm lại từ đầu</button>}
          </div>
        </header>
      )} />
    {asking && <RestartDialog done={done} total={snapshot.questions.length} onClose={() => setAsking(false)} onConfirm={onRestart} />}
  </main>;
}

export function RestartDialog({ done, total, onClose, onConfirm }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Dialog title="Làm lại từ đầu?" busy={busy} onClose={onClose}>
      <p>Lượt đang làm ({done}/{total} câu) sẽ dừng lại và em bắt đầu một lượt mới. Các bài đã nộp trước đây vẫn được giữ.</p>
      {error && <p role="alert" className="notice notice--error">{error}</p>}
      <div className="dialog-buttons">
        <Button type="button" variant="secondary" disabled={busy} onClick={async () => {
          setBusy(true);
          setError("");
          try { await onConfirm(); } catch (cause) { setError(cause?.message || "Chưa làm lại được. Hãy thử lại."); setBusy(false); }
        }}>{busy ? "Đang tạo lượt mới…" : "Làm lại từ đầu"}</Button>
        <Button type="button" autoFocus disabled={busy} onClick={onClose}>Giữ lượt này</Button>
      </div>
    </Dialog>
  );
}
