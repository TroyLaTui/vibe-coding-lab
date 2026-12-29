/* Only the action bar confirms. Enter is a shortcut for that visible action, except while a
   Vietnamese input method is still composing a word. */
export default function FillBlankQuestion({ question, value, onChange, locked, onEnter }) {
  const text = typeof value === "string" ? value : "";
  const sentence = question.payload?.sentence ?? "";
  // The prompt often repeats the sentence; showing it twice only adds reading.
  const repeated = sentence && question.prompt.includes(sentence);
  const parts = sentence.split(/_{3,}/);
  return (
    <div className="quiz-question">
      <h2 className="quiz-prompt">{repeated ? question.prompt.replace(sentence, "").replace(/[\s:]+$/, "") || "Điền vào chỗ trống" : question.prompt}</h2>
      {sentence && <p className="quiz-sentence">
        {parts.map((part, i) => <span key={i}>{part}{i < parts.length - 1 && <span className="quiz-gap" data-filled={Boolean(text.trim())}>{text.trim() || "…"}</span>}</span>)}
      </p>}
      <label className="quiz-fill-label" htmlFor={`fill-${question.id}`}>Câu trả lời của em</label>
      <input id={`fill-${question.id}`} type="text" value={text} disabled={locked} maxLength={200}
        onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing || event.keyCode === 229) return;
          event.preventDefault();
          if (!event.repeat) onEnter?.();
        }}
        placeholder="Gõ từ hoặc cụm từ" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done" className="quiz-fill" />
    </div>
  );
}
