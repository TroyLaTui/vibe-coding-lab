import { useCallback, useEffect, useState } from "react";
import Button from "../../components/ui/Button";
import Dialog from "../../components/ui/Dialog";
import StatePanel from "../../components/ui/StatePanel";
import { panelClass, QuestionField, TeacherHeading } from "../../components/teacher/teacherUi";
import { getErrorMessage } from "../../services/api";
import { createClassroom, fetchClassrooms, fieldErrors, removeMember, updateClassroom } from "../../services/assignmentService";

function Classroom({ room, onChanged }) {
  const [renaming, setRenaming] = useState(null);
  const [asking, setAsking] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const run = async (action) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try { await action(); setRenaming(null); setAsking(null); await onChanged(); } catch (cause) { setError(fieldErrors(cause).name ?? getErrorMessage(cause)); } finally { setBusy(false); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(room.joinCode); setCopied(true); } catch { setCopied(false); } };
  return (
    <section className={`${panelClass} class-card`} aria-label={`Lớp ${room.name}`}>
      <div className="class-card__head">
        {renaming === null ? <><h2>{room.name}</h2><button type="button" className="quiz-text-button" onClick={() => setRenaming(room.name)}>Đổi tên</button></>
          : <form onSubmit={(event) => { event.preventDefault(); void run(() => updateClassroom(room.id, { name: renaming.trim() })); }}>
            <QuestionField label="Tên lớp" value={renaming} maxLength={80} autoFocus onChange={(event) => setRenaming(event.target.value)} />
            <Button type="submit" size="sm" disabled={busy || !renaming.trim()}>Lưu</Button><Button type="button" size="sm" variant="ghost" onClick={() => setRenaming(null)}>Hủy</Button>
          </form>}
      </div>
      <div className="class-code"><p>Mã vào lớp</p><strong>{room.joinCode}</strong>
        <button type="button" className="quiz-text-button" onClick={copy}>{copied ? "Đã chép" : "Chép mã"}</button>
        <button type="button" className="quiz-text-button" onClick={() => setAsking({ code: true })}>Đổi mã</button></div>
      <p className="text-sm text-muted">Học sinh mở “Bài được giao” rồi nhập mã này.</p>
      {error && !asking && <p role="alert" className="notice notice--error">{error}</p>}
      <details className="class-members"><summary>{room.members.length} học sinh</summary>
        {room.members.length ? <ul>{room.members.map((member) => <li key={member.id}><span>{member.name}</span><button type="button" className="quiz-text-button" onClick={() => setAsking({ member })}>Đưa ra khỏi lớp</button></li>)}</ul> : <p className="text-sm text-muted">Chưa có học sinh nào vào lớp.</p>}
      </details>
      {asking && <Dialog title={asking.code ? "Đổi mã vào lớp?" : `Đưa ${asking.member.name} ra khỏi lớp?`} busy={busy} onClose={() => { setAsking(null); setError(""); }}>
        <p>{asking.code ? "Mã cũ sẽ hết tác dụng. Học sinh đã ở trong lớp không bị ảnh hưởng." : "Học sinh sẽ không thấy bài của lớp. Kết quả cũ vẫn được giữ."}</p>
        {error && <p role="alert" className="notice notice--error">{error}</p>}
        <div className="dialog-buttons"><Button type="button" variant="secondary" disabled={busy} onClick={() => setAsking(null)}>Hủy</Button>
          <Button type="button" disabled={busy} onClick={() => run(() => (asking.code ? updateClassroom(room.id, { newCode: true }) : removeMember(room.id, asking.member.id)))}>{asking.code ? "Đổi mã" : "Đưa ra khỏi lớp"}</Button></div>
      </Dialog>}
    </section>
  );
}

export default function TeacherClassesPage() {
  const [rooms, setRooms] = useState(null);
  const [error, setError] = useState(null);
  const [name, setName] = useState("");
  const [createError, setCreateError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setError(null);
    try { setRooms((await fetchClassrooms()).items); } catch (cause) { setError(cause); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const create = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!name.trim()) { setCreateError("Hãy đặt tên lớp."); return; }
    setBusy(true);
    setCreateError("");
    try { await createClassroom(name.trim()); setName(""); await load(); } catch (cause) { setCreateError(fieldErrors(cause).name ?? getErrorMessage(cause)); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-4">
      <TeacherHeading title="Lớp học" />
      <form className={`${panelClass} inline-form`} onSubmit={create} noValidate>
        <QuestionField label="Tạo lớp mới" placeholder="Ví dụ: Lớp 6A" maxLength={80} value={name} error={createError} onChange={(event) => { setName(event.target.value); setCreateError(""); }} />
        <Button type="submit" disabled={busy}>{busy ? "Đang tạo…" : "Tạo lớp"}</Button>
      </form>
      {error ? <StatePanel kind="error" title="Chưa tải được danh sách lớp" onRetry={load}>{getErrorMessage(error)}</StatePanel>
        : !rooms ? <StatePanel kind="loading" title="Đang tải lớp học…" />
          : rooms.length ? <div className="class-grid">{rooms.map((room) => <Classroom key={room.id} room={room} onChanged={load} />)}</div>
            : <StatePanel title="Chưa có lớp nào">Tạo lớp, đưa mã cho học sinh, rồi giao bài cho lớp.</StatePanel>}
    </div>
  );
}
