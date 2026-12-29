import { isAnswered } from "../../services/attemptSession";

const label = (question, index, current) => [
  `Câu ${index + 1}`, question.confirmed ? "đã chốt" : isAnswered(question) ? "đã trả lời" : "chưa trả lời",
  question.flagged && "đã đánh dấu xem lại", question.unsynced && "chưa đồng bộ", current && "đang mở",
].filter(Boolean).join(", ");

/** Answered and flagged are separate marks: a corner flag never hides the answer state. */
export default function QuestionPalette({ questions, index, onGo, practice }) {
  const answered = questions.filter(isAnswered).length;
  return (
    <nav className="palette" aria-label="Danh sách câu">
      <p className="palette__count"><strong>{answered}/{questions.length}</strong> câu {practice ? "đã trả lời" : "đã có đáp án"}</p>
      <ol className="palette__grid">
        {questions.map((question, i) => (
          <li key={question.id}>
            <button type="button" className="palette__item" data-answered={isAnswered(question)} data-flagged={question.flagged} data-unsynced={question.unsynced && question.state === "error"}
              data-verdict={question.review ? (question.review.isCorrect ? "right" : "wrong") : undefined}
              aria-current={i === index ? "step" : undefined} aria-label={label(question, i, i === index)} onClick={() => onGo(i)}>
              {i + 1}
              {question.review ? <span className="palette__mark" aria-hidden="true">{question.review.isCorrect ? "✓" : "✕"}</span>
                : isAnswered(question) && <span className="palette__mark" aria-hidden="true">✓</span>}
              {question.flagged && <span className="palette__flag" aria-hidden="true">⚑</span>}
            </button>
          </li>
        ))}
      </ol>
      <ul className="palette__legend" aria-hidden="true">
        <li><i data-kind="current">1</i> Đang mở</li>
        <li><i>2</i> Chưa trả lời</li>
        <li><i data-kind="answered">3<b>✓</b></i> Đã trả lời</li>
        <li><i data-kind="flagged">4<b>⚑</b></i> Xem lại sau</li>
      </ul>
    </nav>
  );
}
