import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";

import FocusShell from "../components/exam/FocusShell";
import PracticeRoom from "../components/exam/PracticeRoom";
import { countReviewedCorrect } from "../components/quiz/answerReview";
import Button from "../components/ui/Button";
import ResultModal from "../components/ui/ResultModal";
import StatePanel from "../components/ui/StatePanel";
import { useAuth } from "../hooks/useAuth";
import { useWallet } from "../hooks/useWallet";
import { getErrorMessage } from "../services/api";
import { enterFullscreen } from "../services/fullscreen";
import { fetchAttempt } from "../services/attemptService";
import { startLevelAttempt } from "../services/levelService";
import { readQuestionDraft } from "../services/matchingDrafts";

const MAX_STARS = 3;

/** Practice for one Level: start or resume on the server, confirm question by question, then finish. */
export default function PlayLevelPage() {
  const { levelId = "" } = useParams();
  const { user } = useAuth();
  const wallet = useWallet();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const completedId = params.get("completed");
  const [attempt, setAttempt] = useState(null);
  const [error, setError] = useState(null);
  const [request, setRequest] = useState(0);
  const shown = useRef(null);

  useEffect(() => {
    // The finished attempt is already on screen; the address only remembers it.
    if (completedId && shown.current === completedId) return undefined;
    let mounted = true;
    setAttempt(null);
    setError(null);
    (completedId ? fetchAttempt("level", completedId) : startLevelAttempt(levelId)).then((result) => {
      if (!mounted) return;
      if (result.level.id !== levelId || (completedId && result.status !== "COMPLETED")) setError({ status: 404 });
      else setAttempt(result);
    }, (cause) => { if (mounted) setError(cause); });
    return () => { mounted = false; };
  }, [levelId, completedId, request, user?.id]);

  // Choices kept only in this browser by the previous version continue where they were.
  const legacyDraft = useCallback((question) => attempt && readQuestionDraft(user.id, attempt, question), [attempt, user?.id]);

  const tenseId = attempt?.level.tenseId ?? location.state?.tenseId;
  const list = tenseId ? `/tenses/${tenseId}/levels` : "/tenses";
  const back = <Button type="button" variant="ghost" onClick={() => navigate(list)}>Về danh sách bài học</Button>;

  const shell = (children) => <FocusShell backTo={list} backLabel="Danh sách bài">{children}</FocusShell>;
  if (error) {
    const missing = error.status === 404;
    return shell(<StatePanel kind="error" title={missing ? "Không tìm thấy bài học này" : "Chưa mở được bài học"}
      onRetry={missing ? undefined : () => setRequest((value) => value + 1)}
      action={missing ? <Button type="button" onClick={() => navigate(list)}>Về danh sách bài học</Button> : back}>
      {missing ? "Bài học có thể đã được đổi hoặc đường dẫn chưa đúng." : getErrorMessage(error)}</StatePanel>);
  }
  if (!attempt) return shell(<StatePanel kind="loading" title="Đang mở bài học…" />);
  if (!attempt.questions.length) return shell(<StatePanel title="Bài học chưa có câu hỏi" onRetry={() => setRequest((value) => value + 1)} action={back}>Bài này đang được chuẩn bị. Em quay lại sau nhé.</StatePanel>);

  const { level } = attempt;
  if (attempt.status === "COMPLETED") {
    const { result } = attempt;
    const again = () => { void enterFullscreen(); shown.current = null; if (completedId) navigate(`/play/${levelId}`, { replace: true, state: location.state }); else setRequest((value) => value + 1); };
    return shell(<ResultModal stars={result.stars} maxStars={MAX_STARS} correctCount={countReviewedCorrect(attempt.questions)} totalQuestions={attempt.questions.length}
      coinsEarned={result.coinAwarded ?? 0} coinReason={result.coinReason} score={result.score} passed={result.passed}
      onReplay={again} onContinue={() => navigate(list)} onReview={() => navigate(`/play/${levelId}/review/${attempt.id}`, { state: { tenseId } })} />);
  }

  return <PracticeRoom key={attempt.id} attempt={attempt} userId={user.id} title={`Level ${level.order}${level.name ? `: ${level.name}` : ""}`} subtitle={`Đạt ${level.passScore} điểm để qua`}
    legacyDraft={legacyDraft} leaveLabel="Danh sách bài" onLeave={() => navigate(list)}
    onRestart={async () => { void enterFullscreen(); setAttempt(await startLevelAttempt(levelId, true)); }}
    onCompleted={(finished) => {
      if (finished.status !== "COMPLETED") { setAttempt(null); setRequest((value) => value + 1); return; }
      shown.current = finished.id;
      setAttempt(finished);
      void wallet.refresh();
      navigate(`/play/${levelId}?completed=${finished.id}`, { replace: true, state: location.state });
    }} />;
}
