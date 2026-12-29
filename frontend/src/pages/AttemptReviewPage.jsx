import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AttemptReview from "../components/exam/AttemptReview";
import Button from "../components/ui/Button";
import StatePanel from "../components/ui/StatePanel";
import { getErrorMessage } from "../services/api";
import { fetchAttempt } from "../services/attemptService";

/* One review page. Each kind only says what it belongs to and where to go back to. */
const KINDS = {
  level: { owner: (a) => a.level.id, title: (a) => `Level ${a.level.order}${a.level.name ? `: ${a.level.name}` : ""}`,
    back: (a, id) => `/play/${id}?completed=${a.id}`, backLabel: "Kết quả", home: (a) => `/tenses/${a.level.tenseId}/levels`, homeLabel: "Danh sách bài" },
  boss: { owner: (a) => a.boss.id, title: (a) => `Boss ${a.boss.name}`,
    back: (a, id) => `/bosses/${id}?completed=${a.id}`, backLabel: "Kết quả", home: (a) => `/tenses/${a.boss.tenseId}/levels`, homeLabel: "Danh sách bài" },
  assignment: { owner: (a) => a.assignment.id, title: (a) => a.assignment.title,
    back: (_a, id) => `/assignments/${id}`, backLabel: "Thông tin bài", home: () => "/assignments", homeLabel: "Bài được giao" },
};

export default function AttemptReviewPage({ kind }) {
  const { ownerId = "", attemptId = "" } = useParams();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(null);
  const [error, setError] = useState(null);
  const [request, setRequest] = useState(0);
  const { owner, title, back, backLabel, home, homeLabel } = KINDS[kind];

  useEffect(() => {
    let mounted = true;
    setAttempt(null);
    setError(null);
    fetchAttempt(kind, attemptId).then((result) => {
      if (!mounted) return;
      if (owner(result) !== ownerId || result.status !== "COMPLETED") setError({ status: 404 });
      else setAttempt(result);
    }, (cause) => { if (mounted) setError(cause); });
    return () => { mounted = false; };
  }, [kind, ownerId, attemptId, request, owner]);

  if (error) {
    const missing = error.status === 404;
    return <StatePanel kind="error" title={missing ? "Chưa có bài làm để xem lại" : "Chưa tải được bài làm"} onRetry={missing ? undefined : () => setRequest((value) => value + 1)}
      action={<Button type="button" variant={missing ? "primary" : "ghost"} onClick={() => navigate(kind === "assignment" ? "/assignments" : "/tenses")}>Về trang học tập</Button>}>
      {missing ? "Bài này chưa nộp hoặc đường dẫn chưa đúng." : getErrorMessage(error)}</StatePanel>;
  }
  if (!attempt) return <StatePanel kind="loading" title="Đang tải bài làm…" />;
  return (
    <div className="review-page">
      <div className="review-links">
        <button type="button" className="quiz-text-button" onClick={() => navigate(back(attempt, ownerId))}>← {backLabel}</button>
        <button type="button" className="quiz-text-button" onClick={() => navigate(home(attempt))}>{homeLabel} →</button>
      </div>
      <AttemptReview attempt={attempt} title={title(attempt)} />
    </div>
  );
}
