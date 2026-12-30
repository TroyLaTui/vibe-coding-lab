import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

import BossCharacter from "../components/boss/BossCharacter";
import BossResult from "../components/boss/BossResult";
import ExamIntro from "../components/exam/ExamIntro";
import LockedRoom from "../components/exam/LockedRoom";
import Button from "../components/ui/Button";
import StatePanel from "../components/ui/StatePanel";
import { useAuth } from "../hooks/useAuth";
import { useWallet } from "../hooks/useWallet";
import { getErrorMessage } from "../services/api";
import { fetchAttempt } from "../services/attemptService";
import { fetchBoss, startBossAttempt } from "../services/bossService";
import "../components/boss/boss.css";

/** Boss = a timed exam: introduction, exam room, then result and review. */
export default function BossBattlePage() {
  const { bossId = "" } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const wallet = useWallet();
  const [params, setParams] = useSearchParams();
  const completedId = params.get("completed");
  const [boss, setBoss] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [error, setError] = useState(null);
  const [request, setRequest] = useState(0);
  const shown = useRef(null);

  useEffect(() => {
    if (completedId && shown.current === completedId) return undefined;
    let mounted = true;
    setError(null);
    setBoss(null);
    setAttempt(null);
    Promise.all([fetchBoss(bossId), completedId ? fetchAttempt("boss", completedId) : null]).then(([info, finished]) => {
      if (!mounted) return;
      setBoss(info);
      if (finished?.status === "COMPLETED" && finished.boss.id === bossId) setAttempt(finished);
    }, (cause) => { if (mounted) setError(cause); });
    return () => { mounted = false; };
  }, [bossId, completedId, request, user?.id]);

  const journey = () => navigate(boss?.tenseId ? `/tenses/${boss.tenseId}/levels` : "/tenses");
  const reload = () => { shown.current = null; setAttempt(null); if (completedId) setParams({}, { replace: true }); else setRequest((value) => value + 1); };
  const back = <Button type="button" variant="ghost" onClick={journey}>Quay lại hành trình</Button>;

  if (error) return <main className="page-center"><StatePanel kind="error" title={error.status === 404 ? "Không tìm thấy Boss này" : "Chưa vào sân được"}
    onRetry={error.status === 404 ? undefined : () => setRequest((value) => value + 1)} action={back}>{error.status === 404 ? "Đường dẫn có thể chưa đúng." : getErrorMessage(error)}</StatePanel></main>;
  if (!boss) return <main className="page-center"><StatePanel kind="loading" title="Đang chuẩn bị trận Boss…" /></main>;
  if (attempt?.status === "COMPLETED") return <div className="battle-root battle-root--result"><BossResult boss={boss} attempt={attempt} onJourney={journey} onReplay={reload}
    onReview={() => navigate(`/bosses/${bossId}/review/${attempt.id}`)} /></div>;
  if (!boss.unlocked && !boss.activeAttempt) return <main className="page-center"><StatePanel title="Boss chưa mở khóa" action={<Button type="button" onClick={journey}>Quay lại hành trình</Button>}>Em hãy vượt Level {boss.sourceStart}–{boss.sourceEnd} trước nhé.</StatePanel></main>;
  if (attempt) return <LockedRoom key={attempt.id} attempt={attempt} userId={user.id} onCompleted={(finished) => {
    shown.current = finished.id;
    setAttempt(finished);
    void wallet.refresh();
    setParams({ completed: finished.id }, { replace: true });
  }} />;
  return <ExamIntro strict violationLimit={boss.violationLimit} title={boss.name} eyebrow={`Trận Boss ${boss.groupIndex} · Level ${boss.sourceStart}–${boss.sourceEnd}`} art={<BossCharacter pose="intro" />}
    note="Bài thi tổng hợp kiến thức của cả chặng. Mỗi câu đúng là một cú sút vào khung thành của Người Gác." questionCount={boss.questionCount} durationMinutes={boss.durationMinutes}
    passText={`${boss.passThreshold}/${boss.questionCount} câu đúng`} activeAttempt={boss.activeAttempt} serverNow={boss.serverNow} start={() => startBossAttempt(bossId)} onLeave={journey} leaveLabel="Quay lại hành trình"
    onStarted={(started) => {
      setAttempt(started);
      if (started.status === "COMPLETED") { shown.current = started.id; void wallet.refresh(); setParams({ completed: started.id }, { replace: true }); }
    }} />;
}
