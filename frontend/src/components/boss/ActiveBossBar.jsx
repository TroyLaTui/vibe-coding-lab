import { useEffect } from "react";
import { Link } from "react-router-dom";
import useCountdown from "../../reusable/useCountdown";
import { formatClock } from "../quiz/answerState";

/** Stays at the top of the journey while a Boss attempt is open and its clock is running. */
export default function ActiveBossBar({ boss, serverNow, onExpired }) {
  const left = useCountdown(boss.activeAttempt.deadlineAt, { serverNow });
  useEffect(() => { if (left === 0) onExpired(); }, [left === 0]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <aside className="boss-running" aria-label="Trận Boss đang làm dở">
      <p><strong>{boss.name}</strong><span>{left === null ? "Đang làm dở" : <>Đồng hồ đang chạy · còn <b>{formatClock(left)}</b></>}</span></p>
      <Link to={`/bosses/${boss.id}`} className="academy-button academy-button--primary font-bold px-5 py-3">Làm tiếp</Link>
    </aside>
  );
}
