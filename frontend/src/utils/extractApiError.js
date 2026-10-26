// Backend xato formatlarini insoniy matnga aylantiradi.
//
// Qo'llab-quvvatlanadigan shakllar:
//   {detail: "...", code: "..."}          (ApiError, simplejwt)
//   {field: ["xato", ...], ...}           (DRF maydon xatolari)
//   {non_field_errors: ["..."]}
//   ["xato", ...] yoki "matn"
//   javob yo'q (tarmoq / timeout), 5xx (HTML bo'lishi mumkin)

export const GENERIC_ERROR = "Kutilmagan xatolik yuz berdi. Qayta urinib ko'ring.";
export const NETWORK_ERROR = "Serverga ulanib bo'lmadi. Internet aloqasini tekshiring.";
export const TIMEOUT_ERROR = "Server javob bermadi. Keyinroq urinib ko'ring.";
export const SERVER_ERROR = "Serverda xatolik yuz berdi. Keyinroq urinib ko'ring.";
export const THROTTLE_ERROR = "Juda ko'p urinish. Birozdan keyin qayta urinib ko'ring.";

export const throttleMessage = (seconds) =>
  seconds > 0 ? `Juda ko'p urinish. ${seconds} soniyadan keyin qayta urinib ko'ring.` : THROTTLE_ERROR;

// Kod bo'yicha qo'shimcha yo'l-yo'riq (backend xabari `message` da QOLADI, bu — undan KEYIN ko'rsatiladigan maslahat).
export const CODE_HINTS = Object.freeze({
  user_has_data: "O'chirish o'rniga foydalanuvchini nofaol qiling (Tahrirlash orqali).",
  last_admin: "Avval boshqa foydalanuvchini admin qiling, keyin qayta urinib ko'ring.",
  already_requested: "So'rovingiz ko'rib chiqilmoqda, admin javobini kuting.",
  no_pending_request: "Ro'yxatni yangilang: so'rov allaqachon ko'rib chiqilgan bo'lishi mumkin.",
  test_not_active: "Test yakunlangan yoki faol emas, javob qabul qilinmaydi.",
  max_attempts_reached: "Bu testga urinishlar soni tugagan. Boshqa testni tanlang yoki o'qituvchidan so'rang.",
  time_expired: "Test vaqti tugagan. Javoblaringiz topshiriladi.",
  already_submitted: "Bu urinish allaqachon topshirilgan. Natijani ko'ring.",
  too_many_choices: "Bu savolda faqat bitta variant tanlanadi.",
  invalid_question: "Savol bu testga tegishli emas. Sahifani yangilang.",
  invalid_choice: "Variant bu savolga tegishli emas. Sahifani yangilang.",
  no_active_attempt: "Faol urinish topilmadi. Testni qaytadan boshlang.",
  attempt_not_completed: "Urinish hali tugallanmagan.",
  test_has_attempts: "Testni o'chirish o'rniga uni yakunlashingiz mumkin.",
  no_questions: "Avval \"Savollar\" bo'limida kamida bitta savol qo'shing.",
  test_not_draft: "Savollarni o'zgartirish uchun test qoralama holatida bo'lishi kerak.",
  invalid_transition: "Sahifani yangilang: test holati boshqa joyda o'zgargan bo'lishi mumkin.",
  // --- Bosqich 7c: backend ApiError kodlari to'liqligi (src/utils/codeHints.test.js backend/apps ni skanerlaydi) ---
  cannot_delete_self: "O'z akkauntingizni o'chirib bo'lmaydi: kerak bo'lsa boshqa admin bilan bog'laning.",
  subject_in_use: "Avval bu fan bilan bog'liq testlar va savol banklarini boshqa fanga o'tkazing yoki o'chiring.",
  empty_bank: "Avval bankka kamida bitta savol qo'shing.",
  invalid_questions: "Bank savollari o'zgargan bo'lishi mumkin: sahifani yangilab, qayta tanlang.",
  conflict: "Bir lahzadan keyin qayta urinib ko'ring.",
  invalid_file: "Fayl .xlsx bo'lishi va shablon formatiga mos kelishi kerak (shablonni yuklab oling).",
  file_required: "Excel (.xlsx) faylni tanlang.",
  invalid_target: "Sahifani yangilab, qayta urinib ko'ring.",
  invalid_format: "Boshqa format (masalan, Excel) tanlab ko'ring.",
  invalid_filter: "Filtrni tozalab, qayta urinib ko'ring.",
  invalid_token: "Qaytadan kiring.",
  // --- Bosqich 8b: sinflar ---
  class_in_use: "Buni sinf tafsilotidagi \"Tayinlangan testlar\" bo'limidan topib, test sozlamalarida \"Kim yecha oladi\" ni o'zgartiring.",
  invalid_class: "Sinfni qayta tanlang yoki filtrni tozalab, qayta urinib ko'ring.",
  no_assigned_classes: "\"Kim yecha oladi\" bo'limida kamida bitta sinfni tanlang yoki testni kod bilan hammaga ochiq qiling.",
  test_completed: "Yakunlangan testning kirish sozlamalarini o'zgartirib bo'lmaydi.",
  // --- Bosqich 10b: qurilma nazorati, tartib ---
  attempt_taken_over: "Bu urinish boshqa qurilmada davom ettirilmoqda. Bu yerda davom etish uchun tugmani bosing.",
  invalid_device_id: "Brauzer qurilma belgisi yaroqsiz. Sahifani yangilab, qayta urinib ko'ring.",
  invalid_order: "Savollar ro'yxati boshqa joyda o'zgargan. Sahifani yangilab, tartibni qaytadan belgilang.",
  invalid_ordering: "Tartiblash turini o'zgartirib ko'ring.",
  // --- Bosqich 9b: parolni tiklash, foydalanuvchi yaratish, ommaviy import ---
  password_change_required: "Davom etish uchun avval vaqtinchalik parolni o'zingizning yangi parolingizga almashtiring.",
  cannot_reset_self: "O'z parolingizni Profil sahifasidagi \"Parolni o'zgartirish\" bo'limidan almashtiring.",
  user_inactive: "Avval foydalanuvchini faollashtiring (Tahrirlash orqali), keyin parolni tiklang.",
  import_errors: "Hech kim yaratilmadi. Quyidagi qatorlarni faylda tuzatib, qayta yuklang.",
  too_many_rows: "Faylni 100 tadan ko'p bo'lmagan qatorli qismlarga bo'lib, alohida yuklang.",
  file_too_large: "Fayl hajmi 2 MB dan oshmasligi kerak. Faylni qismlarga bo'ling.",
  invalid_file_type: "Faqat .xlsx yoki .csv fayl yuklang (shablonni yuklab olishingiz mumkin).",
  missing_column: "Faylning birinchi qatorida \"full_name\" sarlavhasi bo'lishi kerak (shablonga qarang).",
  empty_file: "Faylda kamida bitta o'quvchi qatori bo'lishi kerak.",
  invalid_name_order: "Ism tartibini qaytadan tanlang (Familiya Ism yoki Ism Familiya).",
  invalid_response: "Natija formatini qaytadan tanlang (Excel fayl yoki ekranda).",
  forbidden: "Bu amalni bajarish uchun ruxsatingiz yo'q.",
  // --- Bosqich 12b: sinf darajasi, oynadan chiqishda avto-yakunlash ---
  invalid_grade_level: "Sinf darajasi 1 dan 11 gacha butun son bo'lishi kerak (ro'yxatdan tanlang yoki bo'sh qoldiring).",
  invalid_grade: "Sinf darajasi filtrini tozalab, ro'yxatdan 1 dan 11 gacha bo'lgan darajani tanlang.",
  // --- Bosqich 13b: til darajasi, kasr ball ---
  invalid_language: "Til filtrini tozalab, ro'yxatdan Ingliz yoki Rus tilini tanlang.",
  invalid_language_level: "Til darajasini ro'yxatdan tanlang (A1, A1+, A2, A2+, B1, B1+, B2, B2+, C1) yoki bo'sh qoldiring.",
  zero_max_score: "Testda kamida bitta savol va jami ball 0 dan katta bo'lishi kerak.",
  not_found: "Topilmadi: kodni tekshiring yoki sahifani yangilang. Test sizning sinfingiz, sinf darajangiz uchun bo'lmasligi mumkin.",
  // --- Bosqich 14b: sertifikat ---
  certificate_unavailable: "Natijalar ochilgach sertifikatni yuklab olishingiz mumkin.",
  attempt_not_finished: "Sertifikat urinish yakunlangach beriladi. Avval testni yakunlang.",
  certificate_not_found: "Sertifikat topilmadi. Kodni tekshiring yoki sahifani yangilab, qayta urinib ko'ring.",
});

// Login xatosi: backend "Username yoki parol noto'g'ri." deydi; ilovada maydon yorlig'i "Login" — matn BITTA joyda
// (shu yerda) izchil qilinadi, sahifalarda alohida tarjima yo'q.
export const LOGIN_FAILED_MESSAGE = "Login yoki parol noto'g'ri.";

/** Retry-After (soniya yoki HTTP sana) -> butun soniya; yaroqsiz bo'lsa null. */
export function parseRetryAfter(headers, now = Date.now()) {
  if (!headers) return null;
  const raw = typeof headers.get === 'function' ? headers.get('retry-after') : (headers['retry-after'] ?? headers['Retry-After']);
  if (raw == null || raw === '') return null;
  const text = String(raw).trim();
  if (/^\d+$/.test(text)) return Number(text);
  const date = Date.parse(text);
  if (Number.isNaN(date)) return null;
  return Math.max(0, Math.ceil((date - now) / 1000));
}

function flatten(value) {
  if (value == null) return [];
  if (typeof value === 'string') return [value];
  if (typeof value === 'number' || typeof value === 'boolean') return [String(value)];
  if (Array.isArray(value)) return value.flatMap(flatten);
  if (typeof value === 'object') return Object.values(value).flatMap(flatten);
  return [];
}

function looksLikeHtml(text) {
  return /^\s*<(!doctype|html|head|body)/i.test(text);
}

/**
 * Xatoni tahlil qiladi.
 * @returns {{message: string, fieldErrors: Record<string,string>, status: number|null, code: string|null}}
 *   fieldErrors — faqat maydonga tegishli xatolar (`non_field_errors`/`detail` bu yerga tushmaydi).
 */
export function parseApiError(error, fallback = GENERIC_ERROR) {
  const result = { message: fallback, fieldErrors: {}, status: null, code: null, retryAfter: null, hint: null };

  if (!error) return result;

  // Axios bo'lmagan oddiy Error
  const isAxios = Boolean(error.isAxiosError || error.response || error.request);
  if (!isAxios) {
    if (typeof error === 'string') result.message = error;
    else if (error.message) result.message = error.message;
    return result;
  }

  const response = error.response;
  if (!response) {
    result.message = error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT' ? TIMEOUT_ERROR : NETWORK_ERROR;
    return result;
  }

  const { status, data } = response;
  result.status = status;

  // Throttle: backend matni (ingliz tilida bo'lishi mumkin) o'rniga o'zbekcha xabar + kutish vaqti.
  if (status === 429) {
    result.retryAfter = parseRetryAfter(response.headers);
    result.code = 'throttled';
    result.message = throttleMessage(result.retryAfter);
    return result;
  }

  if (status >= 500) {
    result.message = SERVER_ERROR;
    return result;
  }

  if (typeof data === 'string') {
    if (data.trim() && !looksLikeHtml(data)) result.message = data.trim();
    else result.message = statusFallback(status, fallback);
    return result;
  }

  if (Array.isArray(data)) {
    const msgs = flatten(data);
    result.message = msgs.length ? msgs.join(' ') : statusFallback(status, fallback);
    return result;
  }

  if (data && typeof data === 'object') {
    if (typeof data.code === 'string') {
      result.code = data.code;
      result.hint = CODE_HINTS[data.code] || null;
    }

    const general = [...flatten(data.detail), ...flatten(data.non_field_errors)];
    const fieldErrors = {};
    for (const [key, val] of Object.entries(data)) {
      if (key === 'detail' || key === 'code' || key === 'non_field_errors' || key === 'messages') continue;
      const msgs = flatten(val);
      if (msgs.length) fieldErrors[key] = msgs.join(' ');
    }
    result.fieldErrors = fieldErrors;

    if (general.length) {
      result.message = general.join(' ');
    } else if (Object.keys(fieldErrors).length) {
      const [firstKey, firstMsg] = Object.entries(fieldErrors)[0];
      result.message = firstKey ? `${firstKey}: ${firstMsg}` : firstMsg;
    } else {
      result.message = statusFallback(status, fallback);
    }
    if (result.code === 'no_active_account') result.message = LOGIN_FAILED_MESSAGE;
    // Backend matnidagi texnik iboralar ("is_active=false") foydalanuvchiga ko'rsatilmaydi.
    result.message = result.message.replace(/\s*\(is_active=false\)/g, '');
    return result;
  }

  result.message = statusFallback(status, fallback);
  return result;
}

function statusFallback(status, fallback) {
  switch (status) {
    case 401:
      return 'Sessiya muddati tugagan. Qaytadan kiring.';
    case 403:
      return "Bu amal uchun ruxsatingiz yo'q.";
    case 404:
      return "So'ralgan ma'lumot topilmadi.";
    case 429:
      return THROTTLE_ERROR;
    default:
      return fallback;
  }
}

/** Faqat insoniy xabar matni. */
export function extractApiError(error, fallback = GENERIC_ERROR) {
  return parseApiError(error, fallback).message;
}

/** Backend xabari + (bo'lsa) kod bo'yicha maslahat — dialog/banner uchun bitta matn. */
export function errorWithHint(error, fallback = GENERIC_ERROR) {
  const parsed = parseApiError(error, fallback);
  return parsed.hint ? `${parsed.message} ${parsed.hint}` : parsed.message;
}
