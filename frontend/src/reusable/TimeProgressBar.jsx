import { formatClock } from "../components/quiz/answerState";
import { timeLevel } from "./countdown";

/** Time left as a share of the whole attempt. */
export default function TimeProgressBar({ left, total }) {
  if (left === null || !(total > 0)) return null;
  const percent = Math.min(100, (left / total) * 100);
  return (
    <div className="time-bar" data-level={timeLevel(left, total)}>
      <p><span>Thời gian còn lại</span><strong>{formatClock(left)}</strong></p>
      <div className="time-bar__track" role="progressbar" aria-label="Thời gian còn lại" aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={Math.round(percent)} aria-valuetext={`Còn ${formatClock(left)}`}><span style={{ width: `${percent}%` }} /></div>
    </div>
  );
}
