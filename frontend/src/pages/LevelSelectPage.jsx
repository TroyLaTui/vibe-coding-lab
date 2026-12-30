import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import PageShell from "../components/layout/PageShell";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import Reveal from "../components/ui/Reveal";
import { useAuth } from "../hooks/useAuth";
import { getErrorMessage } from "../services/api";
import { fetchJourney } from "../services/bossService";
import { fetchCompletedLevelAttempts, startLevelAttempt } from "../services/levelService";
import BossJourneyNode from "../components/boss/BossJourneyNode";
import AcademyIcon from "../components/ui/AcademyIcon";
import LessonIllustration from "../components/home/LessonIllustration";
import LevelRewardNote from "../components/home/LevelRewardNote";
import { RestartDialog } from "../components/exam/PracticeRoom";
import AttemptHistoryDialog from "../reusable/AttemptHistoryDialog";
import ActiveBossBar from "../components/boss/ActiveBossBar";
import StatePanel from "../components/ui/StatePanel";
import { CURRENCY } from "../config/currency";
import { lessonLabels, nextJourneyNode } from "../components/home/journeyPresentation";

/* The server orders LEVEL and BOSS nodes and supplies every unlock state. */


function MiniStar({ filled }) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill={filled ? "var(--color-gold)" : "none"}
      stroke={filled ? "var(--color-gold-deep)" : "var(--color-muted)"}
      strokeWidth="1.6"
      strokeLinejoin="round"
    >
      <path d="M12 2l2.9 6.26L21.5 9.3l-4.75 4.4 1.15 6.8L12 17.3l-5.9 3.2 1.15-6.8L2.5 9.3l6.6-1.04L12 2z" />
    </svg>
  );
}

export default function LevelSelectPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { tenseId = "" } = useParams();
  const [journey, setJourney] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retryKey, setRetryKey] = useState(0);
  const [history, setHistory] = useState({ items: [], status: "loading" });
  const [restarting, setRestarting] = useState(null);
  const [historyOf, setHistoryOf] = useState(null);
  const completedAttempts = history.items;

  useEffect(() => {
    if (!tenseId) return undefined;
    let mounted = true;
    setLoading(true);
    setError("");
    setJourney(null);
    setHistory({ items: [], status: "loading" });
    fetchJourney(tenseId)
      .then((res) => mounted && setJourney(res))
      .catch((err) => mounted && setError(err?.status === 404 ? "missing" : getErrorMessage(err)))
      .finally(() => mounted && setLoading(false));
    fetchCompletedLevelAttempts(tenseId)
      .then((res) => mounted && setHistory({ items: Array.isArray(res) ? res : [], status: "ready" }))
      .catch(() => mounted && setHistory({ items: [], status: "error" }));
    return () => {
      mounted = false;
    };
  }, [tenseId, retryKey]);

  if (!user) return null;

  const nodes = journey?.nodes ?? [];
  const levels = nodes.filter((node) => node.type === "LEVEL");
  const totalStars = levels.reduce((sum, l) => sum + l.starsEarned, 0);
  const totalPossible = levels.length * 3;
  const tenseName = journey?.tense?.name ?? "";
  const nextNode = nextJourneyNode(nodes);
  const passedCount = levels.filter((level) => level.passed).length;
  const bosses = nodes.filter((node) => node.type === "BOSS");
  const runningBoss = bosses.find((boss) => boss.activeAttempt);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <PageShell user={user} onLogout={handleLogout} active="levels">
      <div className="journey-page">
        <nav className="journey-crumbs" aria-label="Đường dẫn">
          <Link to="/tenses">Các thì</Link><span aria-hidden="true">›</span><span aria-current="page">{tenseName || "Lộ trình"}</span>
        </nav>
        {runningBoss && <ActiveBossBar boss={runningBoss} serverNow={journey.serverNow} onExpired={() => setRetryKey((key) => key + 1)} />}
        <section className="journey-header" aria-labelledby="journey-title">
          <div className="min-w-0">
            <p className="academy-eyebrow"><AcademyIcon name="flag" /> Lộ trình học tập</p>
            <h1 id="journey-title">{tenseName || "Chọn Level"}</h1>
            {!loading && !error && levels.length > 0 && <>
              <p className="journey-progress-label">{passedCount}/{levels.length} Level đã vượt <span>· {totalStars}/{totalPossible} sao</span></p>
              <div className="journey-progress" role="img" aria-label={passedCount + " trên " + levels.length + " Level đã vượt"}><span style={{ width: (passedCount / levels.length) * 100 + "%" }} /></div>
              {/* A Boss that comes next is already announced by its banner just below. */}
              {nextNode?.type !== "BOSS" && <p className="journey-next-copy">{nextNode ? <><strong>Bài tiếp theo:</strong> Level {nextNode.order} · {nextNode.name}</> : "Em có thể luyện lại các bài đã mở để củng cố kiến thức."}</p>}
            </>}
          </div>
          <img className="journey-coach" src="/images/academy-captain-coach.png" width="1024" height="1536" alt="" aria-hidden="true" />
        </section>

        {error && <div className="mt-6">{error === "missing"
          ? <StatePanel kind="error" title="Không tìm thấy bài học này" action={<Button type="button" onClick={() => navigate("/tenses")}>Về danh sách thì</Button>}>Đường dẫn có thể chưa đúng hoặc bài đã được đổi.</StatePanel>
          : <StatePanel kind="error" title="Chưa tải được lộ trình" onRetry={() => setRetryKey((key) => key + 1)}>{error}</StatePanel>}</div>}
        {loading && <p className="journey-message" role="status">Đang tải các bài học…</p>}
        {!loading && !error && nodes.length === 0 && <Card className="p-8 text-center"><p className="text-muted">Thì này chưa có bài học nào.</p><Button variant="secondary" className="mt-5" onClick={() => navigate("/tenses")}>← Chọn thì khác</Button></Card>}

        {!loading && !error && nodes.length > 0 && <>
          {/* A running Boss is already the bar at the top. */}
          {bosses.some((boss) => boss !== runningBoss) && <div className="journey-bosses">{bosses.filter((boss) => boss !== runningBoss).map((boss) => <BossJourneyNode key={boss.id} boss={boss} isNext={nextNode?.id === boss.id} />)}</div>}
          <div className="journey-section-heading"><h2>Các bài luyện tập</h2><span>Vượt hết các Level để mở Boss</span></div>
          <div className="journey-grid">
            {nodes.map((level, i) => {
              if (level.type === "BOSS") return null;
              const state = !level.unlocked ? "locked" : level.passed ? "completed" : nextNode?.id === level.id ? "next" : "available";
              const perfectAttempt = completedAttempts.find((attempt) => attempt.levelId === level.id && attempt.score === 100);
              const done = completedAttempts.filter((attempt) => attempt.levelId === level.id);
              const active = level.unlocked ? level.activeAttempt : null;
              const previous = nodes[i - 1];
              const lockedMessage = previous?.type === "BOSS" ? "Vượt Boss " + previous.name + " để mở khóa" : level.order > 1 ? "Vượt Level " + (level.order - 1) + " để mở khóa" : "Bài học chưa mở khóa";
              return (
                <Reveal key={level.id} delay={Math.min(i * 90, 450)}>
                  <Card className={"journey-level journey-level--" + state} data-level-state={state}>
                    <div className="journey-level__top">
                      <span className="journey-level__number">Level <strong>{level.order}</strong></span>
                      <span className={"journey-state journey-state--" + state}><AcademyIcon name={state === "completed" ? "check" : state === "locked" ? "lock" : "flag"} />{active ? `Đang làm · ${active.done}/${active.total}` : state === "completed" ? "Đã hoàn thành" : state === "next" ? "Bài tiếp theo" : state === "locked" ? "Chưa mở" : "Đã mở"}</span>
                    </div>
                    <div className="journey-level__lesson">
                      <LessonIllustration order={level.order} />
                      {lessonLabels[level.order] && <p className="journey-level__type">{lessonLabels[level.order]}</p>}
                    </div>
                    <h3>{level.name}</h3>
                    <div className="journey-level__note"><LevelRewardNote attemptId={perfectAttempt?.id} /></div>
                    <div className="journey-level__stars" aria-label={level.starsEarned + "/3 sao"}>
                      <span className="flex gap-1">{[0, 1, 2].map((s) => <MiniStar key={s} filled={s < level.starsEarned} />)}</span>
                      <span>{level.starsEarned}/3 sao</span>
                    </div>
                    <div className="journey-level__links">
                      {level.unlocked && history.status === "ready" && <button type="button" className="quiz-text-button" aria-haspopup="dialog" onClick={() => setHistoryOf(level)}>Bài đã làm ({done.length})</button>}
                      {level.unlocked && history.status === "error" && <span>Chưa tải được lịch sử làm bài.</span>}
                      {active && <button type="button" className="quiz-text-button" onClick={() => setRestarting(level)}>Làm lại từ đầu</button>}
                    </div>
                    <div className="journey-level__action">
                      {level.unlocked ? <Button variant={state === "next" || active ? "primary" : "secondary"} className="w-full" onClick={() => navigate(`/play/${level.id}`, { state: { tenseId } })}>{active ? "Làm tiếp" : level.passed ? "Luyện lại" : "Bắt đầu"}<AcademyIcon name="arrow" /></Button>
                        : <p className="journey-level__locked"><AcademyIcon name="lock" />{lockedMessage}</p>}
                    </div>
                  </Card>
                </Reveal>
              );
            })}
          </div>
          <p className="journey-reward-rule"><AcademyIcon name="coin" /><span><strong>{CURRENCY}</strong> dành cho lần đầu đạt điểm tuyệt đối. Luyện lại không cộng thêm.</span></p>
        </>}
      </div>
      {historyOf && <AttemptHistoryDialog title={`Bài đã làm · Level ${historyOf.order}`} attempts={completedAttempts.filter((attempt) => attempt.levelId === historyOf.id)}
        onClose={() => setHistoryOf(null)} onOpen={(attempt) => navigate(`/play/${historyOf.id}/review/${attempt.id}`, { state: { tenseId } })} />}
      {restarting && <RestartDialog done={restarting.activeAttempt.done} total={restarting.activeAttempt.total} onClose={() => setRestarting(null)}
        onConfirm={async () => { await startLevelAttempt(restarting.id, true); navigate(`/play/${restarting.id}`, { state: { tenseId } }); }} />}
    </PageShell>
  );
}
