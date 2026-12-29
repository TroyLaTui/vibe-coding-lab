import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import AcademyIcon from "../components/ui/AcademyIcon";
import StatePanel from "../components/ui/StatePanel";
import { getErrorMessage } from "../services/api";
import { fetchAllTenses } from "../services/levelService";

const TOTAL_TENSES = 12;

/** Only tenses that exist in the database are listed by name. The rest is one line, not a wall of locked cards. */
export default function TenseSelectPage() {
  const [tenses, setTenses] = useState(null);
  const [error, setError] = useState("");
  const [request, setRequest] = useState(0);

  useEffect(() => {
    let mounted = true;
    setError("");
    setTenses(null);
    fetchAllTenses().then((result) => { if (mounted) setTenses(result.tenses); }, (cause) => { if (mounted) setError(getErrorMessage(cause)); });
    return () => { mounted = false; };
  }, [request]);

  const preparing = tenses ? Math.max(0, TOTAL_TENSES - tenses.length) : 0;
  return (
    <div className="tenses-page">
      <header className="page-head"><div><h1>Chọn thì</h1><p>12 thì trong tiếng Anh. Vượt Boss của một thì để mở thì tiếp theo.</p></div></header>
      {error ? <StatePanel kind="error" title="Chưa tải được các thì" onRetry={() => setRequest((value) => value + 1)}>{error}</StatePanel>
        : !tenses ? <StatePanel kind="loading" title="Đang tải các thì…" />
          : <>
            {tenses.length === 0 ? <StatePanel title="Chưa có thì nào">Nội dung đang được chuẩn bị. Em quay lại sau nhé.</StatePanel>
              : <ul className="tense-grid">
                {tenses.map((tense) => (
                  <li key={tense.id}>
                    {tense.isUnlocked ? <Link to={`/tenses/${tense.id}/levels`} className="academy-card tense-card">
                      <span className="tense-card__icon"><AcademyIcon name="book" /></span>
                      <span className="min-w-0"><small>Thì {tense.order}</small><strong>{tense.name}</strong><span>Vào học</span></span>
                      <AcademyIcon name="arrow" />
                    </Link> : <div className="academy-card tense-card tense-card--locked">
                      <span className="tense-card__icon"><AcademyIcon name="lock" /></span>
                      <span className="min-w-0"><small>Thì {tense.order}</small><strong>{tense.name}</strong><span>Vượt Boss của thì trước để mở</span></span>
                    </div>}
                  </li>
                ))}
              </ul>}
            {preparing > 0 && tenses.length > 0 && <p className="tense-soon">{preparing} thì còn lại đang được soạn và sẽ mở sau.</p>}
          </>}
    </div>
  );
}
