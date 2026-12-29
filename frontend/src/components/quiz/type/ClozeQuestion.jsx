import { useState } from "react";
import { emptyIfBlank, place, slots, stableOrder } from "../answerState";

export default function ClozeQuestion({ question, value, onChange, locked }) {
  const { segments = [], bank = [] } = question.payload ?? {};
  const picks = slots(question, value);
  const [active, setActive] = useState(() => picks.indexOf(null));
  const [order] = useState(() => stableOrder(question.id, bank.length));
  const current = locked ? -1 : active;

  const choose = (word) => {
    if (current < 0) return;
    const next = place(picks, current, word);
    onChange(next);
    const after = next.findIndex((pick, i) => pick === null && i > current);
    setActive(after >= 0 ? after : next.indexOf(null));
  };
  const clear = () => { onChange(emptyIfBlank(place(picks, current, null))); };

  return (
    <div className="quiz-question">
      <h2 className="quiz-prompt">{question.prompt}</h2>
      <p className="quiz-instructions" role="status">
        {current >= 0 ? `Đang điền ô ${current + 1}. Chọn một từ bên dưới.` : locked ? "" : "Đã điền xong. Chạm vào ô để đổi từ."}
        <span className="quiz-count">{picks.filter((pick) => pick !== null).length}/{picks.length} ô</span>
      </p>
      <p className="quiz-cloze-passage">
        {segments.map((segment, i) => <span key={i}>{segment}{i < picks.length && <button type="button" data-cloze-blank={i} disabled={locked}
          className="quiz-slot quiz-slot--button" data-filled={picks[i] !== null} aria-pressed={i === current} onClick={() => setActive(i)}
          aria-label={`Ô trống ${i + 1}: ${picks[i] === null ? "chưa điền" : bank[picks[i]]}`}>
          {picks[i] === null ? i + 1 : bank[picks[i]]}
        </button>}</span>)}
      </p>
      <div className="quiz-bank" role="group" aria-label="Các từ để điền, mỗi từ dùng một lần">
        {order.map((i) => {
          const owner = picks.indexOf(i);
          return <button key={i} type="button" className="quiz-word" data-cloze-token={i} data-used={owner >= 0} disabled={locked || current < 0}
            aria-pressed={current >= 0 && owner === current} aria-label={`${bank[i]}${owner >= 0 ? `, đang ở ô ${owner + 1}` : ""}`} onClick={() => choose(i)}>
            <span>{bank[i]}</span>{owner >= 0 && <small aria-hidden="true">ô {owner + 1}</small>}
          </button>;
        })}
        <button type="button" className="quiz-text-button" disabled={current < 0 || picks[current] === null} onClick={clear}>Bỏ từ ở ô này</button>
      </div>
    </div>
  );
}
