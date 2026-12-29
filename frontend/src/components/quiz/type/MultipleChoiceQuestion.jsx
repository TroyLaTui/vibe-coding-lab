const LETTERS = "ABCDEFGHIJ";

export default function MultipleChoiceQuestion({ question, value, onChange, locked }) {
  return (
    <div className="quiz-question">
      <h2 className="quiz-prompt" id={`prompt-${question.id}`}>{question.prompt}</h2>
      <div className="quiz-options" role="group" aria-labelledby={`prompt-${question.id}`}>
        {(question.payload?.options ?? []).map((option, i) => (
          <button key={i} type="button" disabled={locked} aria-pressed={i === value} onClick={() => onChange(i)}
            className={`quiz-option quiz-choice ${i === value ? "quiz-option--selected" : ""}`}>
            <span className="quiz-letter" aria-hidden="true">{LETTERS[i]}</span>
            <span className="min-w-0 flex-1 break-words">{option}</span>
            <span className="quiz-tick" aria-hidden="true">{i === value ? "✓" : ""}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
