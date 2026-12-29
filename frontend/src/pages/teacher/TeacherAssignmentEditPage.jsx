import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import QuestionPreview from "../../components/teacher/QuestionPreview";
import { formFromRecord } from "../../components/teacher/questionFormModel";
import StatusBadge, { assignmentStatuses } from "../../components/teacher/StatusBadge";
import { actionClass, panelClass, QuestionField, TeacherHeading } from "../../components/teacher/teacherUi";
import Button from "../../components/ui/Button";
import Dialog from "../../components/ui/Dialog";
import StatePanel from "../../components/ui/StatePanel";
import useUnsavedWarning from "../../hooks/useUnsavedWarning";
import { getErrorMessage } from "../../services/api";
import { changeAssignment, createAssignment, fetchClassrooms, fetchTeacherAssignment, fieldErrors, updateAssignment } from "../../services/assignmentService";
import { getTeacherQuestion } from "../../services/teacherQuestionService";
import { Pager, QuestionFilters, questionMeta, useQuestionList } from "./TeacherQuestionListPage";

const EMPTY = { title: "", description: "", mode: "EXAM", durationMinutes: "15", classroomId: "", questions: [] };
const MAX_QUESTIONS = 50;
const toForm = (item) => ({ title: item.title, description: item.description, mode: item.mode, durationMinutes: item.durationMinutes ? String(item.durationMinutes) : "15", classroomId: item.classroom?.id ?? "", questions: item.questions });
const toInput = (form) => ({
  title: form.title.trim(), description: form.description.trim(), mode: form.mode, classroomId: form.classroomId || null,
  durationMinutes: form.mode === "EXAM" && form.durationMinutes !== "" ? Number(form.durationMinutes) : null, questionIds: form.questions.map((question) => question.id),
});

function PreviewDialog({ question, onClose }) {
  const [state, setState] = useState({});
  const load = useCallback(() => { setState({}); getTeacherQuestion(question.id).then((record) => setState({ record }), (error) => setState({ error })); }, [question.id]);
  useEffect(load, [load]);
  return <Dialog title="Xem trước câu hỏi" className="ui-dialog--wide" closeLabel="Đóng" onClose={onClose}>
    {state.record ? <QuestionPreview form={formFromRecord(state.record)} /> : state.error ? <StatePanel kind="error" title="Chưa mở được câu hỏi" onRetry={load}>{getErrorMessage(state.error)}</StatePanel> : <StatePanel kind="loading" />}
  </Dialog>;
}

function QuestionPicker({ chosen, onToggle, onPreview }) {
  const [filters, setFilters] = useState({ q: "", tenseId: "", levelId: "", topic: "", type: "" });
  const list = useQuestionList({ ...filters, status: "PUBLISHED" }, 20);
  const ids = new Set(chosen.map((question) => question.id));
  return <div className="space-y-3">
    <QuestionFilters hideStatus value={filters} onChange={(next) => { setFilters(next); list.reset(); }} />
    {list.error ? <StatePanel kind="error" title="Chưa tải được câu hỏi" onRetry={list.retry}>{list.error}</StatePanel>
      : list.loading && !list.items.length ? <StatePanel kind="loading" title="Đang tải câu hỏi…" />
        : !list.items.length ? <p className="text-sm text-muted">Không có câu đã xuất bản nào khớp. <Link className="quiz-text-button" to="/teacher/questions/new">Tạo câu hỏi</Link></p>
          : <ul className="pick-list" aria-busy={list.loading}>{list.items.map((question) => <li key={question.id}>
            <label><input type="checkbox" checked={ids.has(question.id)} disabled={!ids.has(question.id) && chosen.length >= MAX_QUESTIONS} onChange={() => onToggle(question)} />
              <span><strong>{question.prompt}</strong><small>{questionMeta(question)}</small></span></label>
            <button type="button" className="quiz-text-button" aria-label={`Xem trước: ${question.prompt}`} onClick={() => onPreview(question)}>Xem</button></li>)}</ul>}
    <Pager list={list} />
  </div>;
}

function Editor({ id }) {
  const navigate = useNavigate();
  const [record, setRecord] = useState(null);
  const [form, setForm] = useState(id ? null : EMPTY);
  const [saved, setSaved] = useState(() => JSON.stringify(toInput(EMPTY)));
  const [rooms, setRooms] = useState({ items: null, error: null });
  const [loadError, setLoadError] = useState(null);
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [preview, setPreview] = useState(null);
  const node = useRef(null);

  const loadRooms = useCallback(() => { setRooms({ items: null, error: null }); fetchClassrooms().then((result) => setRooms({ items: result.items, error: null }), (error) => setRooms({ items: null, error })); }, []);
  useEffect(loadRooms, [loadRooms]);
  const open = (item) => { const next = toForm(item); setRecord(item); setForm(next); setSaved(JSON.stringify(toInput(next))); setErrors({}); setFailure(""); };
  const load = useCallback(() => {
    if (!id) return undefined;
    let active = true;
    setLoadError(null);
    fetchTeacherAssignment(id).then((item) => { if (active) open(item); }, (cause) => { if (active) setLoadError(cause); });
    return () => { active = false; };
  }, [id]);
  useEffect(load, [load]);

  const editable = !id || record?.status === "DRAFT";
  const dirty = Boolean(editable && form) && JSON.stringify(toInput(form)) !== saved;
  useUnsavedWarning(dirty);

  if (loadError) return <StatePanel kind="error" title="Chưa mở được bài giao" onRetry={loadError.status === 404 ? undefined : load} action={<Link className={actionClass} to="/teacher/assignments">Về danh sách</Link>}>{getErrorMessage(loadError)}</StatePanel>;
  if (!form) return <StatePanel kind="loading" title="Đang tải bài giao…" />;

  const set = (change) => { setForm((current) => ({ ...current, ...change })); setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in change) && !(key === "questionIds" && change.questions)))); setMessage(""); };
  const toggle = (question) => set({ questions: form.questions.some((item) => item.id === question.id) ? form.questions.filter((item) => item.id !== question.id) : [...form.questions, question] });
  const move = (index, step) => { const next = [...form.questions]; [next[index], next[index + step]] = [next[index + step], next[index]]; set({ questions: next }); };
  const show = (found, text) => { setErrors(found); setFailure(text); requestAnimationFrame(() => node.current?.querySelector('[aria-invalid="true"], [data-field-error]')?.focus()); };
  const check = (publishing) => {
    const found = {};
    if (!form.title.trim()) found.title = "Hãy đặt tên bài.";
    const minutes = Number(form.durationMinutes);
    if (form.mode === "EXAM" && (form.durationMinutes !== "" || publishing) && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= 180)) found.durationMinutes = "Thời lượng phải là số phút nguyên từ 1 đến 180.";
    if (publishing && !form.classroomId) found.classroomId = "Hãy chọn lớp nhận bài.";
    if (publishing && !form.questions.length) found.questionIds = "Hãy chọn ít nhất một câu hỏi.";
    if (!Object.keys(found).length) return true;
    show(found, "Hãy bổ sung các mục được đánh dấu.");
    return false;
  };
  const run = async (action) => {
    if (busy) return;
    setBusy(true);
    setFailure("");
    setMessage("");
    try { await action(); } catch (cause) { show(fieldErrors(cause), `${getErrorMessage(cause)}${cause?.status === 409 ? " Nội dung bạn đang nhập vẫn còn trên màn hình." : ""}`); } finally { setBusy(false); setAsking(false); }
  };
  const store = async () => {
    const item = id ? await updateAssignment(id, record.version, toInput(form)) : await createAssignment(toInput(form));
    if (id) open(item); else setSaved(JSON.stringify(toInput(form)));
    return item;
  };
  const save = (event) => {
    event.preventDefault();
    if (!check(false)) return;
    void run(async () => { const item = await store(); if (id) setMessage("Đã lưu bản nháp. Học sinh chưa thấy bài này."); else navigate(`/teacher/assignments/${item.id}`, { replace: true }); });
  };
  const publish = () => run(async () => {
    const item = !id || dirty ? await store() : record;
    try { await changeAssignment(item.id, "publish", item.version); } catch (cause) {
      if (!id) navigate(`/teacher/assignments/${item.id}`, { replace: true });
      throw cause;
    }
    navigate("/teacher/assignments");
  });
  const room = rooms.items?.find((item) => item.id === form.classroomId) ?? record?.classroom;

  if (!editable) return <div className="space-y-4">
    <Link className={actionClass} to="/teacher/assignments">← Giao bài</Link>
    <TeacherHeading title={record.title}><StatusBadge status={record.status} labels={assignmentStatuses} /></TeacherHeading>
    <section className={`${panelClass} space-y-3`}>
      <p>{record.mode === "EXAM" ? `Bài thi · ${record.durationMinutes} phút` : "Luyện tập"} · {record.classroom?.name} · {record.questions.length} câu</p>
      {record.description && <p className="whitespace-pre-line text-muted">{record.description}</p>}
      <p className="text-sm text-muted">Đề đã được chốt lúc giao. Muốn đổi đề, tạo bản sao ở trang Giao bài.</p>
      <ol className="chosen-list">{record.questions.map((question) => <li key={question.id}><span><strong>{question.prompt}</strong><small>{questionMeta(question)}</small></span></li>)}</ol>
      <Link className={actionClass} to={`/teacher/assignments/${id}/results`}>Xem kết quả</Link>
    </section>
  </div>;

  return (
    <div className="space-y-4">
      <Link className={actionClass} to="/teacher/assignments" onClick={(event) => { if (dirty && !window.confirm("Nội dung chưa lưu sẽ mất. Rời trang?")) event.preventDefault(); }}>← Giao bài</Link>
      <TeacherHeading title={id ? "Sửa bài giao" : "Tạo bài giao"}><StatusBadge status="DRAFT" labels={assignmentStatuses} /></TeacherHeading>
      <form ref={node} className="space-y-4" onSubmit={save} noValidate>
        <section className={`${panelClass} editor-form`}>
          <QuestionField label="Tên bài" maxLength={120} placeholder="Ví dụ: Kiểm tra 15 phút, hiện tại đơn" value={form.title} error={errors.title} onChange={(event) => set({ title: event.target.value })} />
          <fieldset className="form-group"><legend>Cách làm bài</legend><div className="mode-cards">
            {[["EXAM", "Bài thi", "Có đồng hồ, sửa đến khi nộp, xem lời giải sau khi nộp. Mỗi học sinh thi một lần."], ["PRACTICE", "Luyện tập", "Không giới hạn giờ, chốt từng câu và xem lời giải ngay. Được làm lại."]].map(([value, label, text]) =>
              <label key={value} data-checked={form.mode === value}><input type="radio" name="mode" checked={form.mode === value} onChange={() => set({ mode: value })} /><span><strong>{label}</strong><small>{text}</small></span></label>)}</div></fieldset>
          <div className="form-pair">
            {form.mode === "EXAM" && <QuestionField label="Thời gian làm bài (phút)" type="number" inputMode="numeric" min={1} max={180} step={1} value={form.durationMinutes} error={errors.durationMinutes} onChange={(event) => set({ durationMinutes: event.target.value })} />}
            <QuestionField label="Lớp nhận bài" as="select" value={form.classroomId} disabled={!rooms.items} error={errors.classroomId} onChange={(event) => set({ classroomId: event.target.value })}>
              <option value="">{rooms.items ? "Chọn lớp" : rooms.error ? "Chưa tải được" : "Đang tải…"}</option>{rooms.items?.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.members.length} học sinh</option>)}</QuestionField>
          </div>
          {rooms.error && <p role="alert" className="text-sm text-error">Chưa tải được danh sách lớp. <button type="button" className="quiz-text-button" onClick={loadRooms}>Thử lại</button></p>}
          {rooms.items?.length === 0 && <p className="notice">Bạn chưa có lớp nào. <Link className="quiz-text-button" to="/teacher/classes">Tạo lớp</Link></p>}
          <QuestionField label="Lời dặn (không bắt buộc)" as="textarea" rows={2} maxLength={1000} value={form.description} error={errors.description} onChange={(event) => set({ description: event.target.value })} />
        </section>
        <section className={`${panelClass} space-y-3`} aria-labelledby="chosen-title">
          <h2 id="chosen-title" className="text-lg font-bold">Đề bài · {form.questions.length} câu</h2>
          {errors.questionIds && <p role="alert" tabIndex={-1} data-field-error className="text-sm text-error">{errors.questionIds}</p>}
          {form.questions.length ? <ol className="chosen-list">{form.questions.map((question, i) => <li key={question.id} data-stale={question.status !== "PUBLISHED"}>
            <span><strong>{question.prompt}</strong><small>{questionMeta(question)}{question.status !== "PUBLISHED" && " · đã ngừng dùng, hãy bỏ câu này"}</small></span>
            <span className="chosen-list__tools"><button type="button" aria-label={`Đưa câu ${i + 1} lên`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
              <button type="button" aria-label={`Đưa câu ${i + 1} xuống`} disabled={i === form.questions.length - 1} onClick={() => move(i, 1)}>↓</button>
              <button type="button" aria-label={`Bỏ câu ${i + 1}`} onClick={() => toggle(question)}>✕</button></span></li>)}</ol> : <p className="text-sm text-muted">Chọn câu từ ngân hàng bên dưới. Học sinh làm theo đúng thứ tự này.</p>}
        </section>
        <section className="space-y-3" aria-labelledby="bank-title"><h2 id="bank-title" className="text-lg font-bold">Chọn từ ngân hàng câu hỏi</h2><QuestionPicker chosen={form.questions} onToggle={toggle} onPreview={setPreview} /></section>
        <div className="editor-actions editor-actions--page">
          {failure && <p role="alert" className="notice notice--error">{failure}</p>}
          {message && <p role="status" className="notice notice--success">{message}</p>}
          <Button type="submit" variant="secondary" disabled={busy}>{busy ? "Đang lưu…" : "Lưu nháp"}</Button>
          <Button type="button" disabled={busy} onClick={() => { if (check(true)) { setFailure(""); setAsking(true); } }}>Giao bài</Button>
        </div>
      </form>
      {asking && <Dialog title="Giao bài này?" busy={busy} onClose={() => setAsking(false)}>
        <p><strong>{form.title.trim()}</strong></p>
        <p>{form.mode === "EXAM" ? `Bài thi ${form.durationMinutes} phút` : "Luyện tập"} · {form.questions.length} câu · {room?.name}{rooms.items && ` (${room?.members?.length ?? 0} học sinh)`}</p>
        <p className="text-sm text-muted">Học sinh trong lớp thấy bài ngay. Sau khi giao, đề và thời gian không đổi được.</p>
        <div className="dialog-buttons"><Button type="button" variant="secondary" disabled={busy} onClick={() => setAsking(false)}>Xem lại</Button><Button type="button" disabled={busy} onClick={publish}>{busy ? "Đang giao…" : "Giao bài"}</Button></div>
      </Dialog>}
      {preview && <PreviewDialog question={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}

export default function TeacherAssignmentEditPage() {
  const { id } = useParams();
  return <Editor key={id ?? "new"} id={id} />;
}
