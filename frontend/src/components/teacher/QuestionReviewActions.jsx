import { useState } from "react";
import Button from "../ui/Button";
import Dialog from "../ui/Dialog";
import { QuestionField } from "./teacherUi";

const actions = {
  publishOwn: { title: "Xuất bản", confirm: "Xuất bản", main: true, note: "Câu hỏi vào ngân hàng của bạn và có thể chọn vào bài giao. Sau đó, muốn đổi nội dung bạn tạo bản sửa; bài học sinh đang làm không bị ảnh hưởng." },
  submit: { title: "Gửi duyệt vào bài học chung", confirm: "Gửi duyệt", note: "Quản trị viên sẽ xem câu này trước khi đưa vào Level cho mọi học sinh. Không cần bước này nếu bạn chỉ giao bài cho lớp mình." },
  retire: { title: "Ngừng dùng", confirm: "Ngừng dùng", note: "Câu này sẽ không chọn được cho bài mới. Các bài đã giao và kết quả cũ giữ nguyên." },
  publish: { title: "Duyệt vào bài học chung", confirm: "Duyệt", main: true, note: "Câu hỏi sẽ có thể xuất hiện trong các lượt học mới của Level." },
  reject: { title: "Trả về bản nháp", confirm: "Trả về" },
  archive: { title: "Ngừng dùng", confirm: "Ngừng dùng", note: "Câu sẽ rời ngân hàng của Level. Hệ thống sẽ chặn nếu Level không còn đủ câu." },
};

export function availableActions(role, record) {
  if (role === "TEACHER") {
    if (record.status === "DRAFT") return ["publishOwn", "submit", "retire"];
    return record.status === "PUBLISHED" && !record.published ? ["retire"] : [];
  }
  if (role !== "ADMIN") return [];
  return record.status === "IN_REVIEW" ? ["publish", "reject"] : record.status === "PUBLISHED" && record.published ? ["archive"] : [];
}

export default function QuestionReviewActions({ role, record, busy, onAction, onBefore = () => true }) {
  const [action, setAction] = useState(null);
  const [reason, setReason] = useState("");
  const available = availableActions(role, record);
  if (!available.length) return null;
  const chosen = actions[action];
  return <>
    {available.map((key) => <Button key={key} type="button" size="sm" variant={actions[key].main ? "primary" : key === "submit" ? "secondary" : "ghost"} disabled={busy}
      onClick={() => { if (onBefore(key)) { setReason(""); setAction(key); } }}>{actions[key].title}</Button>)}
    {chosen && <Dialog title={`${chosen.title}?`} busy={busy} onClose={() => setAction(null)}>
      {/* Not a form: this dialog also opens inside the question form. */}
      <div className="grid gap-3.5">
        {chosen.note && <p>{chosen.note}</p>}
        {action === "reject" && <QuestionField label="Lý do trả về" as="textarea" rows={4} maxLength={1000} required value={reason} onChange={(event) => setReason(event.target.value)} />}
        <div className="dialog-buttons">
          <Button type="button" variant="secondary" onClick={() => setAction(null)}>Hủy</Button>
          <Button type="button" disabled={busy || (action === "reject" && !reason.trim())} onClick={() => { setAction(null); onAction(action, reason.trim()); }}>{chosen.confirm}</Button>
        </div>
      </div>
    </Dialog>}
  </>;
}
