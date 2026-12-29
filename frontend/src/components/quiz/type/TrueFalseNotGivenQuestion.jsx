const OPTIONS = [
  { value: "TRUE", label: "TRUE", sub: "Đúng với bài" },
  { value: "FALSE", label: "FALSE", sub: "Trái với bài" },
  { value: "NOT_GIVEN", label: "NOT GIVEN", sub: "Bài không nói" },
];

export default function TrueFalseNotGivenQuestion({ question, value, onChange, locked }) {
  const { passage = "", statement = "" } = question.payload ?? {};
  return (
    <div className="quiz-question">
      <h2 className="quiz-prompt">{question.prompt}</h2>
      <blockquote className="quiz-passage">{passage}</blockquote>
      <p className="quiz-statement" id={`statement-${question.id}`}><span>Nhận định</span> {statement}</p>
      <div className="quiz-tf-options" role="group" aria-labelledby={`statement-${question.id}`}>
        {OPTIONS.map((option) => (
          <button key={option.value} type="button" disabled={locked} aria-pressed={value === option.value} data-true-false-option={option.value}
            onClick={() => onChange(option.value)} className={`quiz-option ${value === option.value ? "quiz-option--selected" : ""}`}>
            <strong>{option.label}</strong><small>{option.sub}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
