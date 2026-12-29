import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import useUnsavedWarning from "../../hooks/useUnsavedWarning";
import QuestionForm from "../../components/teacher/QuestionForm";
import QuestionPreview from "../../components/teacher/QuestionPreview";
import QuestionReviewActions from "../../components/teacher/QuestionReviewActions";
import StatusBadge from "../../components/teacher/StatusBadge";
import { emptyForm, formField, formFromRecord, levelQuestionTypes, publishErrors, questionFromForm, questionTypes, runQuestionAction } from "../../components/teacher/questionFormModel";
import { actionClass, panelClass, QuestionField, TeacherHeading } from "../../components/teacher/teacherUi";
import useAuthoringLevels from "../../components/teacher/useAuthoringLevels";
import Button from "../../components/ui/Button";
import StatePanel from "../../components/ui/StatePanel";
import {
  archiveTeacherQuestion, createTeacherQuestion, editTeacherQuestion, getTeacherQuestion, listTopics, publishOwnQuestion,
  publishTeacherQuestion, questionActionError, rejectTeacherQuestion, retireOwnQuestion, submitTeacherQuestion,
} from "../../services/teacherQuestionService";
import { questionMeta } from "./TeacherQuestionListPage";

const methods = { publishOwn: publishOwnQuestion, submit: submitTeacherQuestion, retire: retireOwnQuestion, publish: publishTeacherQuestion, reject: rejectTeacherQuestion, archive: archiveTeacherQuestion };
const messages = {
  publishOwn: "Đã xuất bản. Bạn có thể chọn câu này khi giao bài.", submit: "Đã gửi câu hỏi để quản trị viên duyệt.", retire: "Câu hỏi đã ngừng dùng.",
  publish: "Đã duyệt vào bài học chung.", reject: "Đã trả câu hỏi về bản nháp.", archive: "Câu hỏi đã ngừng dùng.",
};

function QuestionEditor({ id }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { levels, loading: loadingLevels, error: levelsError, refresh: refreshLevels } = useAuthoringLevels(!id);
  const [record, setRecord] = useState(null);
  const [form, setForm] = useState(() => (id ? null : emptyForm("MULTIPLE_CHOICE")));
  const [saved, setSaved] = useState(() => JSON.stringify(emptyForm("MULTIPLE_CHOICE")));
  const [tenseId, setTenseId] = useState("");
  const [request, setRequest] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(location.state?.message ?? "");
  const [failure, setFailure] = useState("");
  const [conflict, setConflict] = useState(null);
  const [topics, setTopics] = useState([]);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const formNode = useRef(null);

  const open = (result) => {
    const next = formFromRecord(result);
    setRecord(result);
    setForm(next);
    setSaved(JSON.stringify(next));
    setErrors({});
    setFailure("");
  };
  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    setLoadError("");
    getTeacherQuestion(id).then((result) => { if (active) open(result); }, (error) => { if (active) setLoadError(questionActionError(error).message); });
    return () => { active = false; };
  }, [id, request]);
  useEffect(() => { listTopics().then((result) => setTopics(result.items), () => { /* Suggestions only. */ }); }, []);

  const tenses = useMemo(() => [...new Map(levels.map((level) => [level.tense.id, level.tense])).values()], [levels]);
  useEffect(() => { if (tenses.length) setTenseId((current) => current || tenses[0].id); }, [tenses]);
  const level = record?.level ?? levels.find((item) => item.tense.id === tenseId && levelQuestionTypes[item.order] === form?.type);
  const editable = user.role === "TEACHER" && (!id || record?.status === "DRAFT");
  const dirty = Boolean(editable && form) && JSON.stringify(form) !== saved;
  const blocked = busy || Boolean(conflict);
  useUnsavedWarning(dirty);

  const change = (next) => { setForm(next); setErrors({}); setMessage(""); setFailure(""); };
  const showErrors = (found, text) => {
    setErrors(found);
    setFailure(text);
    requestAnimationFrame(() => (formNode.current?.querySelector('[aria-invalid="true"]') ?? formNode.current?.querySelector('[role="alert"]'))?.focus?.());
  };

  function perform(action) {
    return runQuestionAction(running, async () => {
      setBusy(true);
      setMessage("");
      setFailure("");
      try { await action(); return true; } catch (error) {
        const display = questionActionError(error);
        const found = {};
        for (const issue of display.issues) found[formField(issue.path, form)] ??= issue.message;
        showErrors(found, display.message);
        if (display.refresh && id) {
          try { setConflict({ latest: await getTeacherQuestion(id) }); } catch { setConflict({}); }
        }
        return false;
      } finally { setBusy(false); }
    });
  }

  const store = async () => {
    const question = questionFromForm(form);
    return id ? editTeacherQuestion(id, record.version, question) : createTeacherQuestion(level.id, question);
  };
  const save = (event) => {
    event.preventDefault();
    if (blocked || !level) return;
    void perform(async () => {
      const result = await store();
      setSaved(JSON.stringify(form));
      if (id) { open({ ...record, ...result }); setMessage("Đã lưu bản nháp."); }
      else navigate(`/teacher/questions/${result.id}`, { replace: true, state: { message: "Đã lưu bản nháp." } });
    });
  };
  /** Publishing always works on what is on screen, so an unsaved change is never left behind. */
  const checkBefore = (action) => {
    if (!["publishOwn", "submit"].includes(action)) return true;
    const found = publishErrors(form);
    if (!Object.keys(found).length) return true;
    showErrors(found, "Câu hỏi chưa hoàn chỉnh. Hãy bổ sung các mục được đánh dấu, hoặc lưu bản nháp để làm tiếp sau.");
    return false;
  };
  const act = (action, reason) => perform(async () => {
    let current = record;
    if (dirty) { current = { ...record, ...await store() }; open(current); }
    open({ ...current, ...await methods[action](id, current.version, reason) });
    setMessage(messages[action]);
  });
  const publishNew = () => {
    if (!checkBefore("publishOwn")) return;
    void perform(async () => {
      const created = await store();
      setSaved(JSON.stringify(form));
      try { await publishOwnQuestion(created.id, created.version); } catch (error) {
        navigate(`/teacher/questions/${created.id}`, { replace: true, state: { message: `Đã lưu bản nháp, chưa xuất bản được. ${questionActionError(error).message}` } });
        return;
      }
      navigate(`/teacher/questions/${created.id}`, { replace: true, state: { message: messages.publishOwn } });
    });
  };
  const revise = () => perform(async () => {
    const result = await createTeacherQuestion(record.levelId, questionFromForm(form), record.id);
    navigate(`/teacher/questions/${result.id}`, { state: { message: "Đây là bản sửa. Câu cũ vẫn dùng cho đến khi bạn xuất bản bản này." } });
  });

  return (
    <div className="space-y-4">
      <Link to="/teacher/questions" className={actionClass} onClick={(event) => { if (dirty && !window.confirm("Nội dung chưa lưu sẽ mất. Rời trang?")) event.preventDefault(); }}>← Ngân hàng câu hỏi</Link>
      <TeacherHeading title={!id ? "Tạo câu hỏi" : editable ? "Sửa câu hỏi" : "Chi tiết câu hỏi"}>{record && <StatusBadge status={record.status} />}</TeacherHeading>
      {loadError && <StatePanel kind="error" title="Chưa mở được câu hỏi" onRetry={() => setRequest((value) => value + 1)}>{loadError}</StatePanel>}
      {id && !record && !loadError && <StatePanel kind="loading" title="Đang tải câu hỏi…" />}
      {levelsError && <StatePanel kind="error" title="Chưa tải được danh sách Level" onRetry={refreshLevels}>{levelsError}</StatePanel>}
      {record?.reviewNote && <section className={`${panelClass} border-error`}><h2 className="font-bold">Lý do trả về</h2><p className="mt-1 whitespace-pre-wrap">{record.reviewNote}</p></section>}
      {message && <p role="status" className="notice notice--success">{message}</p>}
      {conflict && <div role="alert" className={`${panelClass} space-y-3`}>
        <p>Câu hỏi đã được thay đổi ở nơi khác. Nội dung bạn đang nhập vẫn còn trên màn hình, hãy sao chép phần cần giữ trước khi mở bản mới.</p>
        <button type="button" className={actionClass} onClick={() => { if (conflict.latest) { open(conflict.latest); } else setRequest((value) => value + 1); setConflict(null); }}>Mở bản mới nhất</button>
      </div>}
      {record && <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-muted">{questionMeta(record)}</p>
        {!editable && <div className="flex flex-wrap gap-2">
          {user.role === "TEACHER" && record.status === "PUBLISHED" && <Button type="button" size="sm" disabled={blocked} onClick={revise}>Tạo bản sửa</Button>}
          <QuestionReviewActions role={user.role} record={record} busy={blocked} onAction={act} />
        </div>}
      </div>}
      {!editable && failure && <p role="alert" className="notice notice--error">{failure}</p>}

      {form && (editable ? <div className="editor-grid">
        <form ref={formNode} className={`${panelClass} editor-form`} onSubmit={save} noValidate>
          {!id && <div className="form-pair">
            <QuestionField label="Dạng câu hỏi" as="select" value={form.type} onChange={(event) => change({ ...emptyForm(event.target.value), ...Object.fromEntries(["prompt", "difficulty", "topic", "explanation", "studentHint"].map((key) => [key, form[key]])) })}>
              {Object.entries(questionTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</QuestionField>
            <QuestionField label="Thì" as="select" value={tenseId} disabled={loadingLevels} error={!loadingLevels && !levelsError && !level ? "Thì này chưa có Level cho dạng câu hỏi đã chọn." : undefined} onChange={(event) => setTenseId(event.target.value)}>
              {tenses.map((tense) => <option key={tense.id} value={tense.id}>{tense.name}</option>)}</QuestionField>
            {level && <p className="text-sm text-muted">Thuộc Level {level.order}{level.name && `: ${level.name}`}.</p>}
          </div>}
          <QuestionForm form={form} errors={errors} topics={topics} onChange={change} />
          <div className="editor-actions">
            {failure && <p role="alert" tabIndex={-1} className="notice notice--error">{failure}</p>}
            <Button type="submit" size="sm" variant="secondary" disabled={blocked || !level}>{busy ? "Đang lưu…" : "Lưu nháp"}</Button>
            {id ? <QuestionReviewActions role={user.role} record={record} busy={blocked} onAction={act} onBefore={checkBefore} />
              : <Button type="button" size="sm" disabled={blocked || !level} onClick={publishNew}>Xuất bản</Button>}
            <span className="text-sm text-muted">{dirty ? "Có thay đổi chưa lưu" : id ? "Đã lưu" : ""}</span>
          </div>
        </form>
        <QuestionPreview form={form} />
      </div> : <QuestionPreview form={form} />)}
    </div>
  );
}

export default function TeacherQuestionEditPage() {
  const { id } = useParams();
  return <QuestionEditor key={id ?? "new"} id={id} />;
}
