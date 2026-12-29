import { useRef } from "react";
import { difficultyLabels, limits, verdictLabels, withPassage } from "./questionFormModel";
import { actionClass, QuestionField } from "./teacherUi";

const replaceAt = (items, index, value) => items.map((item, i) => (i === index ? value : item));

/** A text field that can receive a blank where the cursor is. */
function BlankField({ label, hint, value, error, onChange, multiline, once, maxLength }) {
  const wrapper = useRef(null);
  const insert = () => {
    const field = wrapper.current.querySelector("input, textarea");
    const [start, end] = [field.selectionStart ?? value.length, field.selectionEnd ?? value.length];
    onChange(`${value.slice(0, start)}___${value.slice(end)}`);
    requestAnimationFrame(() => { field.focus(); field.setSelectionRange(start + 3, start + 3); });
  };
  return <div ref={wrapper} className="space-y-2">
    <QuestionField label={label} hint={hint} as={multiline ? "textarea" : "input"} rows={multiline ? 6 : undefined} value={value} maxLength={maxLength} error={error} onChange={(event) => onChange(event.target.value)} />
    <button type="button" className={actionClass} disabled={once && /_{2,}/.test(value)} onClick={insert}>Chèn chỗ trống</button>
  </div>;
}

function Rows({ title, hint, items, field, errors, max, min, addLabel, onAdd, onRemove, children }) {
  return <fieldset className="form-group">
    <legend>{title}</legend>
    {hint && <p className="text-sm text-muted">{hint}</p>}
    {items.map((_, i) => <div key={i} className="form-row">
      <div className="min-w-0 flex-1">{children(i)}</div>
      {onRemove && <button type="button" className="form-remove" disabled={items.length <= min} aria-label={`Bỏ mục ${i + 1}`} onClick={() => onRemove(i)}>✕</button>}
    </div>)}
    {errors[field] && <p role="alert" className="text-sm text-error">{errors[field]}</p>}
    {onAdd && <button type="button" className={actionClass} disabled={items.length >= max} onClick={onAdd}>{addLabel}</button>}
  </fieldset>;
}

function TypeFields({ form, errors, set }) {
  const without = (items, index) => items.filter((_, i) => i !== index);
  switch (form.type) {
    case "MULTIPLE_CHOICE": return <Rows title="Các lựa chọn" hint="Chọn nút tròn bên cạnh đáp án đúng. Thứ tự sẽ được xáo khi học sinh làm." items={form.options} field="correct" errors={errors} min={limits.options[0]} max={limits.options[1]} addLabel="Thêm lựa chọn"
      onAdd={() => set({ options: [...form.options, ""] })}
      onRemove={(i) => set({ options: without(form.options, i), correct: form.correct === i ? null : form.correct > i ? form.correct - 1 : form.correct })}>
      {(i) => <div className="form-choice">
        <label><input type="radio" name="correct-option" checked={form.correct === i} onChange={() => set({ correct: i })} /><span className="sr-only">Lựa chọn {i + 1} là đáp án đúng</span></label>
        <QuestionField label={`Lựa chọn ${i + 1}${form.correct === i ? " · đáp án đúng" : ""}`} value={form.options[i]} maxLength={400} error={errors[`options.${i}`]} onChange={(event) => set({ options: replaceAt(form.options, i, event.target.value) })} />
      </div>}
    </Rows>;
    case "FILL_BLANK": return <>
      <BlankField once label="Câu có chỗ trống" value={form.sentence} error={errors.sentence} maxLength={500} onChange={(sentence) => set({ sentence })} />
      <Rows title="Đáp án được chấp nhận" hint="Chữ hoa, chữ thường và khoảng trắng thừa đều được bỏ qua khi chấm." items={form.answers} field="answers" errors={errors} min={limits.answers[0]} max={limits.answers[1]} addLabel="Thêm cách viết khác"
        onAdd={() => set({ answers: [...form.answers, ""] })} onRemove={form.answers.length > 1 ? (i) => set({ answers: without(form.answers, i) }) : undefined}>
        {(i) => <QuestionField label={i ? `Cách viết khác ${i}` : "Đáp án đúng"} value={form.answers[i]} maxLength={200} error={errors[`answers.${i}`]} onChange={(event) => set({ answers: replaceAt(form.answers, i, event.target.value) })} />}
      </Rows>
    </>;
    case "MATCHING": return <Rows title="Các cặp đúng" hint="Mỗi dòng là một cặp đúng. Hệ thống tự xáo hai cột khi học sinh làm." items={form.pairs} field="pairs" errors={errors} min={limits.pairs[0]} max={limits.pairs[1]} addLabel="Thêm cặp"
      onAdd={() => set({ pairs: [...form.pairs, { left: "", right: "" }] })} onRemove={(i) => set({ pairs: without(form.pairs, i) })}>
      {(i) => <div className="form-pair">
        {["left", "right"].map((side) => <QuestionField key={side} label={side === "left" ? `Câu ${i + 1}` : `Ghép với`} value={form.pairs[i][side]} maxLength={400} error={errors[`pairs.${i}.${side}`]}
          onChange={(event) => set({ pairs: replaceAt(form.pairs, i, { ...form.pairs[i], [side]: event.target.value }) })} />)}
      </div>}
    </Rows>;
    case "CLOZE": return <>
      <BlankField multiline label="Đoạn văn" hint="Đặt con trỏ vào chỗ cần để trống rồi bấm nút bên dưới." value={form.passage} error={errors.passage} maxLength={4000} onChange={(passage) => set(withPassage(form, passage))} />
      {form.blanks.length > 0 && <Rows title="Đáp án từng chỗ trống" items={form.blanks} field="blanks" errors={errors}>
        {(i) => <QuestionField label={`Chỗ trống ${i + 1}`} value={form.blanks[i]} maxLength={200} error={errors[`blanks.${i}`]} onChange={(event) => set({ blanks: replaceAt(form.blanks, i, event.target.value) })} />}
      </Rows>}
      <Rows title="Từ gây nhiễu" hint="Những từ xuất hiện trong danh sách nhưng không dùng tới." items={form.extras} field="extras" errors={errors} min={limits.extras[0]} max={limits.extras[1]} addLabel="Thêm từ"
        onAdd={() => set({ extras: [...form.extras, ""] })} onRemove={(i) => set({ extras: without(form.extras, i) })}>
        {(i) => <QuestionField label={`Từ gây nhiễu ${i + 1}`} value={form.extras[i]} maxLength={200} error={errors[`extras.${i}`]} onChange={(event) => set({ extras: replaceAt(form.extras, i, event.target.value) })} />}
      </Rows>
    </>;
    default: return <>
      <QuestionField label="Đoạn đọc" as="textarea" rows={6} value={form.reading} maxLength={4000} error={errors.reading} onChange={(event) => set({ reading: event.target.value })} />
      <QuestionField label="Nhận định" value={form.statement} maxLength={500} error={errors.statement} onChange={(event) => set({ statement: event.target.value })} />
      <fieldset className="form-group"><legend>Kết luận đúng</legend>
        {Object.entries(verdictLabels).map(([value, label]) => <label key={value} className="form-radio"><input type="radio" name="verdict" checked={form.verdict === value} onChange={() => set({ verdict: value })} /> {label}</label>)}
        {errors.verdict && <p role="alert" className="text-sm text-error">{errors.verdict}</p>}
      </fieldset>
    </>;
  }
}

export default function QuestionForm({ form, errors, topics, onChange }) {
  const set = (change) => onChange({ ...form, ...change });
  return <>
    <QuestionField label="Nội dung câu hỏi" hint="Câu lệnh học sinh đọc đầu tiên." as="textarea" rows={2} maxLength={500} value={form.prompt} error={errors.prompt} onChange={(event) => set({ prompt: event.target.value })} />
    <TypeFields form={form} errors={errors} set={set} />
    <QuestionField label="Lời giải bằng tiếng Việt" hint="Hiện sau khi học sinh chốt hoặc nộp bài." as="textarea" rows={3} maxLength={2000} value={form.explanation} error={errors.explanation} onChange={(event) => set({ explanation: event.target.value })} />
    <QuestionField label="Gợi ý (không bắt buộc)" hint="Chỉ hiện khi luyện tập, không hiện trong bài thi." maxLength={500} value={form.studentHint} error={errors.studentHint} onChange={(event) => set({ studentHint: event.target.value })} />
    <div className="form-pair">
      <QuestionField label="Chủ đề (không bắt buộc)" list="question-topics" placeholder="Ví dụ: Thói quen hằng ngày" maxLength={80} value={form.topic} error={errors.topic} onChange={(event) => set({ topic: event.target.value })} />
      <datalist id="question-topics">{topics.map((topic) => <option key={topic} value={topic} />)}</datalist>
      <QuestionField label="Độ khó" as="select" value={form.difficulty} error={errors.difficulty} onChange={(event) => set({ difficulty: event.target.value })}>
        {Object.entries(difficultyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </QuestionField>
    </div>
  </>;
}
