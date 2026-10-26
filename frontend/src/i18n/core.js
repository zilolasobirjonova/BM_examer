// i18n yadrosi (tashqi kutubxonasiz). Hujjat: frontend/README.md "Bosqich 16a".
//
// Qaror: HOLAT MODUL DARAJASIDA (singleton). Sabab: tarjima faqat React komponentlarida emas, balki `utils/*`
// (extractApiError, formatDate, ...) va toast chaqiriqlarida ham kerak. Komponentlar `useT()/useI18n()` orqali til o'zgarganda
// qayta renderlanadi (I18nProvider useSyncExternalStore bilan), `utils` esa `translate()` ni to'g'ridan-to'g'ri chaqiradi.
//
// Lug'at: `locales/<til>/<namespace>.js` (ichma-ich obyekt) -> yassi kalit "namespace.yo'l.nomi". Til paketi (uz/ru/en)
// alohida chunk sifatida dinamik yuklanadi (boshlang'ich entry kichik qoladi). Fallback: tanlangan til -> uz -> kalit nomi.
//
// Ko'plik: `kalit_one`, `kalit_few`, `kalit_many`, `kalit_other` (Intl.PluralRules toifalari); t('kalit', { count: n }).
// Interpolatsiya: matnda {nom} -> params.nom.

export const LANGS = Object.freeze(['uz', 'ru', 'en']);
export const DEFAULT_LANG = 'uz';
export const STORAGE_KEY = 'bm_lang';
// Har tilning O'Z nomi (til tanlagichda): foydalanuvchi o'zi bilmagan tilda ham o'z tilini topadi.
export const LANG_NAMES = Object.freeze({ uz: "O'zbekcha", ru: 'Русский', en: 'English' });
// Intl uchun mahalliy belgilar (sana/son formatlash).
export const INTL_LOCALES = Object.freeze({ uz: 'uz-UZ', ru: 'ru-RU', en: 'en-GB' });
// Ko'plik toifalari (parite testi uchun): uz/en — one/other; ru — one/few/many/other.
export const PLURAL_FORMS = Object.freeze({ uz: ['one', 'other'], en: ['one', 'other'], ru: ['one', 'few', 'many', 'other'] });

const loaders = {
  uz: () => import('./locales/uz/index.js'),
  ru: () => import('./locales/ru/index.js'),
  en: () => import('./locales/en/index.js'),
};

const dictionaries = {}; // til -> yassi { 'ns.kalit': 'matn' }
const pluralRules = {};
const warned = new Set();
const listeners = new Set();
let current = DEFAULT_LANG;

export function isSupported(lang) {
  return typeof lang === 'string' && LANGS.includes(lang);
}

/** Ichma-ich obyektni yassi kalitlarga ({a:{b:'x'}} -> {'a.b':'x'}). */
export function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') flatten(v, key, out);
    else out[key] = String(v);
  }
  return out;
}

/** Til paketini (modullar obyekti: { common: {...}, ... }) ro'yxatdan o'tkazadi. Testlar va yuklagich ishlatadi. */
export function registerDictionary(lang, namespaces) {
  dictionaries[lang] = flatten(namespaces);
}

export function hasDictionary(lang) {
  return Boolean(dictionaries[lang]);
}

export async function loadLanguage(lang) {
  const target = isSupported(lang) ? lang : DEFAULT_LANG;
  const wanted = target === DEFAULT_LANG ? [DEFAULT_LANG] : [DEFAULT_LANG, target];
  await Promise.all(
    wanted.map(async (l) => {
      if (dictionaries[l]) return;
      const mod = await loaders[l]();
      registerDictionary(l, mod.default);
    }),
  );
  return target;
}

function readStored() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStored(lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* storage mavjud emas (private rejim va h.k.) — tanlov faqat shu sessiyada */
  }
}

/** "uz-UZ" / "ru" / "en-GB" -> 'uz' | 'ru' | 'en' | null. */
export function matchLanguageTag(tag) {
  if (typeof tag !== 'string') return null;
  const base = tag.trim().toLowerCase().split(/[-_]/)[0];
  return isSupported(base) ? base : null;
}

/** Tartib: saqlangan tanlov (localStorage 'bm_lang') -> brauzer tillari (navigator.languages) -> 'uz'. */
export function detectLanguage() {
  const stored = readStored();
  if (isSupported(stored)) return stored;
  try {
    const list = typeof navigator !== 'undefined' ? [...(navigator.languages || []), navigator.language] : [];
    for (const tag of list) {
      const m = matchLanguageTag(tag);
      if (m) return m;
    }
  } catch {
    /* navigator bo'lmasa — standart til */
  }
  return DEFAULT_LANG;
}

export function getLanguage() {
  return current;
}

function applyDocumentLang(lang) {
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

function notify() {
  listeners.forEach((fn) => fn());
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Dastlabki til: aniqlaydi, paketni yuklaydi, <html lang> ni o'rnatadi (render'dan OLDIN chaqiriladi). */
export async function initI18n() {
  const lang = await loadLanguage(detectLanguage());
  current = lang;
  applyDocumentLang(lang);
  notify();
  return lang;
}

/**
 * Tilni almashtiradi: paket yuklanguncha eski til qoladi (miltillash yo'q). `persist=false` — boshqa tab sinxroni (qayta yozilmaydi).
 * Noma'lum til e'tiborsiz qoldiriladi.
 */
export async function setLanguage(lang, { persist = true } = {}) {
  if (!isSupported(lang)) return current;
  await loadLanguage(lang);
  if (persist) writeStored(lang);
  if (lang !== current) {
    current = lang;
    applyDocumentLang(lang);
    notify();
  } else {
    applyDocumentLang(lang);
  }
  return current;
}

/** Boshqa tabda til o'zgarsa (storage hodisasi) shu tab ham moslashadi. Qaytaradi: bekor qilish funksiyasi. */
export function startCrossTabSync() {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e) => {
    if (e.key !== STORAGE_KEY && e.key !== null) return;
    const next = e.key === null ? detectLanguage() : e.newValue;
    if (isSupported(next) && next !== current) setLanguage(next, { persist: false });
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

function categoryFor(lang, n) {
  try {
    if (!pluralRules[lang]) pluralRules[lang] = new Intl.PluralRules(INTL_LOCALES[lang]);
    return pluralRules[lang].select(n);
  } catch {
    return n === 1 ? 'one' : 'other';
  }
}

function lookup(lang, key, count) {
  const dict = dictionaries[lang];
  if (!dict) return undefined;
  if (typeof count === 'number' && Number.isFinite(count)) {
    const exact = dict[`${key}_${categoryFor(lang, count)}`];
    if (exact !== undefined) return exact;
    const other = dict[`${key}_other`];
    if (other !== undefined) return other;
  }
  return dict[key];
}

function warnMissing(lang, key) {
  if (!import.meta.env?.DEV) return;
  const id = `${lang}:${key}`;
  if (warned.has(id)) return;
  warned.add(id);
  console.warn(`[i18n] Tarjima kaliti topilmadi (${lang}): ${key}`);
}

/** Tanlangan til -> uz -> kalit nomi. Qaytaradi: shablon satri (interpolatsiyasiz). */
export function resolveTemplate(key, params, lang = current) {
  const count = params && typeof params.count === 'number' ? params.count : undefined;
  let text = lookup(lang, key, count);
  if (text === undefined) {
    warnMissing(lang, key);
    if (lang !== DEFAULT_LANG) text = lookup(DEFAULT_LANG, key, count);
  }
  return text === undefined ? key : text;
}

const PLACEHOLDER = /\{(\w+)\}/g;

export function interpolate(text, params) {
  if (!params) return text;
  return text.replace(PLACEHOLDER, (m, name) => (params[name] === undefined || params[name] === null ? m : String(params[name])));
}

export function translate(key, params, lang = current) {
  return interpolate(resolveTemplate(key, params, lang), params);
}

/**
 * Eski "doimiy yorliqlar obyekti" (STATUS_LABELS[status] va h.k.) uchun: har bir qiymat O'QILGANDA joriy tilda tarjima qilinadi.
 * `lazyLabels('labels.status', ['draft','active'])` -> { draft: <getter 'labels.status.draft'>, ... }. Qo'ng'iroq joylari o'zgarmaydi.
 */
export function lazyLabels(prefix, keys) {
  const obj = {};
  for (const k of keys) Object.defineProperty(obj, k, { enumerable: true, get: () => translate(`${prefix}.${k}`) });
  return Object.freeze(obj);
}

/** Qismlarga bo'lingan natija (React uchun): qo'shni satr bo'laklari birlashtiriladi, element qiymatlari ({link} o'rnida) alohida qoladi. */
export function translateParts(key, params, lang = current) {
  const text = resolveTemplate(key, params, lang);
  const parts = [];
  const push = (piece) => {
    if (typeof piece === 'string' && typeof parts[parts.length - 1] === 'string') parts[parts.length - 1] += piece;
    else parts.push(piece);
  };
  let last = 0;
  for (const m of text.matchAll(PLACEHOLDER)) {
    if (m.index > last) push(text.slice(last, m.index));
    const v = params ? params[m[1]] : undefined;
    push(v === undefined || v === null ? m[0] : typeof v === 'object' || typeof v === 'function' ? v : String(v));
    last = m.index + m[0].length;
  }
  if (last < text.length) push(text.slice(last));
  return parts;
}

/** Test yordamchisi: holatni tiklaydi (til 'uz', ogohlantirishlar tozalanadi). Lug'atlar saqlanadi. */
export function resetI18nForTests() {
  current = DEFAULT_LANG;
  warned.clear();
  applyDocumentLang(DEFAULT_LANG);
}
