import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import AnswerReviewQuestion from "../quiz/AnswerReviewQuestion";
import { countReviewedCorrect } from "../quiz/answerReview";
import Button from "../ui/Button";

const dateTime = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });

/** Read-only answers and explanations of a finished attempt of any kind. */
export default function AttemptReview({ attempt, title }) {
  const [params, setParams] = useSearchParams();
  const node = useRef(null);
  const moved = useRef(false);
  const { questions, result } = attempt;
  const requested = Number(params.get("q") ?? 1);
  const index = Number.isInteger(requested) && requested >= 1 && requested <= questions.length ? requested - 1 : 0;
  const question = questions[index];
  const go = (position) => {
    moved.current = true;
    setParams((current) => { const next = new URLSearchParams(current); next.set("q", String(position)); return next; }, { replace: true });
  };
  useEffect(() => { if (moved.current) node.current?.focus(); }, [index]);

  return <>
    <header className="review-head academy-card">
      <div className="min-w-0">
        <p className="academy-eyebrow">Xem lại bài làm</p>
        <h1>{title}</h1>
        <p className="text-sm text-muted">{attempt.endReason === "TIMEOUT" ? "Tự nộp khi hết giờ" : "Đã nộp"} lúc {dateTime.format(new Date(attempt.completedAt))}</p>
      </div>
      <p className="review-head__score"><strong>{result?.score ?? 0}</strong> điểm<span>{result?.correctCount ?? countReviewedCorrect(questions)}/{questions.length} câu đúng</span></p>
    </header>
    {!question ? <p role="alert" className="notice notice--error">Bài làm chưa có câu hỏi để xem lại.</p> : <>
      <nav aria-label="Chọn câu hỏi để xem lại" className="review-nav">
        {questions.map((item, i) => (
          <button key={item.id} type="button" className="palette__item" data-verdict={item.review?.isCorrect ? "right" : "wrong"} data-flagged={item.flagged}
            aria-label={`Câu ${i + 1}: ${item.answer === null ? "bỏ trống" : item.review?.isCorrect ? "đúng" : "chưa đúng"}`} aria-current={i === index ? "step" : undefined} onClick={() => go(i + 1)}>
            {i + 1}<span className="palette__mark" aria-hidden="true">{item.review?.isCorrect ? "✓" : "✕"}</span>
          </button>
        ))}
      </nav>
      <section ref={node} tabIndex={-1} className="academy-card review-question" aria-label={`Câu ${index + 1} trên ${questions.length}`}><AnswerReviewQuestion question={question} /></section>
      <div className="review-buttons">
        <Button variant="secondary" onClick={() => go(index)} disabled={index === 0}>← Câu trước</Button>
        <span aria-live="polite">Câu {index + 1}/{questions.length}</span>
        <Button onClick={() => go(index + 2)} disabled={index === questions.length - 1}>Câu sau →</Button>
      </div>
    </>}
  </>;
}
