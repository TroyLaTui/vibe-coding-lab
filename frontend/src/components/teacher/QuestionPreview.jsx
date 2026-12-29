import { useState } from "react";
import AnswerReviewQuestion from "../quiz/AnswerReviewQuestion";
import { isComplete, stableOrder } from "../quiz/answerState";
import QuestionRenderer from "../quiz/QuestionRenderer";
import { publicQuestion, publishErrors, questionFromForm, shuffledForPreview } from "./questionFormModel";
import { actionClass, panelClass } from "./teacherUi";

function Player({ question }) {
  const [answer, setAnswer] = useState(null);
  const shown = publicQuestion(question);
  return <>
    <QuestionRenderer question={shown} value={answer} onChange={setAnswer} />
    <p className="mt-3 text-sm text-muted">{isComplete(shown, answer) ? "Đã đủ để chốt đáp án." : "Bấm thử như học sinh."} Bản xem trước không chấm điểm và không lưu.</p>
  </>;
}

/** Uses the same question components and review screen as the student. */
export default function QuestionPreview({ form }) {
  const [solution, setSolution] = useState(false);
  const question = shuffledForPreview(questionFromForm(form), (length) => stableOrder("preview", length));
  const complete = !Object.keys(publishErrors(form)).length;
  return (
    <section aria-label="Xem trước như học sinh" className={`${panelClass} preview-panel`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold text-ink">Học sinh sẽ thấy</h2>
        <button type="button" className={actionClass} aria-pressed={solution} disabled={!complete} onClick={() => setSolution((value) => !value)}>{solution && complete ? "Xem lúc làm bài" : "Xem lời giải"}</button>
      </div>
      <div className="mt-4">
        {!question.prompt ? <p className="text-sm text-muted">Nhập nội dung câu hỏi để xem trước.</p>
          : solution && complete ? <AnswerReviewQuestion question={{ ...publicQuestion(question), position: 1, answer: question.correctAnswer,
            review: { correctAnswer: question.correctAnswer, isCorrect: true, explanation: question.payload.explanation, acceptedAnswers: question.payload.acceptedAnswers } }} />
            : <Player key={JSON.stringify(publicQuestion(question))} question={question} />}
      </div>
    </section>
  );
}
