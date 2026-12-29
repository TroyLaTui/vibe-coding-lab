/* ============================================================
   API core — gọi backend Express (fullstack-todo-app-jwt-authentication).
   - Auth qua httpOnly cookie `token`: mọi fetch đều
     credentials: 'include'. KHÔNG lưu token/user vào
     localStorage/state.
   - CORS backend: cors({ origin: true, credentials: true }) ✓
   - Mount thật (src/app.ts backend): /auth, /todos, /api/levels
   ============================================================ */

/** Mặc định trỏ đúng PORT backend (không để rỗng chạy mock nữa). */
// Production always uses the deployed origin; never bake a local .env URL in.
export const API_BASE = import.meta.env.PROD ? "" : (import.meta.env.VITE_API_URL ?? "http://localhost:4000");

/** Fired on window when an authenticated call gets 401 (session expired or revoked). */
export const UNAUTHORIZED_EVENT = "auth:unauthorized";

// A 401 from these means "wrong credentials", not "your session ended".
const CREDENTIAL_PATHS = /^\/auth\/(login|register|google)(\/|\?|$)/;

/** True when a 401 on `path` means the current session is no longer valid. */
export function isSessionExpiry(status, path) {
  return status === 401 && !CREDENTIAL_PATHS.test(path);
}

export function toApiError(status, message, errors) {
  return { status, message, errors };
}

/**
 * Map ApiError → thông điệp tiếng Việt thân thiện.
 * Shape lỗi backend: 400 zod → { message: 'Validation error.', errors: fieldErrors },
 * 401 requireAuth → { message: 'Unauthorized.' | 'Token expired.' | 'Invalid token.' }
 * 401/409 auth → { code: 'INVALID_CREDENTIALS' | 'EMAIL_TAKEN' | 'GOOGLE_AUTH_FAILED', message }
 * 429 rate limit → { code: 'TOO_MANY_REQUESTS', message }
 * @param {unknown} error
 */
export function getErrorMessage(error) {
  const err = /** @type {import('../types/index').ApiError | null | undefined} */ (error);

  if (err?.code === "INVALID_CREDENTIALS") return "Email hoặc mật khẩu không đúng.";
  if (err?.code === "EMAIL_TAKEN") return "Email này đã được đăng ký. Hãy đăng nhập hoặc dùng email khác.";
  if (err?.code === "GOOGLE_AUTH_FAILED") return "Đăng nhập Google không thành công. Hãy thử lại.";
  if (err?.status === 429) return "Bạn thử quá nhiều lần. Hãy đợi khoảng 15 phút rồi thử lại.";
  if (err?.status === 0) {
    return "Chưa thể kết nối. Hãy kiểm tra mạng và thử lại nhé.";
  }
  if (err?.status === 400) {
    const firstField = err.errors ? Object.values(err.errors)[0] : undefined;
    return firstField?.[0] ?? err.message ?? "Dữ liệu không hợp lệ.";
  }
  if (err?.status === 401) {
    if (err.message === "Token expired.") return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
    return err.message === "Unauthorized." || err.message === "Invalid token."
      ? "Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại."
      : err.message || "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  }
  if (err?.status === 403) return err.message || "Bạn không có quyền thực hiện thao tác này.";
  if (err?.status === 404) return err.message || "Không tìm thấy tài nguyên yêu cầu.";
  if (err?.code === "DATABASE_UNAVAILABLE") return "Máy chủ chưa kết nối được cơ sở dữ liệu. Hãy thử lại sau ít phút.";
  if (err?.status === 500) return "Máy chủ gặp lỗi khi xử lý yêu cầu. Hãy thử lại sau nhé.";

  return err?.message || "Đã có lỗi xảy ra với yêu cầu của bạn.";
}

/**
 * Fetch chuẩn của toàn app:
 * - credentials: 'include' → gửi/nhận cookie httpOnly `token`
 * - 2xx → trả JSON đã parse; !ok → ném ApiError đúng shape backend
 * - Lỗi mạng (backend chưa chạy) → ApiError status 0
 * @template T
 * @param {string} path
 * @param {{ method?: "GET"|"POST"|"PUT"|"PATCH"|"DELETE", body?: unknown, keepalive?: boolean }} [options]
 * @returns {Promise<T>}
 */
export async function apiFetch(path, options = {}) {
  const { method = "GET", body, keepalive = false } = options;

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: "include",
      // Lets a last save finish after the tab is closed.
      ...(keepalive ? { keepalive } : {}),
      headers: { Accept: "application/json", ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    // ERR_CONNECTION_REFUSED / offline — backend chưa chạy
    throw toApiError(0, "Không thể kết nối tới máy chủ.");
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const error = toApiError(res.status, data.message ?? "Request failed", data.errors);
    if (typeof data.code === "string") error.code = data.code;
    // Field messages and the current server copy travel with some 4xx replies.
    Object.defineProperty(error, "data", { value: data, enumerable: false });
    if (isSessionExpiry(res.status, path) && typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT, { detail: { path } }));
    }
    throw error;
  }
  return data;
}
