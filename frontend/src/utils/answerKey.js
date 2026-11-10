// "Javoblar kaliti" oynasi uchun toza yordamchilar (React'siz): holat shakli, belgilash qoidalari, so'rov tanasi.
//
// Holat: { [questionId]: { choices: [choiceId], texts: [string] } }.
//  - variantli savol (single | multiple | true_false): `choices` — belgilangan variant id'lari; `texts` ishlatilmaydi.
//  - qisqa javob (short_answer): `texts` — qabul qilinadigan javoblar (kamida bitta kiritish maydoni), `choices` bo'sh.
// Backend qoidalari (answer_key.py) bilan bir xil: single/true_false aynan 1 ta, multiple >= 1, qisqa javob 1..10 ta (<= 200 belgi).

export const MAX_ACCEPTED = 10;
export const MAX_ANSWER_LENGTH = 200;

export const isShortQuestion = (q) => q.question_type === 'short_answer';
export const isMultipleQuestion = (q) => q.question_type === 'multiple';

/** 0 -> 'A', 1 -> 'B' ... (variant harfi, OMR titul kabi). */
export const choiceLetter = (index) => String.fromCharCode(65 + index);

/** 'a'/'B' -> variant indeksi (0 dan), harf emas bo'lsa -1. */
export function letterToIndex(key) {
  if (typeof key !== 'string' || key.length !== 1) return -1;
  const code = key.toUpperCase().charCodeAt(0) - 65;
  return code >= 0 && code < 26 ? code : -1;
}

const cleanTexts = (texts) => (texts || []).map((t) => String(t ?? '').trim()).filter(Boolean);

/** Serverdagi savollardan boshlang'ich holat (allaqachon belgilangan javoblar saqlanadi). */
export function initialAnswers(questions) {
  const out = {};
  for (const q of questions || []) {
    if (isShortQuestion(q)) {
      const texts = (q.accepted_answers || []).slice(0, MAX_ACCEPTED);
      out[q.id] = { choices: [], texts: texts.length ? texts : [''] };
    } else {
      out[q.id] = { choices: (q.choices || []).filter((c) => c.is_correct).map((c) => c.id), texts: [] };
    }
  }
  return out;
}

export function isAnswered(question, answer) {
  if (!answer) return false;
  return isShortQuestion(question) ? cleanTexts(answer.texts).length > 0 : answer.choices.length > 0;
}

export function countAnswered(questions, answers) {
  return (questions || []).reduce((n, q) => n + (isAnswered(q, answers[q.id]) ? 1 : 0), 0);
}

/**
 * Variantni bosish: single/true_false — shu variantni tanlaydi (qayta bosish belgini olib tashlaydi, OMR kabi);
 * multiple — qo'shadi/olib tashlaydi. Yangi holat qaytadi (o'zgarmasa — o'sha obyekt).
 */
export function toggleChoice(question, answer, choiceId) {
  const has = answer.choices.includes(choiceId);
  let choices;
  if (isMultipleQuestion(question)) choices = has ? answer.choices.filter((id) => id !== choiceId) : [...answer.choices, choiceId];
  else choices = has ? [] : [choiceId];
  return { ...answer, choices };
}

export function setText(answer, index, value) {
  const texts = answer.texts.slice();
  texts[index] = String(value).slice(0, MAX_ANSWER_LENGTH);
  return { ...answer, texts };
}

export function addText(answer) {
  return answer.texts.length >= MAX_ACCEPTED ? answer : { ...answer, texts: [...answer.texts, ''] };
}

export function removeText(answer, index) {
  const texts = answer.texts.filter((_, i) => i !== index);
  return { ...answer, texts: texts.length ? texts : [''] };
}

// ---- Ballar (backend: Decimal 0.1..100, <= 2 kasr belgi). Hisob-kitob butun "yuzdan bir" birliklarda (float xatosiz). ----
export const POINTS_MIN = 0.1;
export const POINTS_MAX = 100;
/** Olimpiada (50 ballik) oldindan to'ldirilgan oraliqlar: 1-10 -> 1.2, 11-20 -> 1.8, 21-oxirigacha -> 2. */
export const DEFAULT_RANGES = [
  { from: '1', to: '10', points: '1.2' },
  { from: '11', to: '20', points: '1.8' },
  { from: '21', to: '', points: '2' },
];

/** "1,2" | "1.2" | 2 -> butun yuzdan birlar (120) yoki null (noto'g'ri: 0.1..100, <= 2 kasr). */
export function parsePointsCents(value) {
  const raw = String(value ?? '').trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(raw)) return null;
  const cents = Math.round(Number(raw) * 100);
  return cents >= Math.round(POINTS_MIN * 100) && cents <= POINTS_MAX * 100 ? cents : null;
}

/** 120 -> "1.2", 200 -> "2" (ortiqcha nollarsiz). */
export const formatCents = (cents) => String(cents / 100);

/** Serverdagi savol balli matni ("1.2" shaklida); balli yo'q bo'lsa "1". */
export const pointsText = (q) => {
  const cents = parsePointsCents(q?.points ?? 1);
  return cents == null ? '1' : formatCents(cents);
};

export function initialPoints(questions) {
  const out = {};
  for (const q of questions || []) out[q.id] = pointsText(q);
  return out;
}

const sameCents = (a, b) => parsePointsCents(a) === parsePointsCents(b) && parsePointsCents(a) != null;

/** Jami ball (yuzdan birlarda hisoblanadi); noto'g'ri qiymatli savollar hisobga olinmaydi, `invalid` — ularning soni. */
export function totalPoints(questions, points) {
  let cents = 0;
  let invalid = 0;
  for (const q of questions || []) {
    const c = parsePointsCents(points[q.id]);
    if (c == null) invalid += 1;
    else cents += c;
  }
  return { total: cents / 100, invalid };
}

/** O'zgargan (initial dan farqli) yoki noto'g'ri ball bor-yo'qligi. */
export function isPointsDirty(initial, current) {
  return Object.keys(current).some((id) => !sameCents(initial[id], current[id]));
}

/**
 * "Ball taqsimoti" oraliqlarini savollarga qo'llaydi: ranges = [{from, to, points}] (matn; to bo'sh = oxirigacha).
 * Qaytaradi: { points: {id: "1.2"}, error: "" | 'range' | 'points' }. Xato bo'lsa hech narsa o'zgarmaydi (points = joriy).
 */
export function applyRanges(questions, current, ranges) {
  const next = { ...current };
  const n = (questions || []).length;
  for (const r of ranges) {
    const from = Number.parseInt(r.from, 10);
    const to = String(r.to).trim() === '' ? n : Number.parseInt(r.to, 10);
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from) return { points: current, error: 'range' };
    const cents = parsePointsCents(r.points);
    if (cents == null) return { points: current, error: 'points' };
    for (let pos = from; pos <= Math.min(to, n); pos += 1) next[questions[pos - 1].id] = formatCents(cents);
  }
  return { points: next, error: '' };
}

/**
 * Saqlash tanasi. Belgilangan savollar javobi bilan yuboriladi (bo'sh qoldirilganlar javobsiz qoladi); ball — faqat o'zgargan
 * bo'lsa (`points` + `initialPts` berilganda). Ball o'zgargan, lekin javobsiz savol -> faqat {question_id, points}.
 */
export function buildPayload(questions, answers, points, initialPts) {
  const out = [];
  for (const q of questions || []) {
    const a = answers[q.id];
    const changed = points && initialPts && !sameCents(initialPts[q.id], points[q.id]);
    const pts = changed ? { points: parsePointsCents(points[q.id]) / 100 } : {};
    if (!isAnswered(q, a)) {
      if (changed) out.push({ question_id: q.id, ...pts });
      continue;
    }
    out.push(
      isShortQuestion(q)
        ? { question_id: q.id, accepted_answers: cleanTexts(a.texts), ...pts }
        : { question_id: q.id, choice_ids: a.choices.slice(), ...pts },
    );
  }
  return out;
}

const sameList = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

/** Hozirgi holat boshlang'ichdan farq qiladimi (saqlanmagan o'zgarish bor-yo'qligi). */
export function isDirty(initial, current) {
  const ids = new Set([...Object.keys(initial), ...Object.keys(current)]);
  for (const id of ids) {
    const a = initial[id];
    const b = current[id];
    if (!a || !b) return true;
    if (!sameList([...a.choices].sort(), [...b.choices].sort())) return true;
    if (!sameList(cleanTexts(a.texts), cleanTexts(b.texts))) return true;
  }
  return false;
}

/** Keyingi javobsiz savol indeksi (fromIndex dan KEYIN, oxiriga yetsa boshidan aylanadi); yo'q bo'lsa -1. */
export function nextUnansweredIndex(questions, answers, fromIndex = -1) {
  const n = (questions || []).length;
  for (let step = 1; step <= n; step += 1) {
    const i = (fromIndex + step + n) % n;
    if (!isAnswered(questions[i], answers[questions[i].id])) return i;
  }
  return -1;
}

/** Backend 400 `answer_key_errors` -> { [questionId]: "xato matni" } (umumiy xatolar `null` kalitida emas, alohida qaytadi). */
export function mapServerErrors(data) {
  const byQuestion = {};
  let general = '';
  const rows = Array.isArray(data?.errors) ? data.errors : [];
  for (const row of rows) {
    const msg = (row.errors || []).join(' ');
    if (row.question_id == null) general = general ? `${general} ${msg}` : msg;
    else byQuestion[row.question_id] = msg;
  }
  return { byQuestion, general };
}
