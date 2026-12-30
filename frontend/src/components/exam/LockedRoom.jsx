import { useEffect } from "react";
import useAttemptSession from "../../hooks/useAttemptSession";
import useExamLock from "../../hooks/useExamLock";
import { timeAnnouncement, timeLevel } from "../../reusable/countdown";
import TimeProgressBar from "../../reusable/TimeProgressBar";
import useCountdown from "../../reusable/useCountdown";
import { formatClock } from "../quiz/answerState";
import Button from "../ui/Button";
import AttemptRunner from "./AttemptRunner";
import Cover from "./Cover";

/** The working screen of a Level or Boss: the only ways out are handing in and running out of time. */
export default function LockedRoom({ attempt: initial, userId, legacyDraft, onCompleted }) {
  const live = useAttemptSession(initial, userId, legacyDraft);
  const session = live?.session ?? null;
  const phase = live?.snapshot.phase;
  const lock = useExamLock(session, Boolean(phase) && phase !== "ended");
  const deadline = live?.snapshot.attempt.deadlineAt;
  const left = useCountdown(deadline, { now: session ? () => session.serverTime() : undefined });
  useEffect(() => { if (left === 0 && session) void session.expire(); }, [left, session]);
  if (!live) return <main className="exam-room exam-room--loading"><p role="status">Đang vào bài…</p></main>;

  const { snapshot } = live;
  const { attempt, questions } = snapshot;
  const practice = attempt.mode === "PRACTICE";
  const total = deadline ? Date.parse(deadline) - Date.parse(attempt.startedAt) : 0;
  const clock = left === null ? "" : formatClock(left);
  const over = phase === "expired";
  const hidden = phase === "active" && (lock.covered || !lock.fullscreen);
  const done = questions.filter((question) => question.confirmed).length;
  const { violations = 0, violationLimit } = attempt;
  const title = lock.fullscreen ? "Em vừa rời màn hình bài thi" : "Bạn đã thoát toàn màn hình";

  return (
    <main className={`exam-room ${practice ? "practice-room" : ""}`}>
      <div data-covered={hidden || over}>
        <AttemptRunner paused={hidden || over} canHandIn session={session} snapshot={snapshot} clockText={clock} onCompleted={onCompleted}
          aside={<TimeProgressBar left={left} total={total} />}
          renderHeader={({ index, total: count, onSubmit, locked }) => (
            <header className="exam-head exam-head--locked">
              <div className="exam-head__title"><h1>{attempt.title}</h1><p>Câu {index + 1}/{count}{practice && ` · ${done} câu đã chốt`}</p></div>
              {left !== null && <p className="exam-clock" data-level={timeLevel(left, total)} data-blink={left > 0 && left <= 60_000} role="timer" aria-label={`Thời gian còn lại ${clock}`}>
                <span aria-hidden="true">{clock}</span></p>}
              <Button type="button" size="sm" className="exam-head__submit" disabled={locked} onClick={onSubmit}>Nộp bài</Button>
              <p className="sr-only" aria-live="polite">{timeAnnouncement(left, total)}</p>
              {lock.backBlocked && <p role="alert" className="exam-head__layout">
                <span>Em đang làm bài nên không quay lại được. Làm xong hãy bấm Nộp bài.</span>
                <button type="button" className="quiz-text-button" onClick={lock.dismissBack}>Đã hiểu</button>
              </p>}
            </header>
          )} />
      </div>
      {hidden && !over && <Cover label={title}>
        {clock && <p className="exam-cover__clock">Còn {clock}</p>}
        <h2>{title}</h2>
        <p>Bài làm đã được giữ nguyên và đồng hồ vẫn chạy.</p>
        {violationLimit && <p><strong>Số lần rời màn hình: {violations}/{violationLimit}.</strong> Đủ {violationLimit} lần, bài tự nộp.</p>}
        <Button type="button" size="lg" autoFocus onClick={lock.goBack}>Quay lại làm bài</Button>
      </Cover>}
      {over && <Cover label="Đã hết giờ"><h2>Đã hết giờ</h2><p role="status">Hệ thống đang nộp những câu đã lưu và chấm bài. Em chờ một chút nhé.</p></Cover>}
    </main>
  );
}
