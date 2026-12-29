import { apiFetch } from "./api";

const questions = "/api/teacher/questions";
const detail = (id, action = "") => `${questions}/${encodeURIComponent(id)}${action && `/${action}`}`;

/** Levels that can hold authored questions, with the tense they belong to. */
export async function getAuthoringLevels() {
  const { tenses } = await apiFetch("/api/tenses");
  const groups = await Promise.all(tenses.map(async (tense) => {
    const { levels } = await apiFetch(`/api/tenses/${encodeURIComponent(tense.id)}/levels`);
    return levels.filter((level) => !level.isBoss && level.order >= 1 && level.order <= 5).sort((a, b) => a.order - b.order)
      .map((level) => ({ ...level, tense: { id: tense.id, name: tense.name } }));
  }));
  return groups.flat();
}

export function listTeacherQuestions(filters = {}) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== undefined && value !== null && value !== ""));
  return apiFetch(query.size ? `${questions}?${query}` : questions);
}

export const listTopics = () => apiFetch(`${questions}/topics`);
export const getTeacherQuestion = (id) => apiFetch(detail(id));
export const createTeacherQuestion = (levelId, question, supersedesId) => apiFetch(questions, { method: "POST", body: { levelId, question, supersedesId } });
export const editTeacherQuestion = (id, version, question) => apiFetch(detail(id), { method: "PUT", body: { version, question } });

const act = (path) => (id, version, reason) => apiFetch(path(id), { method: "POST", body: reason ? { version, reason } : { version } });
const admin = (action) => (id) => `/api/admin/questions/${encodeURIComponent(id)}/${action}`;
/** The teacher's own bank: ready for assignments, no approval needed. */
export const publishOwnQuestion = act((id) => detail(id, "publish"));
export const retireOwnQuestion = act((id) => detail(id, "archive"));
/** The shared Levels: an administrator decides. */
export const submitTeacherQuestion = act((id) => detail(id, "submit"));
export const publishTeacherQuestion = act(admin("publish"));
export const rejectTeacherQuestion = act(admin("reject"));
export const archiveTeacherQuestion = act(admin("archive"));

const SHORTAGE = "Change would leave the reviewed question bank below its requirements.";
export function questionActionError(error) {
  const issues = Array.isArray(error?.data?.issues) ? error.data.issues : [];
  if (error?.message === SHORTAGE) return { refresh: false, issues, message: "Không thể thực hiện vì ngân hàng câu hỏi của Level sẽ không còn đủ số câu hoặc độ khó theo yêu cầu." };
  // Server messages for teachers are Vietnamese; older admin messages are not shown as they are.
  const own = error?.message && !/^[\x20-\x7e]*$/.test(error.message) ? error.message : null;
  const messages = {
    0: "Không thể kết nối. Nội dung đang nhập vẫn được giữ, bạn có thể thử lại.",
    400: "Dữ liệu chưa hợp lệ. Hãy kiểm tra các mục được đánh dấu.",
    401: "Phiên đã hết hạn. Hãy đăng nhập lại.",
    403: "Bạn không có quyền thực hiện thao tác này.",
    404: "Không tìm thấy câu hỏi này trong ngân hàng của bạn.",
    409: "Câu hỏi đã thay đổi trên máy chủ.",
    413: "Nội dung gửi lên vượt quá giới hạn.",
    422: "Câu hỏi chưa hoàn chỉnh. Hãy xem các mục được đánh dấu.",
  };
  return { refresh: error?.status === 409, issues, message: ([409, 422].includes(error?.status) && own) || messages[error?.status] || "Không thể hoàn tất thao tác. Hãy thử lại." };
}
