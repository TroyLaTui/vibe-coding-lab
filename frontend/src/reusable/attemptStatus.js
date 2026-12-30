/** How a finished attempt ended, in words a learner understands. */
export const attemptStatus = (endReason) => ({
  TIMEOUT: "Tự nộp khi hết giờ",
  VIOLATION: "Tự nộp do rời màn hình",
}[endReason] ?? "Đã nộp");
