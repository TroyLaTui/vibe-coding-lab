import BossCharacter from "./BossCharacter";
import { attemptStatus } from "../../reusable/attemptStatus";
import { CURRENCY } from "../../config/currency";
import { coinReasonText } from "../../services/coinReason";
import Button from "../ui/Button";
import AcademyIcon from "../ui/AcademyIcon";

export default function BossResult({ boss, attempt, onJourney, onReplay, onReview }) {
  const { result, endReason } = attempt;
  const { passed, correctCount, total, stars, coinAwarded = 0, coinReason } = result;
  return (
    <main className="exam-intro">
      <section className="exam-intro__card academy-card" aria-labelledby="boss-result-title">
        <div className="exam-intro__art" aria-hidden="true"><BossCharacter pose={passed ? "defeated" : "low_hp"} /></div>
        <div className="exam-intro__copy">
          <p className="academy-eyebrow">{endReason === "TIMEOUT" ? "Hết giờ, bài đã tự nộp" : endReason === "VIOLATION" ? attemptStatus(endReason) : "Đã nộp bài"}</p>
          <h1 id="boss-result-title">{passed ? "Chiến thắng!" : "Chưa vượt Boss"}</h1>
          <p className="exam-intro__note" role="status">{passed ? `${boss.name} đã nhường đường cho em.` : `Cần ${boss.passThreshold}/${total} câu đúng. Xem lại lời giải rồi thử lại nhé.`}</p>
          <dl className="exam-intro__facts">
            <div><dt>Câu đúng</dt><dd>{correctCount}/{total}</dd></div>
            <div><dt>Sao</dt><dd className="result-stars" role="img" aria-label={`${stars} trên 3 sao`}>{[0, 1, 2].map((i) => <span key={i} data-on={i < stars}><AcademyIcon name="star" /></span>)}</dd></div>
            <div><dt>{CURRENCY}</dt><dd>+{coinAwarded}</dd></div>
          </dl>
          <p className="text-sm text-muted">{coinReasonText(coinReason, coinAwarded)}</p>
          <div className="exam-intro__actions">
            <Button type="button" size="lg" onClick={onReview}>Xem lại bài làm</Button>
            <Button type="button" size="lg" variant="secondary" onClick={onJourney}>Tiếp tục hành trình</Button>
            <Button type="button" size="lg" variant="ghost" onClick={onReplay}>Thi lại</Button>
          </div>
        </div>
      </section>
    </main>
  );
}
