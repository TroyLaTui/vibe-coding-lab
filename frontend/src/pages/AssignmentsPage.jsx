import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AcademyIcon from "../components/ui/AcademyIcon";
import Button from "../components/ui/Button";
import Dialog from "../components/ui/Dialog";
import StatePanel from "../components/ui/StatePanel";
import { getErrorMessage } from "../services/api";
import { fetchAssignments, fetchMyClasses, fieldErrors, joinClass, leaveClass } from "../services/assignmentService";

function JoinClass({ onJoined }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!/^[a-z0-9]{6}$/i.test(code.trim())) { setError("Mã lớp gồm 6 chữ và số."); return; }
    setBusy(true);
    setError("");
    setDone("");
    try {
      const room = await joinClass(code.trim());
      setDone(`Em đã vào lớp ${room.name}.`);
      setCode("");
      onJoined();
    } catch (cause) {
      setError(fieldErrors(cause).code ?? (cause?.status === 429 ? "Em thử mã nhiều lần quá. Đợi vài phút rồi thử lại nhé." : getErrorMessage(cause)));
    } finally { setBusy(false); }
  };
  return (
    <form className="join-class" onSubmit={submit} noValidate>
      <label htmlFor="class-code">Mã lớp giáo viên đưa</label>
      <div>
        <input id="class-code" className="academy-input" value={code} maxLength={6} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="Ví dụ: K7M2QP"
          aria-invalid={Boolean(error)} aria-describedby={error ? "class-code-error" : undefined} onChange={(event) => { setCode(event.target.value); setError(""); }} />
        <Button type="submit" disabled={busy}>{busy ? "Đang vào…" : "Vào lớp"}</Button>
      </div>
      {error && <p id="class-code-error" role="alert" className="text-sm text-error">{error}</p>}
      {done && <p role="status" className="text-sm text-success">{done}</p>}
    </form>
  );
}

export function assignmentStatus(item) {
  if (item.activeAttempt) return { key: "active", label: `Đang làm · ${item.activeAttempt.done}/${item.activeAttempt.total}`, action: "Làm tiếp" };
  if (item.attempts.length) return { key: "done", label: `Đã nộp · ${item.attempts[0].score} điểm`, action: item.canStart ? "Xem hoặc luyện lại" : "Xem kết quả" };
  if (item.closed) return { key: "closed", label: "Đã đóng", action: "Xem" };
  return { key: "new", label: "Chưa làm", action: item.mode === "EXAM" ? "Vào thi" : "Bắt đầu" };
}

export default function AssignmentsPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [leaving, setLeaving] = useState(null);
  const [leaveError, setLeaveError] = useState("");
  const load = useCallback(async () => {
    setError(null);
    try {
      const [work, classes] = await Promise.all([fetchAssignments(), fetchMyClasses()]);
      setData({ items: work.items, classes: classes.items });
    } catch (cause) { setError(cause); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="assignments-page">
      <header className="page-head"><div><h1>Bài được giao</h1><p>Bài luyện tập và bài thi giáo viên giao cho lớp của em.</p></div></header>
      {error && <StatePanel kind="error" title="Chưa tải được bài được giao" onRetry={load}>{getErrorMessage(error)}</StatePanel>}
      {!data && !error && <StatePanel kind="loading" title="Đang tải bài được giao…" />}
      {data && <>
        {data.items.length > 0 ? <ul className="work-list">
          {data.items.map((item) => {
            const status = assignmentStatus(item);
            return <li key={item.id} className="academy-card work-card" data-status={status.key}>
              <div className="min-w-0">
                <p className="work-card__meta"><span className="tag" data-mode={item.mode}><AcademyIcon name={item.mode === "EXAM" ? "clock" : "book"} className="h-4 w-4" />{item.mode === "EXAM" ? `Bài thi · ${item.durationMinutes} phút` : "Luyện tập"}</span>{item.className && <span>{item.className}</span>}</p>
                <h2>{item.title}</h2>
                <p className="text-sm text-muted">{item.questionCount} câu · {status.label}</p>
              </div>
              <Link className={`academy-button ${status.key === "new" || status.key === "active" ? "academy-button--primary" : "academy-button--secondary"} link-button`} to={`/assignments/${item.id}`}>{status.action}</Link>
            </li>;
          })}
        </ul> : <StatePanel title={data.classes.length ? "Chưa có bài nào" : "Em chưa vào lớp nào"}>
          {data.classes.length ? "Khi giáo viên giao bài, bài sẽ hiện ở đây." : "Nhập mã lớp bên dưới để nhận bài từ giáo viên."}</StatePanel>}
        <section className="academy-card class-panel" aria-labelledby="my-classes">
          <h2 id="my-classes">Lớp của em</h2>
          {data.classes.length > 0 && <ul>{data.classes.map((room) => <li key={room.id}><strong>{room.name}</strong><button type="button" className="quiz-text-button" onClick={() => { setLeaveError(""); setLeaving(room); }}>Rời lớp</button></li>)}</ul>}
          <JoinClass onJoined={load} />
        </section>
      </>}
      {leaving && <Dialog title={`Rời lớp ${leaving.name}?`} onClose={() => setLeaving(null)}>
        <p>Em sẽ không thấy bài mới của lớp. Các bài đã làm vẫn còn. Muốn vào lại, em cần mã lớp.</p>
        {leaveError && <p role="alert" className="notice notice--error">{leaveError}</p>}
        <div className="dialog-buttons">
          <Button type="button" variant="secondary" onClick={async () => { try { await leaveClass(leaving.id); setLeaving(null); void load(); } catch (cause) { setLeaveError(getErrorMessage(cause)); } }}>Rời lớp</Button>
          <Button type="button" autoFocus onClick={() => setLeaving(null)}>Ở lại</Button>
        </div>
      </Dialog>}
    </div>
  );
}
