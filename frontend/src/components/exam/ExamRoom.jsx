import { useEffect, useRef, useState } from "react";
import { formatClock } from "../quiz/answerState";
import Button from "../ui/Button";
import Dialog from "../ui/Dialog";
import useAttemptSession from "../../hooks/useAttemptSession";
import useExamWatch from "../../hooks/useExamWatch";
import AttemptRunner from "./AttemptRunner";

const MINUTE = 60_000;

/** Ticks from the server's clock and asks the session to close the attempt at zero. */
function useRemaining(session) {
  const [left, setLeft] = useState(() => session?.remaining() ?? null);
  useEffect(() => {
    if (!session) return undefined;
    const tick = () => {
      const now = session.remaining();
      setLeft(now);
      if (now === 0) void session.expire();
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [session]);
  return left;
}

/** Warns twice, and only where the exam is long enough for the warning to be news. */
function lowTime(attempt, left) {
  if (left === null || !attempt.deadlineAt) return null;
  const total = Date.parse(attempt.deadlineAt) - Date.parse(attempt.startedAt);
  if (left <= MINUTE && total > 2 * MINUTE) return { level: "last", text: "Còn dưới 1 phút" };
  if (left <= 5 * MINUTE && total > 10 * MINUTE) return { level: "low", text: "Còn dưới 5 phút" };
  return left <= 15_000 ? { level: "last", text: "Sắp hết giờ" } : null;
}

/** A native modal opened last, so it also covers any dialog of the exam. Esc does not dismiss it. */
function Cover({ label, children }) {
  const node = useRef(null);
  useEffect(() => { const dialog = node.current; dialog.showModal(); return () => dialog.close(); }, []);
  return <dialog ref={node} className="exam-cover" aria-label={label} onCancel={(event) => event.preventDefault()}><div className="academy-card">{children}</div></dialog>;
}

export default function ExamRoom({ attempt: initial, userId, onCompleted, onExit }) {
  const live = useAttemptSession(initial, userId);
  const [leaving, setLeaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const session = live?.session ?? null;
  const phase = live?.snapshot.phase;
  const watch = useExamWatch(session, !leaving && Boolean(phase) && phase !== "ended");
  const left = useRemaining(session);
  if (!live) return <main className="exam-room exam-room--loading"><p role="status">Đang vào phòng thi…</p></main>;

  const { snapshot } = live;
  const { attempt } = snapshot;
  const warning = lowTime(attempt, left);
  const clock = left === null ? "" : formatClock(left);
  const over = phase === "expired";
  const hidden = watch.covered && phase === "active";

  const exit = async () => {
    setLeaving(true);
    await Promise.race([session.flush(), new Promise((resolve) => { setTimeout(resolve, 1500); })]);
    onExit();
  };

  return (
    <main className="exam-room">
      <div data-covered={hidden || over}>
        <AttemptRunner paused={hidden || over} session={session} snapshot={snapshot} clockText={clock} onCompleted={onCompleted}
          renderHeader={({ index, total, onSubmit, locked }) => (
            <header className="exam-head">
              <button type="button" className="exam-head__exit" onClick={() => setAsking(true)}><span aria-hidden="true">←</span> Thoát</button>
              <div className="exam-head__title"><h1>{attempt.title}</h1><p>Câu {index + 1}/{total}</p></div>
              {left !== null && <p className="exam-clock" data-level={warning?.level} role="timer" aria-label={`Thời gian còn lại ${clock}`}>
                <span aria-hidden="true">{clock}</span>{warning && <small>{warning.text}</small>}</p>}
              <Button type="button" size="sm" className="exam-head__submit" disabled={locked} onClick={onSubmit}>Nộp bài</Button>
              <p className="sr-only" role="status">{warning?.text}</p>
              {!watch.fullscreen && <p className="exam-head__layout">
                <span>{watch.supported ? "Đang làm bài ngoài chế độ toàn màn hình." : "Trình duyệt này không có toàn màn hình. Em vẫn làm bài bình thường."}</span>
                {watch.supported && <button type="button" className="quiz-text-button" onClick={watch.retryFullscreen}>Mở toàn màn hình</button>}
              </p>}
            </header>
          )} />
      </div>
      {hidden && <Cover label="Em vừa rời màn hình bài thi">
          <p className="exam-cover__clock">{clock && <>Còn {clock}</>}</p>
          <h2>Em vừa rời màn hình bài thi</h2>
          <p>Bài làm đã được giữ nguyên và đồng hồ vẫn chạy. Lần rời này được ghi lại để giáo viên biết, không tự trừ điểm.</p>
          <Button type="button" size="lg" autoFocus onClick={watch.goBack}>Quay lại bài thi</Button>
      </Cover>}
      {over && <Cover label="Đã hết giờ"><h2>Đã hết giờ</h2><p role="status">Hệ thống đang nộp những câu đã lưu và chấm bài. Em chờ một chút nhé.</p></Cover>}
      {asking && !hidden && !over && <Dialog title="Thoát khỏi phòng thi?" onClose={() => setAsking(false)}>
        <p>Đồng hồ vẫn tiếp tục chạy. Em có thể vào lại và làm tiếp trước khi hết giờ. Khi hết giờ, bài sẽ tự nộp.</p>
        {snapshot.unsynced > 0 && <p role="alert" className="notice notice--error">Còn {snapshot.unsynced} câu chưa lưu lên máy chủ.</p>}
        <div className="dialog-buttons">
          <Button type="button" variant="secondary" onClick={exit}>Thoát, làm tiếp sau</Button>
          <Button type="button" autoFocus onClick={() => setAsking(false)}>Ở lại làm bài</Button>
        </div>
      </Dialog>}
    </main>
  );
}
