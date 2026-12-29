import test from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { fileURLToPath } from "node:url";

async function loadApi() {
  const bundle = buildSync({ entryPoints: [fileURLToPath(new URL("./api.js", import.meta.url))], bundle: true, write: false,
    format: "esm", define: { "import.meta.env": "{}" } });
  return import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64"));
}

test("only a 401 outside the credential endpoints counts as session expiry", async () => {
  const api = await loadApi();
  assert.equal(api.isSessionExpiry(401, "/api/dashboard"), true);
  assert.equal(api.isSessionExpiry(401, "/todos"), true);
  assert.equal(api.isSessionExpiry(401, "/auth/me"), true);
  assert.equal(api.isSessionExpiry(401, "/auth/login"), false);
  assert.equal(api.isSessionExpiry(401, "/auth/register"), false);
  assert.equal(api.isSessionExpiry(401, "/auth/google"), false);
  assert.equal(api.isSessionExpiry(403, "/api/dashboard"), false);
});

test("apiFetch broadcasts session expiry once per 401 and never for a wrong password", async () => {
  const api = await loadApi();
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  const events = [];
  globalThis.window = new EventTarget();
  globalThis.window.addEventListener(api.UNAUTHORIZED_EVENT, (event) => events.push(event.detail.path));
  try {
    globalThis.fetch = async () => ({ ok: false, status: 401, json: async () => ({ message: "Token expired." }) });
    await assert.rejects(api.apiFetch("/api/dashboard"), (error) => error.status === 401);
    assert.deepEqual(events, ["/api/dashboard"]);

    globalThis.fetch = async () => ({ ok: false, status: 401, json: async () => ({ code: "INVALID_CREDENTIALS", message: "Invalid credentials." }) });
    await assert.rejects(api.apiFetch("/auth/login", { method: "POST", body: {} }), (error) => error.code === "INVALID_CREDENTIALS");
    assert.deepEqual(events, ["/api/dashboard"], "a wrong password must not log the user out");
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.window = originalWindow;
  }
});

test("auth error codes map to Vietnamese messages", async () => {
  const api = await loadApi();
  assert.equal(api.getErrorMessage({ status: 401, code: "INVALID_CREDENTIALS", message: "Invalid credentials." }), "Email hoặc mật khẩu không đúng.");
  assert.match(api.getErrorMessage({ status: 409, code: "EMAIL_TAKEN", message: "Email already registered." }), /đã được đăng ký/);
  assert.match(api.getErrorMessage({ status: 429, code: "TOO_MANY_REQUESTS", message: "Too many attempts." }), /quá nhiều lần/);
  assert.match(api.getErrorMessage({ status: 503, code: "DATABASE_UNAVAILABLE", message: "Database is unavailable." }), /cơ sở dữ liệu/);
});
