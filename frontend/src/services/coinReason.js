import { CURRENCY } from "../config/currency.js";

export function coinReasonText(reason, earned) {
  switch (reason) {
    case "FIRST_PERFECT": return `Lần đầu đạt 10/10: nhận ${earned} ${CURRENCY}.`;
    case "ALREADY_CLAIMED": return `Em đã nhận ${CURRENCY} của bài này rồi. Làm lại không nhận thêm ${CURRENCY}.`;
    case "LEGACY_PERFECT": return `Em đã đạt 10/10 trước khi áp dụng phần thưởng này; không cộng ${CURRENCY} lần nữa.`;
    case "TEACHING_FALLBACK": return `Bài này chưa có ngân hàng câu hỏi được duyệt nên không thưởng ${CURRENCY}.`;
    case "LEGACY_REWARD": return `${CURRENCY} này đã được trao theo quy tắc cũ.`;
    default: return `Cần đúng cả 10/10 câu để nhận ${CURRENCY} lần đầu.`;
  }
}
