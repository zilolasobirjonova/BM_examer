import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CODE_HINTS, parseApiError } from './extractApiError';

// SINXRONLIK: backend `ApiError(msg, 'kod')` kodlari. Quyidagi ro'yxat QAT'IY yozilgan (backend papkasi bo'lmagan
// muhitda ham test ishlaydi); backend mavjud bo'lsa — `backend/apps` skanerlanadi va ro'yxat bilan solishtiriladi:
// yangi kod qo'shilsa test yiqiladi -> shu ro'yxatga va CODE_HINTS ga (yoki NO_HINT ga sababi bilan) qo'shing.
const BACKEND_API_ERROR_CODES = [
  'already_requested', 'already_submitted', 'already_taken', 'attempt_not_completed', 'cannot_delete_self', 'class_in_use', 'conflict', 'empty_bank',
  'file_required', 'invalid_choice', 'invalid_file', 'invalid_filter', 'invalid_format', 'invalid_question',
  'invalid_class', 'invalid_questions', 'invalid_target', 'invalid_token', 'invalid_transition', 'last_admin', 'max_attempts_reached',
  'no_active_attempt', 'no_assigned_classes', 'no_pending_request', 'no_questions', 'subject_in_use', 'test_completed', 'test_has_attempts', 'test_not_active',
  'test_not_draft', 'time_expired', 'too_many_choices', 'user_has_data',
  // Bosqich 10b (qurilma nazorati, tartib):
  'attempt_taken_over', 'invalid_device_id', 'invalid_order', 'invalid_ordering',
  // Bosqich 9b (parolni tiklash, ommaviy yaratish) va nusxalash:
  'cannot_reset_self', 'forbidden', 'import_errors', 'invalid_name_order', 'invalid_response', 'password_change_required', 'too_many_rows', 'user_inactive',
  // Bosqich 12b (sinf darajasi; by-code 404 kodi):
  'invalid_grade', 'invalid_grade_level', 'not_found', 'invalid_language', 'invalid_language_level', 'zero_max_score',
  // Bosqich 14a/14b (sertifikat):
  'certificate_unavailable', 'attempt_not_finished',
  // Sinf jamlama jadvali va 1-o'rin sertifikati:
  'invalid_tests', 'no_tests', 'test_not_in_class', 'multiple_tests_per_subject',
  'certificate_not_eligible', 'tie_for_first', 'student_not_first',
  // Qisqa javobli savol turi:
  'invalid_text_answer', 'answer_too_long',
  // Javoblar kaliti (javobsiz Word import):
  'questions_need_answers', 'invalid_points',
];

// Maslahat kerak emas (sababi bilan): hozircha bo'sh.
// `certificate_not_found` — ommaviy tekshiruv 404 javobining kodi (Response, ApiError emas): backend skaneri uni ko'rmaydi, lekin maslahati bor.
const NO_HINT = new Set(['already_taken']); // maydon xatosi sifatida nom maydoni ostida ko'rsatiladi (maslahat kerak emas)

const BACKEND_APPS = path.resolve(__dirname, '../../../backend/apps');

function scanBackend() {
  const codes = new Set();
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'migrations' || entry.name === '__pycache__') continue;
        walk(full);
      } else if (entry.name.endsWith('.py') && !/test/.test(entry.name)) {
        const src = fs.readFileSync(full, 'utf8');
        for (const m of src.matchAll(/ApiError\(/g)) {
          let depth = 1;
          let i = m.index + m[0].length;
          while (depth && i < src.length) {
            if (src[i] === '(') depth += 1;
            else if (src[i] === ')') depth -= 1;
            i += 1;
          }
          // `extra={...}` (masalan {'errors': [...]}) kod emas: skanerlashdan oldin olib tashlanadi.
          const body = src.slice(m.index + m[0].length, i - 1).replace(/extra\s*=\s*\{[\s\S]*$/, '');
          const named = /code\s*=\s*['"]([a-z_]+)['"]/.exec(body);
          if (named) codes.add(named[1]);
          else {
            const strs = [...body.matchAll(/['"]([a-z_]+)['"]/g)].map((x) => x[1]);
            if (strs.length) codes.add(strs[strs.length - 1]);
          }
        }
      }
    }
  };
  walk(BACKEND_APPS);
  return codes;
}

describe("CODE_HINTS to'liqligi", () => {
  it("qat'iy ro'yxatdagi har bir backend kodi uchun maslahat bor (yoki NO_HINT)", () => {
    const missing = BACKEND_API_ERROR_CODES.filter((c) => !CODE_HINTS[c] && !NO_HINT.has(c));
    expect(missing).toEqual([]);
  });

  it("maslahatlar bo'sh emas va nuqta bilan tugaydi", () => {
    for (const [code, hint] of Object.entries(CODE_HINTS)) {
      expect(hint.trim().length, code).toBeGreaterThan(8);
      expect(/[.!?]$/.test(hint), code).toBe(true);
    }
  });

  it.skipIf(!fs.existsSync(BACKEND_APPS))("backend/apps skaneri qat'iy ro'yxat bilan bir xil (sinxronlik)", () => {
    const scanned = [...scanBackend()].filter((c) => c !== 'error').sort();
    expect(scanned).toEqual([...BACKEND_API_ERROR_CODES].sort());
  });

  it("parseApiError kod bo'yicha hint beradi", () => {
    const err = { isAxiosError: true, response: { status: 409, data: { detail: 'Fan band.', code: 'subject_in_use' }, headers: {} } };
    const p = parseApiError(err);
    expect(p.hint).toBe(CODE_HINTS.subject_in_use);
    expect(p.message).toBe('Fan band.');
  });
});
