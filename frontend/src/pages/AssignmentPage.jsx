import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import ExamIntro from "../components/exam/ExamIntro";
import ExamRoom from "../components/exam/ExamRoom";
import PracticeRoom, { RestartDialog } from "../components/exam/PracticeRoom";
import BrandLogo from "../components/ui/BrandLogo";
import Button from "../components/ui/Button";
import StatePanel from "../components/ui/StatePanel";
import { useAuth } from "../hooks/useAuth";
import { getErrorMessage } from "../services/api";
import { fetchAssignment, startAssignment } from "../services/assignmentService";
import { enterFullscreen, leaveFullscreen } from "../services/fullscreen";

const dateTime = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });

/** One assignment: exams open the exam room, practice opens the practice screen, finished work opens the review. */
export default function AssignmentPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [info, setInfo] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [error, setError] = useState(null);
  const [startError, setStartError] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);

  const load = useCallback(() => {
    let mounted = true;
    setInfo(null);
    setAttempt(null);
    setError(null);
    fetchAssignment(id).then((result) => { if (mounted) setInfo(result); }, (cause) => { if (mounted) setError(cause); });
    return () => { mounted = false; };
  }, [id]);
  useEffect(load, [load]);

  const review = (finished) => navigate(`/assignments/${id}/review/${finished.id}`, { replace: true });
  const begin = async (restart) => {
    if (busy) return;
    void enterFullscreen();
    setBusy(true);
    setStartError("");
    try { setAttempt(await startAssignment(id, restart)); setAsking(false); } catch (cause) {
      void leaveFullscreen();
      if (restart) throw cause;
      setStartError(getErrorMessage(cause));
    } finally { setBusy(false); }
  };
  const list = <Link className="academy-button academy-button--ghost link-button" to="/assignments">Về bài được giao</Link>;

  let content;
  if (error) {
    const missing = error.status === 404;
    content = <StatePanel kind="error" title={missing ? "Không tìm thấy bài này" : "Chưa mở được bài"} onRetry={missing ? undefined : load} action={list}>
      {missing ? "Bài có thể đã bị gỡ hoặc em chưa ở trong lớp được giao." : getErrorMessage(error)}</StatePanel>;
  } else if (!info) content = <StatePanel kind="loading" title="Đang mở bài…" />;
  else if (attempt && info.mode === "EXAM") return <ExamRoom key={attempt.id} attempt={attempt} userId={user.id} onExit={load} onCompleted={review} />;
  else if (attempt) return <PracticeRoom key={attempt.id} attempt={attempt} userId={user.id} title={info.title} subtitle={info.className} leaveLabel="Bài được giao" onLeave={() => navigate("/assignments")}
    onRestart={async () => { void enterFullscreen(); setAttempt(await startAssignment(id, true)); }} onCompleted={(finished) => (finished.status === "COMPLETED" ? review(finished) : load())} />;
  else if (info.mode === "EXAM" && info.canStart) return <ExamIntro title={info.title} eyebrow={info.className ? `Bài thi · ${info.className}` : "Bài thi"} note={info.description} questionCount={info.questionCount}
    durationMinutes={info.durationMinutes} activeAttempt={info.activeAttempt} serverNow={info.serverNow} start={() => startAssignment(id)} onLeave={() => navigate("/assignments")} leaveLabel="Về bài được giao"
    onStarted={(started) => (started.status === "COMPLETED" ? review(started) : setAttempt(started))} />;
  else content = (
    <section className="academy-card work-detail" aria-labelledby="work-title">
      <p className="academy-eyebrow">{info.mode === "EXAM" ? "Bài thi" : "Luyện tập"}{info.className && ` · ${info.className}`}</p>
      <h1 id="work-title">{info.title}</h1>
      {info.description && <p className="whitespace-pre-line">{info.description}</p>}
      <p className="text-muted">{info.questionCount} câu{info.mode === "EXAM" ? ` · ${info.durationMinutes} phút · mỗi học sinh thi một lần` : " · không giới hạn thời gian · chốt từng câu để xem lời giải"}</p>
      {info.closed && !info.activeAttempt && <p className="notice">Giáo viên đã đóng bài này.{info.attempts.length > 0 && " Em vẫn xem lại được bài đã làm."}</p>}
      {startError && <p role="alert" className="notice notice--error">{startError}</p>}
      <div className="exam-intro__actions">
        {info.canStart && <Button type="button" size="lg" disabled={busy} onClick={() => begin(false)}>{busy ? "Đang mở bài…" : info.activeAttempt ? `Làm tiếp · ${info.activeAttempt.done}/${info.activeAttempt.total}` : info.attempts.length ? "Luyện lại" : "Bắt đầu"}</Button>}
        {info.activeAttempt && <Button type="button" size="lg" variant="ghost" onClick={() => setAsking(true)}>Làm lại từ đầu</Button>}
        {!info.canStart && list}
      </div>
      {info.attempts.length > 0 && <div className="work-history"><h2>Bài đã nộp</h2><ul>{info.attempts.map((item) => <li key={item.id}>
        <Link to={`/assignments/${id}/review/${item.id}`}><strong>{item.score} điểm</strong><span>{item.correctCount}/{info.questionCount} câu đúng · {dateTime.format(new Date(item.completedAt))}{item.endReason === "TIMEOUT" && " · tự nộp khi hết giờ"}</span><span className="text-accent">Xem lại →</span></Link></li>)}</ul></div>}
      {asking && <RestartDialog done={info.activeAttempt.done} total={info.activeAttempt.total} onClose={() => setAsking(false)} onConfirm={() => begin(true)} />}
    </section>
  );
  return (
    <div className="focus-page">
      <header className="focus-page__head"><Link to="/home" aria-label="Về trang chủ"><BrandLogo className="h-9 w-9" /></Link><Link to="/assignments">Bài được giao</Link></header>
      <main className="focus-page__body">{content}</main>
    </div>
  );
}
