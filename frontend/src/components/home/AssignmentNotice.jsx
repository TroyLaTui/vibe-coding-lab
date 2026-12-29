import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AcademyIcon from "../ui/AcademyIcon";
import { fetchAssignments } from "../../services/assignmentService";

/** Unfinished work first, then exams, so newer practice never hides a test. */
const urgency = (item) => (item.activeAttempt ? 0 : item.mode === "EXAM" ? 1 : 2);

/** Work a teacher is waiting for. Says nothing when there is none; the menu always has the full list. */
export default function AssignmentNotice() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    let mounted = true;
    fetchAssignments().then((result) => { if (mounted) setItems(result.items); }, () => { /* The assignments page reports errors. */ });
    return () => { mounted = false; };
  }, []);
  const open = items.filter((item) => item.activeAttempt || (item.canStart && !item.attempts.length)).sort((a, b) => urgency(a) - urgency(b));
  if (!open.length) return null;
  return (
    <section className="academy-card home-work" aria-labelledby="home-work-title">
      <div className="home-work__head"><h2 id="home-work-title">Bài giáo viên giao</h2><Link to="/assignments">Xem tất cả →</Link></div>
      <ul>{open.slice(0, 2).map((item) => <li key={item.id}><Link to={`/assignments/${item.id}`} className="home-course">
        <AcademyIcon name={item.mode === "EXAM" ? "clock" : "book"} />
        <span>{item.title}<small>{item.activeAttempt ? `Đang làm · ${item.activeAttempt.done}/${item.activeAttempt.total}` : item.mode === "EXAM" ? `Bài thi · ${item.durationMinutes} phút` : `Luyện tập · ${item.questionCount} câu`}</small></span>
        <AcademyIcon name="arrow" /></Link></li>)}</ul>
    </section>
  );
}
