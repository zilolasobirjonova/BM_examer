import { translate } from '../i18n/core';
import { parseApiError, errorWithHint } from './extractApiError';
import { formatPoints } from './formatScore';
import { localIsoDate } from './formatDate';

// Sinf jamlama jadvali (o'qituvchi/admin) uchun toza yordamchilar: foiz tonlari, xato matnlari, CSV.

/**
 * Katak foizi (ball / maksimal * 100). Maksimal 0/yo'q yoki ball yo'q bo'lsa null.
 * @returns {number|null}
 */
export function cellPercent(score, max) {
  if (score == null) return null;
  const m = Number(max);
  const s = Number(score);
  if (!Number.isFinite(s) || !Number.isFinite(m) || m <= 0) return null;
  return (s / m) * 100;
}

/**
 * Foiz tonlari: >=80 high (yashil), 60..<80 mid (to'q sariq), <50 low (qizil), qolgani (50..<60) neutral (ko'k).
 * Rang faqat qo'shimcha belgi: raqam doim ko'rinadi, ekran o'quvchiga ton matni ham beriladi (classes.classSummary.tone.*).
 * @returns {'high'|'mid'|'neutral'|'low'|null}
 */
export function scoreTone(percent) {
  if (percent == null || !Number.isFinite(Number(percent))) return null;
  const p = Number(percent);
  if (p >= 80) return 'high';
  if (p >= 60) return 'mid';
  if (p < 50) return 'low';
  return 'neutral';
}

/** Sarlavha: "<sinf nomi> — <sarlavha>"; sarlavha bo'sh yoki sinf nomiga teng bo'lsa faqat sinf nomi. */
export function summaryHeading(summary) {
  const cls = summary?.class?.name ?? '';
  const title = (summary?.title ?? '').trim();
  return title && title !== cls ? `${cls} — ${title}` : cls;
}

/** Ustun sarlavhasi: "Matematika (50)". */
export function columnHeading(col) {
  return translate('classes.classSummary.table.subjectCol', { subject: col.subject, max: formatPoints(col.max_points) });
}

function rawData(err) {
  return err?.response?.data && typeof err.response.data === 'object' ? err.response.data : {};
}

/** Jadvalni olish xatosi: kod bo'yicha tarjimalangan matn (fan nomi bilan); noma'lum bo'lsa backend matni + maslahat. */
export function summaryErrorMessage(err) {
  const parsed = parseApiError(err);
  const data = rawData(err);
  switch (parsed.code) {
    case 'multiple_tests_per_subject':
      return translate('classes.classSummary.errors.multipleSubject', { subject: String(data.subject ?? '') });
    case 'no_tests':
      return translate('classes.classSummary.errors.noTests');
    case 'invalid_tests':
      return translate('classes.classSummary.errors.invalidTests');
    case 'test_not_in_class':
      return translate('classes.classSummary.errors.testNotInClass');
    default:
      break;
  }
  if (parsed.status === 404 && !parsed.code) return translate('classes.classSummary.errors.classNotFound');
  return errorWithHint(err);
}

/** 1-o'rin sertifikati xatosi (tie_for_first alohida dialog bilan hal qilinadi, bu yerda faqat zaxira matn). */
export function classCertificateErrorMessage(err) {
  const parsed = parseApiError(err, translate('classes.classSummary.certificate.failed'));
  switch (parsed.code) {
    case 'certificate_not_eligible':
      return translate('classes.classSummary.certificate.notEligible');
    case 'tie_for_first':
      return translate('classes.classSummary.certificate.tieNeeded');
    case 'student_not_first':
      return translate('classes.classSummary.certificate.notFirst');
    case 'multiple_tests_per_subject':
    case 'no_tests':
    case 'invalid_tests':
    case 'test_not_in_class':
      return summaryErrorMessage(err);
    default:
      return errorWithHint(err, translate('classes.classSummary.certificate.failed'));
  }
}

/** 409 tie_for_first -> 1-o'rindagi o'quvchi id'lari (yo'q bo'lsa null). */
export function tieStudentIds(err) {
  if (err?.response?.status !== 409 || rawData(err).code !== 'tie_for_first') return null;
  const ids = rawData(err).first_place_student_ids;
  return Array.isArray(ids) ? ids : null;
}

// ---- CSV ----

// Jadval kataklari matn (F.I.O) bo'lib, Excel/Sheets ularni formula deb o'qimasligi uchun xavfli boshlanishlar apostrof bilan neytrallanadi.
function csvText(value) {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  const Q = String.fromCharCode(34); // qo'shtirnoq
  return /[,\r\n;]/.test(s) || s.includes(Q) ? Q + s.split(Q).join(Q + Q) + Q : s;
}
const csvNum = (value) => (value == null ? '' : formatPoints(value));

/**
 * Jadval -> CSV matni (vergul ajratgich, CRLF, o'nlik ajratgich nuqta). Ustun sarlavhalari joriy tilda.
 * Topshirilmagan katak — bo'sh. Oxirida "Samaradorlik (%)" qatori. Faylga yozishda UTF-8 BOM kerak (summaryCsvBlob).
 */
export function summaryToCsv(summary) {
  const t = (k) => translate(`classes.classSummary.table.${k}`);
  const cols = summary.columns ?? [];
  const lines = [];
  lines.push([csvText(summaryHeading(summary))]);
  lines.push([csvText(t('colNo')), csvText(t('colName')), ...cols.map((c) => csvText(columnHeading(c))), csvText(t('colTotal')), csvText(t('colPercent'))]);
  for (const r of summary.rows ?? []) {
    lines.push([
      csvNum(r.rank),
      csvText(r.student?.full_name),
      ...cols.map((_, i) => csvNum(r.scores?.[i])),
      csvNum(r.total),
      csvNum(r.percent),
    ]);
  }
  lines.push([csvText(t('efficiency')), '', ...cols.map((_, i) => csvNum(summary.efficiency?.[i])), '', '']);
  return lines.map((l) => l.join(',')).join('\r\n') + '\r\n';
}

/** UTF-8 BOM bilan Blob (Excel kirill/o'zbek harflarini to'g'ri ochishi uchun). */
export function summaryCsvBlob(summary) {
  return new Blob(['﻿', summaryToCsv(summary)], { type: 'text/csv;charset=utf-8' });
}

/** Fayl nomi: "jamlama-9-A-<sana>.csv" (xavfli belgilarsiz). */
export function summaryCsvFileName(summary, now = new Date()) {
  const base = String(summary?.class?.name ?? 'sinf')
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const d = localIsoDate(now);
  return `jamlama-${base || 'sinf'}-${d}.csv`;
}
