import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import StatusBadge, { questionStatuses } from "../../components/teacher/StatusBadge";
import { difficultyLabels, questionTypes } from "../../components/teacher/questionFormModel";
import { actionClass, panelClass, primaryClass, QuestionField, TeacherHeading } from "../../components/teacher/teacherUi";
import useAuthoringLevels from "../../components/teacher/useAuthoringLevels";
import StatePanel from "../../components/ui/StatePanel";
import { useAuth } from "../../hooks/useAuth";
import { listTeacherQuestions, listTopics, questionActionError } from "../../services/teacherQuestionService";

const NONE = { q: "", tenseId: "", levelId: "", topic: "", type: "", status: "" };

export function useQuestionList(filters, limit) {
  const [pages, setPages] = useState([]);
  const [state, setState] = useState({ items: [], next: null, loading: true, error: "" });
  const [request, setRequest] = useState(0);
  const key = JSON.stringify(filters);
  const before = pages.at(-1);
  useEffect(() => {
    let active = true;
    setState((current) => ({ ...current, loading: true, error: "" }));
    // Typing in the search box should not send one request per letter.
    const timer = setTimeout(() => {
      listTeacherQuestions({ ...JSON.parse(key), before, limit }).then(
        (result) => { if (active) setState({ ...result, loading: false, error: "" }); },
        (failure) => { if (active) setState({ items: [], next: null, loading: false, error: questionActionError(failure).message }); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [key, before, limit, request]);
  return { ...state, page: pages.length + 1, reset: () => setPages([]), retry: () => setRequest((value) => value + 1),
    previous: () => setPages((current) => current.slice(0, -1)), following: () => setPages((current) => [...current, state.next]) };
}

export function QuestionFilters({ value, onChange, hideStatus }) {
  const { levels, error, refresh } = useAuthoringLevels();
  const [topics, setTopics] = useState([]);
  useEffect(() => { listTopics().then((result) => setTopics(result.items), () => { /* The other filters still work. */ }); }, []);
  const tenses = [...new Map(levels.map((level) => [level.tense.id, level.tense])).values()];
  const field = (name) => ({ value: value[name], onChange: (event) => onChange({ ...value, [name]: event.target.value }) });
  return <div className={`${panelClass} filter-grid`}>
    <QuestionField label="Tìm trong câu hỏi" type="search" maxLength={100} {...field("q")} />
    <QuestionField label="Thì" as="select" {...field("tenseId")} onChange={(event) => onChange({ ...value, tenseId: event.target.value, levelId: "" })}>
      <option value="">Tất cả</option>{tenses.map((tense) => <option key={tense.id} value={tense.id}>{tense.name}</option>)}</QuestionField>
    <QuestionField label="Level" as="select" {...field("levelId")}><option value="">Tất cả</option>
      {levels.filter((level) => !value.tenseId || level.tense.id === value.tenseId).map((level) => <option key={level.id} value={level.id}>Level {level.order}{tenses.length > 1 && !value.tenseId ? ` · ${level.tense.name}` : ""}</option>)}</QuestionField>
    <QuestionField label="Dạng" as="select" {...field("type")}><option value="">Tất cả</option>{Object.entries(questionTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</QuestionField>
    <QuestionField label="Chủ đề" as="select" {...field("topic")}><option value="">Tất cả</option>{topics.map((topic) => <option key={topic} value={topic}>{topic}</option>)}</QuestionField>
    {!hideStatus && <QuestionField label="Trạng thái" as="select" {...field("status")}><option value="">Tất cả</option>{Object.entries(questionStatuses).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}</QuestionField>}
    {error && <p role="alert" className="text-sm text-error">Chưa tải được danh sách Level. <button type="button" className="quiz-text-button" onClick={refresh}>Thử lại</button></p>}
  </div>;
}

export const questionMeta = (question) => [question.level && `Level ${question.level.order}`, questionTypes[question.type], question.difficulty && difficultyLabels[question.difficulty], question.topic].filter(Boolean).join(" · ");

export function Pager({ list }) {
  if (list.page === 1 && !list.next) return null;
  return <nav aria-label="Phân trang câu hỏi" className="mt-4 flex flex-wrap items-center gap-2">
    <button type="button" className={actionClass} disabled={list.loading || list.page === 1} onClick={list.previous}>Trang trước</button>
    <span className="px-1 text-sm text-muted">Trang {list.page}</span>
    <button type="button" className={actionClass} disabled={list.loading || !list.next} onClick={list.following}>Trang sau</button>
  </nav>;
}

export default function TeacherQuestionListPage({ reviewQueue = false }) {
  const { user } = useAuth();
  const teacher = user.role === "TEACHER";
  const [filters, setFilters] = useState(NONE);
  const list = useQuestionList(reviewQueue ? { ...filters, status: "IN_REVIEW" } : filters, 25);
  const filtered = Object.values(filters).some(Boolean);
  return (
    <div className="space-y-4">
      <TeacherHeading title={reviewQueue ? "Câu hỏi chờ duyệt" : "Ngân hàng câu hỏi"}>
        {teacher ? <Link className={primaryClass} to="/teacher/questions/new">Tạo câu hỏi</Link>
          : <Link className={actionClass} to={reviewQueue ? "/teacher/questions" : "/teacher/questions/review"}>{reviewQueue ? "Tất cả câu hỏi" : "Câu hỏi chờ duyệt"}</Link>}
      </TeacherHeading>
      <QuestionFilters value={filters} hideStatus={reviewQueue} onChange={(next) => { setFilters(next); list.reset(); }} />
      {list.error ? <StatePanel kind="error" title="Chưa tải được câu hỏi" onRetry={list.retry}>{list.error}</StatePanel>
        : list.loading && !list.items.length ? <StatePanel kind="loading" title="Đang tải câu hỏi…" />
          : !list.items.length ? <StatePanel title={filtered ? "Không có câu nào khớp" : reviewQueue ? "Không có câu nào chờ duyệt" : "Ngân hàng còn trống"} onRetry={filtered ? () => { setFilters(NONE); list.reset(); } : undefined} retryLabel="Bỏ bộ lọc">
            {filtered ? "Thử bỏ bớt điều kiện lọc." : teacher ? "Tạo câu hỏi đầu tiên, xuất bản, rồi chọn vào bài giao." : "Khi giáo viên gửi câu hỏi, câu sẽ hiện ở đây."}</StatePanel>
            : <section aria-label="Danh sách câu hỏi" aria-busy={list.loading} className={panelClass}>
              <ul className="divide-y divide-line">{list.items.map((question) => <li key={question.id}>
                <Link to={`/teacher/questions/${question.id}`} className="question-row">
                  <span className="min-w-0"><strong>{question.prompt || "Chưa có nội dung"}</strong><small>{questionMeta(question)}{question.published && " · đang dùng trong bài học chung"}</small></span>
                  <StatusBadge status={question.status} />
                </Link></li>)}</ul>
              <Pager list={list} />
            </section>}
    </div>
  );
}
