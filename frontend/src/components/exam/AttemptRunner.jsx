import { useCallback, useEffect, useRef, useState } from "react";
import AnswerReviewQuestion from "../quiz/AnswerReviewQuestion";
import { isComplete } from "../quiz/answerState";
import QuestionRenderer from "../quiz/QuestionRenderer";
import Button from "../ui/Button";
import Dialog from "../ui/Dialog";
import { getErrorMessage } from "../../services/api";
import { isAnswered } from "../../services/attemptSession";
import QuestionPalette from "./QuestionPalette";
import { answerForKey, nextOpen } from "./navigation";

const positionKey = (id) => `vibe.attempt-position:${id}`;
function savedPosition(snapshot) {
  const { questions, attempt } = snapshot;
  try {
    const stored = sessionStorage.getItem(positionKey(attempt.id));
    if (stored !== null && questions[Number(stored)]) return Number(stored);
  } catch { /* Fall back to the first open question. */ }
  return Math.max(0, questions.findIndex((question) => !isAnswered(question)));
}

const typing = (target) => target instanceof Element && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
const pressable = (target) => target instanceof Element && Boolean(target.closest("button, a, summary, [role=button]"));

function SaveState({ question, practice, onRetry }) {
  const failed = question.state === "error" || question.state === "confirm-error";
  const text = question.confirmed ? "Đã chốt đáp án" : {
    idle: "Chưa trả lời", unsaved: "Chưa lưu", saving: "Đang lưu…", confirming: "Đang chốt đáp án…",
    saved: isAnswered(question) ? (practice ? "Đã lưu nháp, chưa chốt" : "Đã lưu") : "Chưa trả lời",
    error: "Chưa lưu được. Đáp án vẫn còn trên máy này.", "confirm-error": `Chưa chốt được. ${question.error || "Đáp án của em vẫn được giữ."}`,
  }[question.state];
  return (
    <p className="save-state" data-state={question.confirmed ? "confirmed" : question.state} role="status">
      <span>{text}</span>
      {failed && <button type="button" className="quiz-text-button" onClick={onRetry}>Thử lại</button>}
    </p>
  );
}

function SubmitDialog({ questions, onJump, onClose, onSubmit, busy, error, clock }) {
  const groups = [
    ["Chưa trả lời", questions.map((q, i) => [q, i]).filter(([q]) => !isAnswered(q))],
    ["Chưa điền đủ", questions.map((q, i) => [q, i]).filter(([q]) => isAnswered(q) && !q.confirmed && !isComplete(q, q.answer))],
    ["Đánh dấu xem lại", questions.map((q, i) => [q, i]).filter(([q]) => q.flagged)],
    ["Chưa đồng bộ", questions.map((q, i) => [q, i]).filter(([q]) => q.unsynced)],
  ].filter(([, items]) => items.length);
  return (
    <Dialog title="Nộp bài?" onClose={onClose} busy={busy}>
      <p className="submit-summary"><strong>{questions.filter(isAnswered).length}/{questions.length}</strong> câu đã có đáp án{clock && <> · còn {clock}</>}</p>
      {groups.map(([name, items]) => (
        <div key={name} className="submit-group">
          <p>{name}: <strong>{items.length} câu</strong></p>
          <div>{items.map(([q, i]) => <button key={q.id} type="button" className="submit-jump" disabled={busy} onClick={() => onJump(i)} aria-label={`Mở câu ${i + 1}`}>{i + 1}</button>)}</div>
        </div>
      ))}
      <p className="text-sm text-muted">Sau khi nộp, em không sửa được nữa và sẽ xem được kết quả cùng lời giải.</p>
      {error && <p role="alert" className="notice notice--error">{error}</p>}
      <div className="dialog-buttons">
        <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Làm tiếp</Button>
        <Button type="button" disabled={busy} onClick={onSubmit}>{busy ? "Đang nộp…" : "Nộp bài"}</Button>
      </div>
    </Dialog>
  );
}

/** The working screen shared by practice and exams: question, action bar and question list. */
export default function AttemptRunner({ session, snapshot, renderHeader, clockText, onCompleted, paused = false, aside = null, canHandIn = false }) {
  const { attempt, questions, phase, notice, storageOk } = snapshot;
  const practice = attempt.mode === "PRACTICE";
  const [index, setIndex] = useState(() => savedPosition(snapshot));
  const [listOpen, setListOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const card = useRef(null);
  const moved = useRef(false);
  const question = questions[Math.min(index, questions.length - 1)];
  const last = index >= questions.length - 1;
  const locked = phase !== "active" || question.confirmed || question.confirming;
  const everyConfirmed = practice && questions.every((item) => item.confirmed);

  const go = useCallback((next) => {
    setIndex(next);
    setListOpen(false);
    setAsking(false);
    moved.current = true;
    try { sessionStorage.setItem(positionKey(attempt.id), String(next)); } catch { /* Position is a convenience. */ }
  }, [attempt.id]);

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    card.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [index]);

  // The exam is covered: a dialog left open underneath would trap the learner.
  useEffect(() => { if (paused) { setAsking(false); setListOpen(false); } }, [paused]);

  const ended = phase === "ended";
  const completed = useRef(onCompleted);
  completed.current = onCompleted;
  useEffect(() => { if (ended) completed.current(attempt); }, [ended, attempt]);

  const finish = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try { await session.submit(); } catch (cause) { setError(getErrorMessage(cause)); } finally { setSubmitting(false); }
  };
  const mainButton = useRef(null);
  const confirm = async () => {
    // The explanation is now on screen and Enter goes on to the next question.
    if (await session.confirm(question.id)) requestAnimationFrame(() => mainButton.current?.focus({ preventScroll: true }));
  };
  const ready = isComplete(question, question.answer);
  const target = nextOpen(questions, index, practice);
  const label = (i) => (i === index + 1 ? <>Câu sau <span aria-hidden="true">→</span></> : <>Đến câu {i + 1} <span aria-hidden="true">→</span></>);

  /* One main action at a time, always the step that helps most:
     practice  choose → "Chốt đáp án" → the next question not yet confirmed → "Hoàn thành bài"
     exam      "Câu sau" → at the end, the first question left blank → "Xem lại và nộp"            */
  let main;
  let skip = null;
  if (practice && !question.confirmed) {
    main = { text: question.confirming ? "Đang chốt…" : "Chốt đáp án", run: confirm, disabled: !ready || locked };
    if (target >= 0) skip = { text: "Để sau", run: () => go(target), hint: `Bỏ qua, sang câu ${target + 1}` };
  } else if (practice && everyConfirmed) {
    main = { text: submitting ? "Đang chấm…" : "Hoàn thành bài", run: finish, disabled: submitting };
  } else if (practice) {
    main = { text: label(target), run: () => go(target) };
  } else if (!last) {
    main = { text: label(index + 1), run: () => go(index + 1), disabled: phase !== "active" };
    // An answered stretch ahead is skipped in one step.
    const blank = nextOpen(questions, index, false);
    if (isAnswered(questions[index + 1]) && blank > index + 1) skip = { text: `Câu chưa làm: ${blank + 1}`, run: () => go(blank) };
  } else if (target >= 0) {
    main = { text: label(target), run: () => go(target), disabled: phase !== "active" };
    skip = { text: "Xem lại và nộp", run: () => setAsking(true) };
  } else {
    main = { text: "Xem lại và nộp", run: () => setAsking(true), disabled: phase !== "active" };
  }
  const runMain = () => { if (!main.disabled) void main.run(); };
  // Enter inside a text answer only saves it: nobody is moved on by surprise.
  const saveNow = () => void session.flush();

  // Keyboard: letters or numbers choose, arrows move, Enter does the main action.
  const keys = useRef(null);
  keys.current = (event) => {
    if (paused || listOpen || asking || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (typing(event.target) || document.querySelector("dialog[open]")) return;
    if (event.key === "ArrowLeft" && index > 0) { event.preventDefault(); go(index - 1); return; }
    if (event.key === "ArrowRight" && index < questions.length - 1) { event.preventDefault(); go(index + 1); return; }
    if (event.key === "Enter" && !event.repeat && !pressable(event.target)) { event.preventDefault(); runMain(); return; }
    if (event.repeat || locked) return;
    const choice = answerForKey(question, event.key);
    if (choice !== undefined) { event.preventDefault(); session.setAnswer(question.id, choice); }
  };
  useEffect(() => {
    const listener = (event) => keys.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const palette = <QuestionPalette questions={questions} index={index} onGo={go} practice={practice} />;
  const flag = <button type="button" className="flag-button" aria-pressed={question.flagged} disabled={phase !== "active"} onClick={() => session.setFlag(question.id, !question.flagged)}>
    <span aria-hidden="true">⚑</span> <span>{question.flagged ? "Đã đánh dấu" : "Đánh dấu xem lại"}</span></button>;

  return (
    <div className={`runner ${practice ? "runner--practice" : "runner--exam"}`}>
      {renderHeader({ index, total: questions.length, question, onSubmit: () => setAsking(true), locked: phase !== "active" })}
      {(notice || !storageOk) && phase === "active" && <div className="runner__notices">
        {notice && <p role="status" className="notice">{notice} <button type="button" className="quiz-text-button" onClick={session.dismissNotice}>Đã hiểu</button></p>}
        {!storageOk && <p role="alert" className="notice notice--error">Trình duyệt không cho lưu tạm trên máy. Hãy giữ kết nối mạng và đừng đóng trang khi có câu chưa lưu.</p>}
      </div>}
      <div className="runner__body">
        <section className="runner__question academy-card" ref={card} tabIndex={-1} aria-label={`Câu ${index + 1} trên ${questions.length}`}>
          {question.confirmed && question.review
            ? <AnswerReviewQuestion question={question} />
            : <>
              <QuestionRenderer question={question} value={question.answer} locked={locked} onEnter={saveNow} onChange={(answer) => session.setAnswer(question.id, answer)} />
              {practice && question.hint && <details className="quiz-hint"><summary>Gợi ý</summary><p>{question.hint}</p></details>}
            </>}
          <div className="runner__meta">
            <SaveState question={question} practice={practice} onRetry={() => (question.state === "confirm-error" ? void confirm() : void session.flush())} />
            {flag}
          </div>
        </section>
        <aside className="runner__side academy-card">{aside}{palette}
          <p className="runner__keys"><strong>Phím tắt</strong> {question.type === "MULTIPLE_CHOICE" ? "A–D chọn đáp án · " : question.type === "TRUE_FALSE_NOT_GIVEN" ? "T, F, N chọn · " : ""}← → đổi câu · Enter {question.type === "FILL_BLANK" && !question.confirmed ? "trong ô chữ chỉ lưu đáp án" : practice && !question.confirmed ? "chốt đáp án" : "đi tiếp"}</p>
        </aside>
      </div>
      {error && !asking && <p role="alert" className="notice notice--error runner__error">{error}</p>}
      <div className="runner__bar">
        <div className="runner__bar-inner">
          <Button type="button" variant="secondary" className="runner__prev" disabled={index === 0} onClick={() => go(index - 1)}><span aria-hidden="true">←</span> Câu trước</Button>
          <button type="button" className="runner__list" aria-haspopup="dialog" onClick={() => setListOpen(true)}>Danh sách câu<strong>{index + 1}/{questions.length}</strong></button>
          {skip && <Button type="button" variant="secondary" className="runner__skip" title={skip.hint} onClick={skip.run}>{skip.text}</Button>}
          <Button type="button" className="runner__main" ref={mainButton} disabled={main.disabled} onClick={runMain}>{main.text}</Button>
        </div>
      </div>
      {listOpen && <Dialog title="Danh sách câu" className="ui-dialog--sheet" closeLabel="Đóng danh sách câu" onClose={() => setListOpen(false)}>
        {aside}
        {palette}
        {(!practice || (canHandIn && !everyConfirmed)) && <Button type="button" className="mt-4 w-full" onClick={() => { setListOpen(false); setAsking(true); }}>Nộp bài</Button>}
        {everyConfirmed && <Button type="button" className="mt-4 w-full" disabled={submitting} onClick={finish}>Hoàn thành bài</Button>}
      </Dialog>}
      {asking && phase !== "ended" && <SubmitDialog questions={questions} clock={clockText} busy={submitting || phase === "submitting" || phase === "expired"} error={error}
        onJump={go} onClose={() => { setAsking(false); setError(""); }} onSubmit={finish} />}
    </div>
  );
}
