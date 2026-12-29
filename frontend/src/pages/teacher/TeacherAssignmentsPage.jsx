import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import StatusBadge, { assignmentStatuses } from "../../components/teacher/StatusBadge";
import { panelClass, primaryClass, TeacherHeading } from "../../components/teacher/teacherUi";
import Button from "../../components/ui/Button";
import Dialog from "../../components/ui/Dialog";
import StatePanel from "../../components/ui/StatePanel";
import { getErrorMessage } from "../../services/api";
import { changeAssignment, deleteAssignment, duplicateAssignment, fetchTeacherAssignments } from "../../services/assignmentService";

const prompts = {
  close: { title: "Đóng bài?", text: "Học sinh chưa làm sẽ không bắt đầu được nữa. Em nào đang làm vẫn được làm đến hết giờ của mình.", label: "Đóng bài" },
  delete: { title: "Xóa bản nháp?", text: "Bản nháp sẽ bị xóa và không khôi phục được. Các câu hỏi vẫn còn trong ngân hàng.", label: "Xóa bản nháp" },
};

export default function TeacherAssignmentsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState("");
  const [asking, setAsking] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setError(null);
    try { setItems((await fetchTeacherAssignments()).items); } catch (cause) { setError(cause); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const run = async (action) => {
    if (busy) return;
    setBusy(true);
    setActionError("");
    try { await action(); await load(); } catch (cause) { setActionError(getErrorMessage(cause)); if (cause?.status === 409) void load(); } finally { setBusy(false); setAsking(null); }
  };
  const copy = async (item) => { const created = await duplicateAssignment(item.id); navigate(`/teacher/assignments/${created.id}`); };
  return (
    <div className="space-y-4">
      <TeacherHeading title="Giao bài"><Link className={primaryClass} to="/teacher/assignments/new">Tạo bài giao</Link></TeacherHeading>
      {actionError && <p role="alert" className="notice notice--error">{actionError}</p>}
      {error ? <StatePanel kind="error" title="Chưa tải được bài giao" onRetry={load}>{getErrorMessage(error)}</StatePanel>
        : !items ? <StatePanel kind="loading" title="Đang tải bài giao…" />
          : !items.length ? <StatePanel title="Chưa giao bài nào">Chọn các câu đã xuất bản, chọn lớp, rồi giao dưới dạng luyện tập hoặc bài thi.</StatePanel>
            : <ul className="work-list">{items.map((item) => <li key={item.id} className={`${panelClass} work-card work-card--teacher`}>
              <div className="min-w-0"><p className="work-card__meta"><StatusBadge status={item.status} labels={assignmentStatuses} /><span>{item.mode === "EXAM" ? `Bài thi · ${item.durationMinutes ? `${item.durationMinutes} phút` : "chưa đặt giờ"}` : "Luyện tập"}</span></p>
                <h2>{item.title}</h2><p className="text-sm text-muted">{item.classroom?.name ?? "Chưa chọn lớp"} · {item.questionCount} câu{item.status !== "DRAFT" && ` · ${item.submittedCount} học sinh đã nộp`}</p></div>
              <div className="work-card__actions">
                <Link className="academy-button academy-button--secondary link-button" to={item.status === "DRAFT" ? `/teacher/assignments/${item.id}` : `/teacher/assignments/${item.id}/results`}>{item.status === "DRAFT" ? "Sửa bản nháp" : "Xem kết quả"}</Link>
                {item.status !== "DRAFT" && <Link className="quiz-text-button" to={`/teacher/assignments/${item.id}`}>Xem đề</Link>}
                {item.status === "PUBLISHED" && <button type="button" className="quiz-text-button" disabled={busy} onClick={() => setAsking({ kind: "close", item })}>Đóng bài</button>}
                {item.status === "CLOSED" && <button type="button" className="quiz-text-button" disabled={busy} onClick={() => run(() => changeAssignment(item.id, "reopen", item.version))}>Mở lại</button>}
                <button type="button" className="quiz-text-button" disabled={busy} onClick={() => run(() => copy(item))}>Tạo bản sao</button>
                {item.status === "DRAFT" && <button type="button" className="quiz-text-button" disabled={busy} onClick={() => setAsking({ kind: "delete", item })}>Xóa</button>}
              </div>
            </li>)}</ul>}
      {asking && <Dialog title={prompts[asking.kind].title} busy={busy} onClose={() => setAsking(null)}>
        <p><strong>{asking.item.title}</strong></p><p>{prompts[asking.kind].text}</p>
        <div className="dialog-buttons"><Button type="button" variant="secondary" disabled={busy} onClick={() => setAsking(null)}>Hủy</Button>
          <Button type="button" disabled={busy} onClick={() => run(() => (asking.kind === "delete" ? deleteAssignment(asking.item.id) : changeAssignment(asking.item.id, "close", asking.item.version)))}>{prompts[asking.kind].label}</Button></div>
      </Dialog>}
    </div>
  );
}
