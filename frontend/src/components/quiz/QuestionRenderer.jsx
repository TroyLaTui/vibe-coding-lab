import ClozeQuestion from "./type/ClozeQuestion";
import FillBlankQuestion from "./type/FillBlankQuestion";
import MatchingQuestion from "./type/MatchingQuestion";
import MultipleChoiceQuestion from "./type/MultipleChoiceQuestion";
import TrueFalseNotGivenQuestion from "./type/TrueFalseNotGivenQuestion";

/* ============================================================
   One set of question components for practice, exams and the teacher preview.
   They are controlled and only report the working answer:
     value     current answer, or null
     onChange  (nextAnswer | null) — never confirms, saves or submits
     onEnter   the visible main action, for a finished text answer
   Confirming belongs to the action bar, so a click, blur or key press inside a
   question can never lock it.

   Answers: MULTIPLE_CHOICE index · FILL_BLANK text · TRUE_FALSE_NOT_GIVEN verdict ·
   MATCHING / CLOZE one index per place, null while a place is empty.
   ============================================================ */
const RENDERERS = {
  MULTIPLE_CHOICE: MultipleChoiceQuestion,
  FILL_BLANK: FillBlankQuestion,
  MATCHING: MatchingQuestion,
  CLOZE: ClozeQuestion,
  TRUE_FALSE_NOT_GIVEN: TrueFalseNotGivenQuestion,
};

export default function QuestionRenderer({ question, value = null, onChange, locked = false, onEnter }) {
  const Renderer = RENDERERS[question.type];
  if (!Renderer) return <p role="alert" className="text-error">Dạng câu hỏi này chưa được hỗ trợ. Hãy báo giáo viên.</p>;
  return <Renderer key={question.id} question={question} value={value} onChange={onChange} locked={locked} onEnter={onEnter} />;
}
