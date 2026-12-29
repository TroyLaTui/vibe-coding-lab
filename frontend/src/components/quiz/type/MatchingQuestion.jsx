import { useState } from "react";
import { emptyIfBlank, place, reusesWords, slots } from "../answerState";

/* Sentences keep a slot of fixed height, so filling one never moves the others.
   Phones show one sentence with the words under it, then all pairs to check. */
export default function MatchingQuestion({ question, value, onChange, locked }) {
  const { left = [], right = [] } = question.payload ?? {};
  const picks = slots(question, value);
  const reusable = reusesWords(question);
  const [active, setActive] = useState(() => picks.indexOf(null));
  const current = locked ? -1 : active;
  const done = picks.filter((pick) => pick !== null).length;

  const choose = (word) => {
    if (current < 0) return;
    const next = place(picks, current, word, reusable);
    onChange(next);
    const after = next.findIndex((pick, i) => pick === null && i > current);
    setActive(after >= 0 ? after : next.indexOf(null));
  };
  const clear = (i) => { onChange(emptyIfBlank(place(picks, i, null, true))); setActive(i); };

  return (
    <div className="quiz-question quiz-pairs" data-focused={current >= 0}>
      <h2 className="quiz-prompt">{question.prompt}</h2>
      <p className="quiz-instructions" role="status">
        {current >= 0 ? "Chọn câu, rồi chọn từ phù hợp." : locked ? "" : "Đã ghép xong. Kiểm tra lại các cặp; chạm vào câu để đổi."}
        <span className="quiz-count">{done}/{left.length} cặp</span>
      </p>
      <div className="quiz-pairs__steps" role="group" aria-label="Chọn câu đang ghép">
        {left.map((_, i) => <button key={i} type="button" disabled={locked} aria-current={i === current ? "step" : undefined}
          data-done={picks[i] !== null} aria-label={`Câu ${i + 1}, ${picks[i] !== null ? "đã ghép" : "chưa ghép"}`} onClick={() => setActive(i)}>{i + 1}</button>)}
      </div>
      <div className="quiz-pairs__body">
        <ol className="quiz-pairs__left">
          {left.map((text, i) => {
            const [before, ...after] = text.split(/_{3,}/);
            const inline = after.length > 0;
            const word = picks[i] === null ? null : right[picks[i]];
            const slot = <span className="quiz-slot" data-filled={word !== null}>{word ?? "…"}</span>;
            return (
              <li key={i} data-active={i === current} data-filled={word !== null}>
                <button type="button" className="quiz-pair" disabled={locked} aria-pressed={i === current} data-matching-left={i}
                  aria-label={`Câu ${i + 1}: ${text.replace(/_{3,}/g, "chỗ trống")}. ${word !== null ? `Đã ghép với ${word}` : "Chưa ghép"}`} onClick={() => setActive(i)}>
                  <span className="quiz-pair__number" aria-hidden="true">{i + 1}</span>
                  <span className="quiz-pair__text">{inline ? <>{before}{slot}{after.join(" ")}</> : <>{text}<span aria-hidden="true"> → </span>{slot}</>}</span>
                </button>
                <button type="button" className="quiz-clear" disabled={locked || word === null} data-visible={word !== null && !locked}
                  aria-label={`Bỏ từ ở câu ${i + 1}`} onClick={() => clear(i)}>✕</button>
              </li>
            );
          })}
        </ol>
        <div className="quiz-pairs__right" role="group" aria-label={current >= 0 ? `Từ để ghép với câu ${current + 1}` : "Các từ để ghép"}>
          {right.map((word, i) => {
            const owner = picks.indexOf(i);
            const used = owner >= 0 && !reusable;
            return <button key={i} type="button" className="quiz-word" disabled={locked || current < 0} data-matching-right={i} data-used={used}
              aria-pressed={current >= 0 && picks[current] === i}
              aria-label={`${word}${used ? `, đang ở câu ${owner + 1}` : ""}`} onClick={() => choose(i)}>
              <span>{word}</span>{used && <small aria-hidden="true">câu {owner + 1}</small>}
            </button>;
          })}
        </div>
      </div>
    </div>
  );
}
