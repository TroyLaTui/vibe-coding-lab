import { useState } from "react";
import useCountdown from "../../reusable/useCountdown";
import { enterFullscreen, fullscreenSupported, leaveFullscreen } from "../../services/fullscreen";
import { getErrorMessage } from "../../services/api";
import { formatClock } from "../quiz/answerState";
import Button from "../ui/Button";

/** Everything a learner should know before the clock starts. The attempt is created by the button. */
export default function ExamIntro({ title, eyebrow, note, art, questionCount, durationMinutes, passText, activeAttempt, serverNow, start, onStarted, onLeave, leaveLabel = "Quay lại", strict = false, violationLimit, practice = false }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const deadline = activeAttempt?.deadlineAt;
  const left = useCountdown(deadline, { serverNow });
  // Attempts opened before timing existed keep their original terms.
  const untimed = activeAttempt ? !deadline : !durationMinutes;
  // Once the clock runs there is no way out, unless this device could never enter the exam.
  const leavable = !(strict && activeAttempt && fullscreenSupported());

  const begin = async () => {
    if (busy) return;
    // Fullscreen needs the click itself, so it is requested before anything is awaited.
    const fullscreen = enterFullscreen();
    setBusy(true);
    setError("");
    try {
      // A Level or Boss does not start, and its clock does not run, without fullscreen.
      if (strict && !await fullscreen) {
        setError("Em cần mở toàn màn hình mới làm được bài này. Trình duyệt trên máy này không cho phép, hãy thử trên máy tính hoặc trình duyệt khác.");
        setBusy(false);
        return;
      }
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
            <li>{practice ? "Đáp án tự lưu. Chốt từng câu để xem lời giải; câu chưa chốt vẫn đổi được cho đến khi nộp." : "Đáp án tự lưu. Em được đổi, bỏ qua và đánh dấu câu cho đến khi nộp."}</li>
            {!untimed && <li>Hết giờ, bài tự nộp với những câu đã lưu, kể cả khi em đã đóng trang.</li>}
            {strict
              ? <li>Bài chỉ làm được ở chế độ toàn màn hình và không quay lại được cho đến khi nộp. Mỗi lần thoát toàn màn hình, chuyển sang cửa sổ khác hoặc tải lại trang đều được ghi lại, đồng hồ vẫn chạy; đủ {violationLimit} lần, bài tự nộp.</li>
              : <li>Bài mở toàn màn hình. Nếu em rời màn hình, đồng hồ vẫn chạy và lần rời được ghi lại.</li>}
            {!practice && <li>Kết quả và lời giải hiện sau khi nộp.</li>}
          </ul>
          {error && <p role="alert" className="notice notice--error">{error}</p>}
          <div className="exam-intro__actions">
            <Button type="button" size="lg" disabled={busy} onClick={begin}>{busy ? "Đang mở bài…" : activeAttempt ? "Tiếp tục làm bài" : "Bắt đầu"}</Button>
            {leavable && <Button type="button" size="lg" variant="ghost" disabled={busy} onClick={onLeave}>{leaveLabel}</Button>}
          </div>
        </div>
      </section>
    </main>
  );
}
