import { parseApiError } from '../utils/extractApiError';

// Javoblarni avtomatik saqlash "dvigateli" (React'dan mustaqil — alohida testlanadi, hooks/useAutosave.js o'raydi).
//
// Qoidalar:
//  - Har savol uchun so'rovlar KETMA-KET: bitta savolga bir vaqtda faqat bitta so'rov uchadi. Javob kelguncha yangi
//    tanlov bo'lsa, javobdan keyin eng so'nggi qiymat yuboriladi (oxirgi qiymat yutadi). Eski qiymat hech qachon
//    yangisining ustiga yozilmaydi: har yuborishda "hozirgi" qiymat olinadi, javob kelganda esa qayta solishtiriladi.
//  - Optimistik: `answers` darhol yangilanadi; server tasdiqlagani `confirmed` da.
//  - Tarmoq/5xx/429/408/401: backoff bilan qayta urinish (`retryDelays`, oxirgisi takrorlanadi), `connectionProblem` = true.
//  - Doimiy xato (400 invalid_*, too_many_choices): qayta urinilmaydi, savol holati 'error' (keyingi tanlov yangidan urinadi).
//  - Fatal kodlar (time_expired, test_not_active, already_submitted, no_active_attempt, attempt_taken_over): hammasi to'xtaydi, onFatal().
//  - Saqlanmagan javoblar `persist` orqali mahalliy nusxaga yoziladi (sahifa yangilanganda tiklash uchun).

// `attempt_taken_over` — urinish boshqa qurilmaga ko'chirilgan (Bosqich 10b): bu qurilmada hamma narsa to'xtaydi (retry YO'Q).
export const FATAL_CODES = Object.freeze(['time_expired', 'test_not_active', 'already_submitted', 'no_active_attempt', 'attempt_taken_over']);
export const DEFAULT_RETRY_DELAYS = Object.freeze([1000, 2000, 4000, 8000, 15000]);

// Javob qiymati ikki xil: variant id'lari massivi (single/multiple/true_false) yoki YOZILGAN MATN (qisqa javob, string).
// Bo'sh qiymat har ikki holatda ham [] ko'rinishida (javob yo'q). Matn kesilmaydi (foydalanuvchi bo'shliq yozayotgan
// bo'lishi mumkin) — faqat uzunligi cheklanadi; server o'zi tozalaydi.
export const MAX_TEXT_ANSWER = 200;
const isText = (v) => typeof v === 'string';
const normalize = (value) => {
  if (isText(value)) return value.trim() === '' ? [] : value.slice(0, MAX_TEXT_ANSWER);
  return [...new Set((value || []).map(Number))].sort((a, b) => a - b);
};
const same = (a, b) => {
  if (isText(a) || isText(b)) return isText(a) && isText(b) ? a === b : a.length === 0 && b.length === 0;
  return a.length === b.length && a.every((v, i) => v === b[i]);
};

export function classifyError(err) {
  if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError' || err?.name === 'AbortError') return { kind: 'aborted' };
  const parsed = parseApiError(err);
  if (parsed.code && FATAL_CODES.includes(parsed.code)) return { kind: 'fatal', parsed };
  const st = parsed.status;
  if (st == null || st >= 500 || st === 429 || st === 408 || st === 401) return { kind: 'retry', parsed };
  return { kind: 'permanent', parsed };
}

/** Server so'rovi tanasi: matn -> text_answer, massiv -> selected_choices. */
export const answerPayload = (qid, value) =>
  isText(value) ? { question_id: qid, text_answer: value } : { question_id: qid, selected_choices: value };

export default class AutosaveEngine {
  constructor({ saveFn, initialSaved = {}, pending = {}, debounceMs = 300, retryDelays = DEFAULT_RETRY_DELAYS, onFatal, persist } = {}) {
    this.saveFn = saveFn;
    this.onFatal = onFatal;
    this.persist = persist;
    this.debounceMs = debounceMs;
    this.retryDelays = retryDelays;

    this.confirmed = new Map();
    this.desired = new Map();
    for (const [k, ids] of Object.entries(initialSaved || {})) {
      const n = normalize(ids);
      if (n.length) {
        this.confirmed.set(Number(k), n);
        this.desired.set(Number(k), n);
      }
    }
    // Mahalliy (hali serverga yetmagan) javoblar server qiymatidan YANGI hisoblanadi: nusxaga faqat saqlanmagan
    // o'zgarishlar yoziladi va tasdiqlangach o'chiriladi.
    for (const [k, ids] of Object.entries(pending || {})) {
      const n = normalize(ids);
      if (n.length) this.desired.set(Number(k), n);
      else this.desired.delete(Number(k));
    }
    this.dirty = new Set();
    for (const q of new Set([...this.confirmed.keys(), ...this.desired.keys()])) {
      if (!same(this._want(q), this._have(q))) this.dirty.add(q);
    }

    this.inflight = new Map(); // qid -> AbortController
    this.debounceTimers = new Map();
    this.retries = new Map(); // qid -> { n, timer }
    this.status = new Map();
    this.errors = new Map();
    this.fatal = null;
    this.running = false;
    this.closed = false;
    this.listeners = new Set();
    this.snapshot = this._buildSnapshot();
  }

  // ---- ichki yordamchilar
  _want(q) {
    return this.desired.get(q) || [];
  }
  _have(q) {
    return this.confirmed.get(q) || [];
  }
  _buildSnapshot() {
    const statuses = {};
    this.status.forEach((v, k) => {
      statuses[k] = v;
    });
    const errors = {};
    this.errors.forEach((v, k) => {
      errors[k] = v;
    });
    const answers = {};
    this.desired.forEach((v, k) => {
      answers[k] = v;
    });
    return {
      answers,
      statuses,
      errors,
      connectionProblem: this.retries.size > 0,
      unsaved: this.dirty.size,
      fatal: this.fatal,
    };
  }
  _emit() {
    this.snapshot = this._buildSnapshot();
    this.listeners.forEach((fn) => fn());
  }
  _persist() {
    if (!this.persist) return;
    const out = {};
    this.dirty.forEach((q) => {
      out[q] = this._want(q);
    });
    this.persist(out);
  }

  subscribe = (fn) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = () => this.snapshot;

  setHandlers({ saveFn, onFatal, persist } = {}) {
    if (saveFn) this.saveFn = saveFn;
    if (onFatal) this.onFatal = onFatal;
    if (persist) this.persist = persist;
  }

  // ---- hayot sikli
  /** Ishga tushiradi: boshlang'ich saqlanmagan javoblarni (mahalliy nusxadan tiklanganlar) yuboradi. Qayta chaqirilsa xavfsiz. */
  start() {
    if (this.closed) return;
    this.running = true;
    this._persist();
    this.dirty.forEach((q) => this._pump(q));
  }
  /** Vaqtincha to'xtatish (unmount): so'rovlar bekor qilinadi, taymerlar tozalanadi. start() bilan davom ettiriladi. */
  halt() {
    this.running = false;
    this.inflight.forEach((c) => c.abort());
    this.inflight.clear();
    this.debounceTimers.forEach((t) => clearTimeout(t));
    this.debounceTimers.clear();
    this.retries.forEach((r) => clearTimeout(r.timer));
    this.retries.clear();
  }
  /** Doimiy yopish (topshirilgandan keyin): qayta start() ishlamaydi. */
  close() {
    this.closed = true;
    this.halt();
    this._emit();
  }

  // ---- ochiq API
  /** Javobni o'rnatadi. `debounce` — bir nechta tez o'zgarish (checkbox) bitta so'rovga birlashadi. */
  set(qid, ids, { debounce = false } = {}) {
    if (this.closed || this.fatal) return;
    const q = Number(qid);
    const next = normalize(ids);
    if (same(next, this._want(q)) && this.status.get(q) !== 'error') return;
    if (next.length) this.desired.set(q, next);
    else this.desired.delete(q);
    this.errors.delete(q);

    // Yangi qiymat — eski qayta urinish/kutishlar bekor (yangi qiymat yangi backoff bilan boshlanadi).
    const r = this.retries.get(q);
    if (r) {
      clearTimeout(r.timer);
      this.retries.delete(q);
    }
    const t = this.debounceTimers.get(q);
    if (t) {
      clearTimeout(t);
      this.debounceTimers.delete(q);
    }

    if (same(next, this._have(q)) && !this.inflight.has(q)) {
      // Serverdagi qiymatga qaytdi va uchib turgan so'rov yo'q: yuboradigan narsa yo'q.
      this.dirty.delete(q);
      this.status.set(q, 'saved');
    } else {
      this.dirty.add(q);
      this.status.set(q, 'saving');
      // debounce: true -> debounceMs (checkbox); son -> shuncha ms (matn yozish: har harfda so'rov ketmasin)
      const wait = typeof debounce === 'number' ? debounce : this.debounceMs;
      if (debounce && wait > 0) {
        this.debounceTimers.set(
          q,
          setTimeout(() => {
            this.debounceTimers.delete(q);
            this._pump(q);
          }, wait),
        );
      } else {
        this._pump(q);
      }
    }
    this._persist();
    this._emit();
  }

  async _pump(q) {
    if (!this.running || this.closed || this.fatal) return;
    if (this.inflight.has(q) || this.debounceTimers.has(q)) return;
    const prev = this.retries.get(q);
    if (prev) clearTimeout(prev.timer);
    if (!this.dirty.has(q)) return;
    const value = this._want(q);
    const controller = new AbortController();
    this.inflight.set(q, controller);
    // Qayta urinish paytida "Saqlanmadi — qayta uriniladi" holati miltillamaydi (foydalanuvchi muammoni ko'rib tursin).
    if (!prev) this.status.set(q, 'saving');
    this._emit();
    try {
      await this.saveFn(q, value, { signal: controller.signal });
      if (this.inflight.get(q) !== controller) return; // halt/close bo'lgan
      this.inflight.delete(q);
      this.retries.delete(q);
      this.errors.delete(q);
      if (value.length) this.confirmed.set(q, value);
      else this.confirmed.delete(q);
      if (same(this._want(q), this._have(q))) {
        this.dirty.delete(q);
        this.status.set(q, 'saved');
      } else {
        // So'rov paytida qiymat o'zgargan: eng so'nggisini yuboramiz (debounce kutayotgan bo'lsa, o'sha yuboradi).
        this.dirty.add(q);
        this.status.set(q, 'saving');
        this._persist();
        this._emit();
        this._pump(q);
        return;
      }
      this._persist();
      this._emit();
    } catch (err) {
      if (this.inflight.get(q) !== controller) return;
      this.inflight.delete(q);
      const c = classifyError(err);
      if (c.kind === 'aborted') return;
      if (c.kind === 'fatal') {
        this.fatal = { code: c.parsed.code, message: c.parsed.message, status: c.parsed.status };
        this.halt();
        this._emit();
        this.onFatal?.(this.fatal);
        return;
      }
      if (c.kind === 'permanent') {
        this.retries.delete(q);
        this.status.set(q, 'error');
        this.errors.set(q, c.parsed.hint ? `${c.parsed.message} ${c.parsed.hint}` : c.parsed.message);
        this._emit();
        return;
      }
      // tarmoq/5xx: backoff
      const n = (prev?.n || 0) + 1;
      let delay = this.retryDelays[Math.min(n - 1, this.retryDelays.length - 1)];
      if (c.parsed.retryAfter) delay = Math.max(delay, c.parsed.retryAfter * 1000);
      this.status.set(q, 'error');
      this.errors.set(q, 'Saqlanmadi — qayta uriniladi.');
      const timer = setTimeout(() => {
        this._pump(q);
      }, delay);
      this.retries.set(q, { n, timer });
      this._emit();
    }
  }

  /** Aloqa qaytganda (online) yoki qo'lda: kutayotgan qayta urinishlarni DARHOL ishga tushiradi. */
  retryAll() {
    if (!this.running) return;
    [...this.retries.keys()].forEach((q) => {
      const r = this.retries.get(q);
      clearTimeout(r.timer);
      this.retries.delete(q);
      this._pump(q);
    });
    this._emit();
  }

  /**
   * Kutayotgan (debounce) javoblarni darhol yuboradi va ucha turgan so'rovlar tugashini kutadi (`timeoutMs` gacha).
   * @returns {Promise<boolean>} true — hamma narsa serverga saqlangan
   */
  flush({ timeoutMs = 3000 } = {}) {
    this.debounceTimers.forEach((t) => clearTimeout(t));
    this.debounceTimers.clear();
    this.dirty.forEach((q) => {
      if (!this.inflight.has(q)) this._pump(q);
    });
    const done = () => this.inflight.size === 0;
    if (done()) return Promise.resolve(this.dirty.size === 0);
    return new Promise((resolve) => {
      let timer = null;
      let unsub = () => {};
      const finish = () => {
        clearTimeout(timer);
        unsub();
        resolve(this.dirty.size === 0);
      };
      unsub = this.subscribe(() => {
        if (done()) finish();
      });
      timer = setTimeout(finish, timeoutMs);
    });
  }

  /** Hali serverga tasdiqlanmagan javoblar. */
  getPending() {
    return [...this.dirty].map((q) => answerPayload(q, this._want(q)));
  }

  /**
   * Topshirish uchun xavfsizlik to'ri: barcha belgilangan javoblar + hali yuborilmagan "o'chirish"lar.
   * (Server save-answer idempotent; vaqt chegarasidan keyin kelganlarini o'zi e'tiborsiz qoldiradi.)
   */
  getSubmitAnswers() {
    const out = [];
    this.desired.forEach((value, q) => out.push(answerPayload(q, value)));
    this.dirty.forEach((q) => {
      if (!this.desired.has(q)) out.push({ question_id: q, selected_choices: [] });
    });
    return out;
  }
}
