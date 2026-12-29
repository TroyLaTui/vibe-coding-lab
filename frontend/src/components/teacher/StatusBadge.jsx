export const questionStatuses = {
  DRAFT: { label: "Bản nháp", className: "bg-surface-muted text-muted" },
  PUBLISHED: { label: "Đã xuất bản", className: "bg-success-soft text-success" },
  IN_REVIEW: { label: "Chờ duyệt vào bài học chung", className: "bg-selected-soft text-selected" },
  ARCHIVED: { label: "Ngừng dùng", className: "bg-surface-muted text-muted" },
};
export const assignmentStatuses = {
  DRAFT: questionStatuses.DRAFT,
  PUBLISHED: { label: "Đang giao", className: "bg-success-soft text-success" },
  CLOSED: { label: "Đã đóng", className: "bg-surface-muted text-muted" },
};

export default function StatusBadge({ status, labels = questionStatuses }) {
  const badge = labels[status];
  return badge ? <span className={`inline-block rounded-full border border-line px-2.5 py-1 text-xs font-semibold ${badge.className}`}>{badge.label}</span> : null;
}
