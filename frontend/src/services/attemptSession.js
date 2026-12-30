import { hasAnswer, isComplete, sameAnswer } from "../components/quiz/answerState";
import * as attemptApi from "./attemptService";
import { createOutbox } from "./answerOutbox";

/* ============================================================
   AttemptSession — client side of one attempt.
   - one save at a time per question, newest answer last;
   - every save carries a revision, so a late reply or another tab
     cannot silently replace a newer answer;
   - time comes from the server and only advances with a monotonic
     clock: changing the device clock does nothing.
   It has no React or DOM in it and is tested with plain Node.
   ============================================================ */

const RETRY_DELAYS = [2000, 4000, 8000, 15000];
const transient = (error) => !error?.status || error.status >= 500 || error.status === 429 || error.status === 408;
const monotonic = () => globalThis.performance.now();

export class AttemptSession {
  #kind; #api; #outbox; #delay; #mono; #entries = new Map(); #listeners = new Set();
  #clock; #snapshot; #notice = ""; #phase = "active"; #submitting = null; #expiring = null; #storageOk = true; #closed = false;

  constructor({ attempt, kind = attempt.kind, userId, api = attemptApi, storage, delay = 500, mono = monotonic, legacyDraft = null }) {
    this.#kind = kind;
    this.#api = api;
    this.#delay = delay;
    this.#mono = mono;
    this.#outbox = createOutbox(userId, kind, attempt.id, storage);
    this.#setClock(attempt.serverNow);
    this.#load(attempt, legacyDraft);
    this.#publish();
  }

  subscribe = (listener) => { this.#listeners.add(listener); return () => this.#listeners.delete(listener); };
  getSnapshot = () => this.#snapshot;

  // ---- time -----------------------------------------------------------------
  #setClock(serverNow) {
    const server = Date.parse(serverNow);
    if (Number.isFinite(server)) this.#clock = { server, at: this.#mono() };
  }
  serverTime() { return this.#clock.server + (this.#mono() - this.#clock.at); }
  /** Milliseconds left, or null without a time limit. */
  remaining() {
    const { deadlineAt } = this.#snapshot.attempt;
    return deadlineAt ? Math.max(0, Date.parse(deadlineAt) - this.serverTime()) : null;
  }

  // ---- state ----------------------------------------------------------------
  #attempt;
  #load(attempt, legacyDraft) {
    this.#attempt = attempt;
    if (attempt.status !== "ACTIVE") this.#phase = "ended";
    const pending = this.#outbox.read();
    for (const question of attempt.questions) {
      const entry = this.#entry(question);
      this.#entries.set(question.id, entry);
      if (attempt.status !== "ACTIVE" || question.confirmed) continue;
      const item = pending.get(question.id);
      // Same content already arrived, or the server has moved on since: keep the server copy.
      const mine = item && (item.base === question.revision ||
        (item.sent && sameAnswer(item.sent.answer, question.answer) && item.sent.flagged === question.flagged));
      if (item && mine && !(sameAnswer(item.answer, question.answer) && item.flagged === question.flagged)) {
        Object.assign(entry, { answer: item.answer, flagged: item.flagged });
        this.#touch(question.id, 0);
      } else if (item) this.#outbox.remove(question.id);
      else if (legacyDraft && question.answer === null && question.revision === 0) {
        const draft = legacyDraft(question);
        if (draft !== null && draft !== undefined) { entry.answer = draft; this.#touch(question.id, 0); }
      }
    }
    if (attempt.status !== "ACTIVE") this.#outbox.clear();
  }

  #entry(question) {
    return { question, answer: question.answer, flagged: question.flagged, revision: question.revision, change: 0, dirty: false,
      state: question.answer !== null || question.confirmed ? "saved" : "idle", error: "", timer: null, retries: 0, pushing: null, sent: null };
  }

  #publish() {
    const entries = [...this.#entries.values()].map((entry) => ({
      ...entry.question, answer: entry.answer, flagged: entry.flagged, state: entry.state, error: entry.error,
      confirming: entry.state === "confirming", unsynced: entry.dirty,
    }));
    this.#snapshot = { attempt: this.#attempt, questions: entries, phase: this.#phase, notice: this.#notice,
      storageOk: this.#storageOk, unsynced: entries.filter((entry) => entry.unsynced).length };
    this.#listeners.forEach((listener) => listener());
  }

  #update(id, change) { Object.assign(this.#entries.get(id), change); this.#publish(); }
  dismissNotice = () => { this.#notice = ""; this.#publish(); };

  #editable(entry) { return this.#phase === "active" && !entry.question.confirmed && entry.state !== "confirming"; }

  setAnswer(id, answer) {
    const entry = this.#entries.get(id);
    if (!entry || !this.#editable(entry) || sameAnswer(entry.answer, answer)) return false;
    entry.answer = answer;
    this.#touch(id);
    this.#publish();
    return true;
  }

  setFlag(id, flagged) {
    const entry = this.#entries.get(id);
    if (!entry || this.#phase !== "active" || entry.flagged === flagged) return;
    entry.flagged = flagged;
    this.#touch(id, 0);
    this.#publish();
  }

  #touch(id, delay = this.#delay) {
    const entry = this.#entries.get(id);
    entry.change += 1;
    Object.assign(entry, { dirty: true, error: "", retries: 0, state: entry.state === "confirming" ? entry.state : "unsaved" });
    this.#remember(id);
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => void this.#push(id), delay);
  }

  #remember(id) {
    const { answer, flagged, revision, sent } = this.#entries.get(id);
    this.#storageOk = this.#outbox.write(id, { answer, flagged, base: revision, sent });
  }

  // ---- saving ---------------------------------------------------------------
  #push(id) {
    const entry = this.#entries.get(id);
    clearTimeout(entry.timer);
    entry.pushing ??= this.#save(id, entry).finally(() => { entry.pushing = null; });
    return entry.pushing;
  }

  async #save(id, entry) {
    while (entry.dirty && this.#phase !== "ended" && !this.#closed) {
      const { change } = entry;
      const sent = { answer: entry.answer, flagged: entry.flagged };
      entry.sent = sent;
      this.#remember(id);
      if (entry.state !== "confirming") this.#update(id, { state: "saving" });
      try {
        const reply = await this.#api.saveDraft(this.#kind, this.#attempt.id, { questionId: id, revision: entry.revision + 1, ...sent });
        this.#setClock(reply.serverNow);
        entry.revision = Math.max(entry.revision, reply.revision);
        entry.retries = 0;
        if (entry.change !== change) { this.#remember(id); continue; }
        entry.dirty = false;
        this.#outbox.remove(id);
        this.#update(id, { state: entry.state === "confirming" ? entry.state : "saved", error: "" });
      } catch (error) {
        if (this.#handled(error, entry, sent)) continue;
        if (entry.state !== "confirming") this.#update(id, { state: "error", error: error?.message ?? "" });
        if (transient(error)) {
          const wait = RETRY_DELAYS[Math.min(entry.retries++, RETRY_DELAYS.length - 1)];
          if (!this.#closed) entry.timer = setTimeout(() => void this.#push(id), wait);
        }
        return;
      }
    }
  }

  /** True when the reply settled the question and the save loop may look again. */
  #handled(error, entry, sent = null) {
    const data = error?.data ?? {};
    if (error?.status !== 409) return false;
    this.#setClock(data.serverNow);
    if (error.code === "ATTEMPT_ENDED" && data.attempt) { this.#adopt(data.attempt, data.message); return true; }
    if (!data.question || !["DRAFT_STALE", "ANSWER_LOCKED"].includes(error.code)) return false;
    const server = data.question;
    const ours = sent && error.code === "DRAFT_STALE" && sameAnswer(server.answer, sent.answer) && server.flagged === sent.flagged;
    entry.revision = server.revision;
    // Our earlier request did arrive, only its reply was lost.
    if (ours && !(sameAnswer(entry.answer, sent.answer) && entry.flagged === sent.flagged)) return true;
    if (!ours) this.#notice = `Câu ${server.position} đã được sửa ở tab khác. Đang hiện bản mới nhất.`;
    this.#take(entry, server);
    this.#publish();
    return true;
  }

  #take(entry, question) {
    clearTimeout(entry.timer);
    Object.assign(entry, { question, answer: question.answer, flagged: question.flagged, revision: question.revision, dirty: false,
      state: question.answer !== null || question.confirmed ? "saved" : "idle", error: "", retries: 0 });
    this.#outbox.remove(question.id);
  }

  /** Sends everything still waiting now. Resolves true when nothing is left unsent. */
  async flush() {
    await Promise.all([...this.#entries].filter(([, entry]) => entry.dirty).map(([id]) => this.#push(id)));
    return ![...this.#entries.values()].some((entry) => entry.dirty);
  }

  /** The page may disappear: do not wait for a running request before sending the newest answer. */
  flushOnLeave() {
    if (this.#phase !== "active") return;
    for (const [id, entry] of this.#entries) {
      if (!entry.dirty) continue;
      const sent = { answer: entry.answer, flagged: entry.flagged };
      entry.sent = sent;
      this.#remember(id);
      this.#api.saveDraft(this.#kind, this.#attempt.id, { questionId: id, revision: entry.revision + (entry.pushing ? 2 : 1), ...sent }, true)
        .then(() => { if (!entry.pushing) void this.resync(); }, () => { /* The outbox keeps it for the next visit. */ });
    }
  }

  // ---- practice -------------------------------------------------------------
  /** Practice only. The question locks after the server has accepted the answer, never before. */
  async confirm(id) {
    const entry = this.#entries.get(id);
    if (!entry || !this.#editable(entry) || !isComplete(entry.question, entry.answer)) return false;
    clearTimeout(entry.timer);
    this.#update(id, { state: "confirming", error: "" });
    if (entry.pushing) await entry.pushing;
    if (this.#phase !== "active" || entry.question.confirmed) return false;
    try {
      const reply = await this.#api.confirmAnswer(this.#kind, this.#attempt.id, { questionId: id, answer: entry.answer });
      this.#setClock(reply.serverNow);
      const flagged = entry.flagged;
      this.#take(entry, { ...reply.question, revision: Math.max(entry.revision, reply.question.revision) });
      if (entry.flagged !== flagged) { entry.flagged = flagged; this.#touch(id, 0); }
      this.#publish();
      return true;
    } catch (error) {
      if (!this.#handled(error, entry)) {
        this.#update(id, { state: "confirm-error", error: error?.message ?? "" });
        if (entry.dirty) entry.timer = setTimeout(() => void this.#push(id), RETRY_DELAYS[0]);
      }
      return false;
    }
  }

  // ---- ending ---------------------------------------------------------------
  #adopt(attempt, message = "") {
    this.#phase = "ended";
    this.#attempt = attempt;
    this.#notice = message;
    this.#setClock(attempt.serverNow);
    for (const entry of this.#entries.values()) clearTimeout(entry.timer);
    this.#entries = new Map(attempt.questions.map((question) => [question.id, this.#entry(question)]));
    this.#outbox.clear();
    this.#publish();
  }

  /** Repeated clicks share one request; the server also grades and rewards only once. */
  submit() {
    this.#submitting ??= this.#submit().finally(() => { this.#submitting = null; });
    return this.#submitting;
  }

  async #submit() {
    if (this.#phase === "ended") return this.#attempt;
    if (!await this.flush() && this.#phase !== "ended") {
      throw Object.assign(new Error("Còn câu chưa lưu được. Hãy kiểm tra mạng rồi thử lại."), { code: "UNSYNCED", status: 0 });
    }
    if (this.#phase === "ended") return this.#attempt;
    const active = this.#phase;
    this.#phase = "submitting";
    this.#publish();
    try {
      this.#adopt(await this.#api.submitAttempt(this.#kind, this.#attempt.id));
      return this.#attempt;
    } catch (error) {
      if (error?.code === "ATTEMPT_ENDED" && error.data?.attempt) { this.#adopt(error.data.attempt, error.data.message); return this.#attempt; }
      this.#phase = active;
      this.#publish();
      throw error;
    }
  }

  /** Time is over: lock the answers and wait for the server's result, however long the network is away. */
  expire() {
    if (this.#phase === "ended" || this.#closed) return Promise.resolve(this.#attempt);
    this.#expiring ??= (async () => {
      this.#phase = "expired";
      this.#publish();
      for (let round = 0; !this.#closed && this.#phase !== "ended"; round++) {
        try {
          const attempt = await this.#api.fetchAttempt(this.#kind, this.#attempt.id);
          if (attempt.status !== "ACTIVE") { this.#adopt(attempt); break; }
          this.#setClock(attempt.serverNow);
        } catch { /* Offline: the server has already closed the attempt; keep asking. */ }
        await new Promise((resolve) => { setTimeout(resolve, Math.min(1000 * 2 ** round, 10000)); });
      }
      return this.#attempt;
    })().finally(() => { this.#expiring = null; });
    return this.#expiring;
  }

  /** After a reload, a return to the tab or a reconnect. Never overwrites something newer typed here. */
  async resync() {
    if (this.#phase !== "active" || this.#closed) return;
    const before = new Map([...this.#entries].map(([id, entry]) => [id, entry.change]));
    let attempt;
    try { attempt = await this.#api.fetchAttempt(this.#kind, this.#attempt.id); } catch { return; }
    if (this.#phase !== "active" || this.#closed) return;
    this.#setClock(attempt.serverNow);
    if (attempt.status !== "ACTIVE") { this.#adopt(attempt); return; }
    for (const question of attempt.questions) {
      const entry = this.#entries.get(question.id);
      if (!entry || entry.pushing || entry.state === "confirming" || entry.change !== before.get(question.id)) continue;
      const landed = entry.dirty && sameAnswer(question.answer, entry.answer) && question.flagged === entry.flagged;
      if (question.confirmed || landed || (!entry.dirty && question.revision >= entry.revision)) this.#take(entry, question);
    }
    this.#attempt = { ...this.#attempt, deadlineAt: attempt.deadlineAt, violations: attempt.violations };
    this.#publish();
    void this.flush();
  }

  /** Reports leaving the screen. The server may answer by submitting the attempt. */
  async recordFocus(event) {
    // The length of the last absence is still worth sending after it closed the attempt.
    if (this.#phase !== "active" && event.awayMs === undefined) return;
    // Answers typed just before leaving must be in before the server can close the attempt.
    if (this.#phase === "active" && [...this.#entries.values()].some((entry) => entry.dirty)) await this.flush();
    let reply;
    try { reply = await this.#api.recordFocus(this.#kind, this.#attempt.id, event); } catch { return; }
    if (this.#closed || this.#phase === "ended") return;
    if (reply?.attempt) { this.#adopt(reply.attempt); return; }
    if (reply?.violations === undefined) return;
    this.#attempt = { ...this.#attempt, violations: reply.violations };
    this.#publish();
  }

  close() {
    this.flushOnLeave();
    this.#closed = true;
    for (const entry of this.#entries.values()) clearTimeout(entry.timer);
  }
}

export const isAnswered = (question) => question.confirmed || hasAnswer(question.answer);
