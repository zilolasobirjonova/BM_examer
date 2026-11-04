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

/** Faqat belgilangan savollar (bo'sh qoldirilganlar yuborilmaydi: ular javobsiz qoladi). */
export function buildPayload(questions, answers) {
  const out = [];
  for (const q of questions || []) {
    const a = answers[q.id];
    if (!isAnswered(q, a)) continue;
    out.push(isShortQuestion(q) ? { question_id: q.id, accepted_answers: cleanTexts(a.texts) } : { question_id: q.id, choice_ids: a.choices.slice() });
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
