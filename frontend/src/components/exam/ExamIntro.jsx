import { useEffect, useState } from "react";
import { enterFullscreen, leaveFullscreen } from "../../services/fullscreen";
import { getErrorMessage } from "../../services/api";
import { formatClock } from "../quiz/answerState";
import Button from "../ui/Button";

/** Everything a learner should know before the clock starts. The attempt is created by the button. */
export default function ExamIntro({ title, eyebrow, note, art, questionCount, durationMinutes, passText, activeAttempt, serverNow, start, onStarted, onLeave, leaveLabel = "Quay lại" }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [left, setLeft] = useState(null);
  const deadline = activeAttempt?.deadlineAt;
  // Attempts opened before timing existed keep their original terms.
  const untimed = activeAttempt ? !deadline : !durationMinutes;
  useEffect(() => {
    if (!deadline) return undefined;
    const base = Date.parse(deadline) - Date.parse(serverNow);
    const opened = performance.now();
    const tick = () => setLeft(Math.max(0, base - (performance.now() - opened)));
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [deadline, serverNow]);

  const begin = async () => {
    if (busy) return;
    // Fullscreen needs the click itself, so it is requested before anything is awaited.
    const fullscreen = enterFullscreen();
    setBusy(true);
    setError("");
    try {
      const attempt = await start();
      await fullscreen;
      if (attempt.status !== "ACTIVE") void leaveFullscreen();
      onStarted(attempt);
    } catch (cause) {
      setError(getErrorMessage(cause));
      setBusy(false);
      await fullscreen;
      void leaveFullscreen();
    }
  };

  return (
    <main className="exam-intro">
      <section className="exam-intro__card academy-card" aria-labelledby="exam-title">
        {art && <div className="exam-intro__art" aria-hidden="true">{art}</div>}
        <div className="exam-intro__copy">
          <p className="academy-eyebrow">{eyebrow}</p>
          <h1 id="exam-title">{title}</h1>
          {note && <p className="exam-intro__note">{note}</p>}
          <dl className="exam-intro__facts">
            <div><dt>Số câu</dt><dd>{questionCount}</dd></div>
            {deadline && left !== null ? <div data-running="true"><dt>Thời gian còn lại</dt><dd>{formatClock(left)}</dd></div>
              : untimed ? <div><dt>Thời gian</dt><dd>Không giới hạn</dd></div> : durationMinutes && <div><dt>Thời gian</dt><dd>{durationMinutes} phút</dd></div>}
            {passText && <div><dt>Để vượt qua</dt><dd>{passText}</dd></div>}
          </dl>
          <ul className="exam-intro__rules">
            <li>Đáp án tự lưu. Em được đổi, bỏ qua và đánh dấu câu cho đến khi nộp.</li>
            {!untimed && <li>Hết giờ, bài tự nộp với những câu đã lưu, kể cả khi em đã đóng trang.</li>}
            <li>Bài mở toàn màn hình. Nếu em rời màn hình, đồng hồ vẫn chạy và lần rời được ghi lại.</li>
            <li>Kết quả và lời giải hiện sau khi nộp.</li>
          </ul>
          {error && <p role="alert" className="notice notice--error">{error}</p>}
          <div className="exam-intro__actions">
            <Button type="button" size="lg" disabled={busy} onClick={begin}>{busy ? "Đang mở bài…" : activeAttempt ? "Tiếp tục làm bài" : "Bắt đầu"}</Button>
            <Button type="button" size="lg" variant="ghost" disabled={busy} onClick={onLeave}>{leaveLabel}</Button>
          </div>
        </div>
      </section>
    </main>
  );
}
