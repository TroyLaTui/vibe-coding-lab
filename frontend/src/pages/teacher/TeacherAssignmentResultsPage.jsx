import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { actionClass, panelClass, TeacherHeading } from "../../components/teacher/teacherUi";
import StatePanel from "../../components/ui/StatePanel";
import { getErrorMessage } from "../../services/api";
import { fetchResults } from "../../services/assignmentService";

const dateTime = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });
const progress = (row) => (row.status === "COMPLETED" ? (row.endReason === "TIMEOUT" ? "Hết giờ, tự nộp" : "Đã nộp") : row.status === "ACTIVE" ? "Đang làm" : "Chưa làm");

export default function TeacherAssignmentResultsPage() {
  const { id = "" } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(async () => { setError(null); try { setData(await fetchResults(id)); } catch (cause) { setError(cause); } }, [id]);
  useEffect(() => { void load(); }, [load]);
  const exam = data?.mode === "EXAM";
  const left = (row) => (row.leftScreen ? `${row.leftScreen} lần${row.awaySeconds ? `, ${row.awaySeconds} giây` : ""}` : "Không");
  return (
    <div className="space-y-4">
      <Link className={actionClass} to="/teacher/assignments">← Giao bài</Link>
      {error ? <StatePanel kind="error" title="Chưa tải được kết quả" onRetry={load}>{getErrorMessage(error)}</StatePanel> : !data ? <StatePanel kind="loading" title="Đang tải kết quả…" /> : <>
        <TeacherHeading title={data.title}><button type="button" className={actionClass} onClick={load}>Cập nhật</button></TeacherHeading>
        {data.rows.length ? <section className={panelClass}>
          <table className="results-table"><caption className="sr-only">Kết quả của từng học sinh</caption>
            <thead><tr><th scope="col">Học sinh</th><th scope="col">Trạng thái</th><th scope="col">Điểm</th>{!exam && <th scope="col">Cao nhất</th>}{exam && <th scope="col">Rời màn hình</th>}<th scope="col">Nộp lúc</th></tr></thead>
            <tbody>{data.rows.map((row, i) => <tr key={i}>
              <th scope="row">{row.name}</th><td data-label="Trạng thái">{progress(row)}{row.attempts > 1 && ` · ${row.attempts} lượt`}</td>
              <td data-label="Điểm">{row.score === null ? "—" : `${row.score} (${row.correctCount}/${data.total})`}</td>
              {!exam && <td data-label="Cao nhất">{row.bestScore ?? "—"}</td>}{exam && <td data-label="Rời màn hình">{row.attempts ? left(row) : "—"}</td>}
              <td data-label="Nộp lúc">{row.completedAt ? dateTime.format(new Date(row.completedAt)) : "—"}</td></tr>)}</tbody></table>
          {exam && <p className="mt-4 text-sm text-muted">Rời màn hình có thể do cuộc gọi, thông báo hoặc mất điện. Con số này chỉ để tham khảo, không trừ điểm.</p>}
        </section> : <StatePanel title="Lớp chưa có học sinh">Đưa mã lớp cho học sinh để các em vào lớp và thấy bài.</StatePanel>}
      </>}
    </div>
  );
}
