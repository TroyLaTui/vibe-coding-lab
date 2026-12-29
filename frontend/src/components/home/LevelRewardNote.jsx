import { useEffect, useState } from "react";
import { CURRENCY } from "../../config/currency";
import { fetchAttempt } from "../../services/attemptService";
import { coinReasonText } from "../../services/coinReason";

export default function LevelRewardNote({ attemptId }) {
  const [outcome, setOutcome] = useState(null);
  useEffect(() => {
    let active = true;
    setOutcome(null);
    if (attemptId) fetchAttempt("level", attemptId)
      .then((attempt) => { if (active && attempt.status === "COMPLETED") setOutcome({ id: attemptId, result: attempt.result }); })
      .catch(() => { /* Keep history usable; never invent a reward state. */ });
    return () => { active = false; };
  }, [attemptId]);
  if (!attemptId) return null;
  const result = outcome?.id === attemptId ? outcome.result : null;
  return <p className="level-reward-note">{result
    ? result.coinReason === "FIRST_PERFECT" && result.coinAwarded > 0
      ? `Đã nhận ${result.coinAwarded} ${CURRENCY} ở lượt 10/10.`
      : coinReasonText(result.coinReason, result.coinAwarded ?? 0)
    : `Đã đạt 10/10. Mở bài đã làm để xem ${CURRENCY} đã nhận.`}</p>;
}
