import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import OutcomesDashboard from "../components/dashboard/OutcomesDashboard";
import LearningProgress from "../components/home/LearningProgress";
import StudyModeCard from "../components/home/StudyModeCard";
import AssignmentNotice from "../components/home/AssignmentNotice";
import AcademyIcon from "../components/ui/AcademyIcon";
import { useAuth } from "../hooks/useAuth";
import { useProfile } from "../hooks/useProfile";
import { useWallet } from "../hooks/useWallet";
import { fetchAllLevels, fetchAllTenses } from "../services/levelService";
import { enterFullscreen } from "../services/fullscreen";

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { profile } = useProfile();
  const { setBalance } = useWallet();
  const [levels, setLevels] = useState([]);
  const [tenses, setTenses] = useState([]);
  const [levelLoading, setLevelLoading] = useState(true);
  const [tenseLoading, setTenseLoading] = useState(true);
  const [levelError, setLevelError] = useState(false);
  const [tenseError, setTenseError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLevelLoading(true);
    setTenseLoading(true);
    setLevelError(false);
    setTenseError(false);

    fetchAllLevels()
      .then((data) => { if (active) setLevels(data.levels); })
      .catch(() => { if (active) setLevelError(true); })
      .finally(() => { if (active) setLevelLoading(false); });

    fetchAllTenses()
      .then((data) => { if (active) setTenses(data.tenses); })
      .catch(() => { if (active) setTenseError(true); })
      .finally(() => { if (active) setTenseLoading(false); });

    return () => { active = false; };
  }, [retryKey]);

  if (!user) return null;

  return (
    <div className="outcomes-dashboard home-lobby mx-auto max-w-[1200px] space-y-6">
      <h1 className="outcomes-title">{profile ? `Chào ${profile.publicName}!` : "Chào em!"}</h1>

      <StudyModeCard
        onStart={(tenseId, next) => {
          if (next?.type === "BOSS") return navigate(`/bosses/${next.id}`);
          if (next?.type === "LEVEL") { void enterFullscreen(); return navigate(`/play/${next.id}`); }
          navigate(tenseId ? `/tenses/${tenseId}/levels` : "/tenses");
        }}
        tenses={tenses}
        loading={tenseLoading}
        error={tenseError}
        earnedStars={levelLoading || levelError ? null : levels.reduce((total, level) => total + (Number(level.starsEarned) || 0), 0)}
      />

      {user.role === "STUDENT" && <AssignmentNotice />}

      <OutcomesDashboard key={user.id} userId={user.id} onBalance={setBalance} />

      <div className="home-learning-grid">
        <LearningProgress levels={levels} tenseCount={tenseLoading || tenseError ? null : tenses.length} loading={levelLoading} error={levelError} onRetry={() => setRetryKey((key) => key + 1)} />
        <section className="academy-card home-curriculum" aria-labelledby="curriculum-title">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="curriculum-title">Nội dung luyện tập</h2><Link to="/tenses" className="text-sm font-semibold text-accent">Xem các thì →</Link></div>
          {tenseLoading ? <p className="text-sm text-muted">Đang tải bài học...</p> : tenseError ? <p className="text-sm text-muted">Chưa tải được nội dung. Mở danh sách thì để thử lại.</p> : tenses.length === 0 ? <p className="text-sm text-muted">Chưa có thì nào. Nội dung đang được chuẩn bị.</p> : <div className="home-curriculum__list">{tenses.map((tense) => tense.isUnlocked
            ? <Link key={tense.id} to={`/tenses/${tense.id}/levels`} className="home-course"><AcademyIcon name="book" /><span>{tense.name}<small>Vào lộ trình</small></span><AcademyIcon name="arrow" /></Link>
            : <div key={tense.id} className="home-course home-course--locked"><AcademyIcon name="lock" /><span>{tense.name}<small>Vượt Boss của thì trước để mở</small></span></div>)}</div>}
        </section>
      </div>

    </div>
  );
}
