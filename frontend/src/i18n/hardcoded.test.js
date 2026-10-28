import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// "QATTIQ MATN SKANERI" (16a doirasi): izohlar tashlab yuborilgach, satr literallari va JSX matnida o'zbekcha qolgan
// matnlarni oddiy regex bilan qidiradi (o'/g' + apostrof/ʻ/‘ va tipik o'zbekcha so'zlar). ESLint qoidasi EMAS.
// Cheklov (halol): bu ISHONCHLI emas, faqat qo'riqchi — apostrofsiz va ro'yxatdagi so'zlarsiz o'zbekcha matnni topolmaydi.
// 16b faylari (teacher/admin/classes/users/charts) ham shu ro'yxatga kiritilgan.
const SRC = path.resolve(__dirname, '..');

const IN_SCOPE = [
  'pages/teacher',
  'pages/admin',
  'components/classes',
  'components/users',
  'components/charts',
  'components/results/DeviceSwitches.jsx',
  'utils/userErrors.js',
  'utils/bulkStudents.js',
  'utils/testForm.js',
  'utils/onboarding.js',
  'utils/questionForm.js',
  'utils/questionStats.js',
  'utils/deviceSignal.js',
  'utils/excel.js',
  'utils/classSummary.js',
  'App.jsx',
  'pages/auth',
  'pages/public',
  'pages/student',
  'pages/Profile.jsx',
  'pages/Notifications.jsx',
  'pages/Forbidden.jsx',
  'pages/NotFound.jsx',
  'pages/UnknownRole.jsx',
  'pages/DashboardPlaceholder.jsx',
  'components/common',
  'components/layout',
  'components/exam',
  'components/results/AnswerReview.jsx',
  'components/results/AnswersLockedNotice.jsx',
  'components/results/AttemptNav.jsx',
  'components/results/CertificateButton.jsx',
  'components/results/RankBadge.jsx',
  'components/results/ResultBadge.jsx',
  'components/results/SubmitReasonBadge.jsx',
  'components/grades',
  'components/language',
  'components/notifications',
  'components/public',
  'components/routing',
  'components/classes/MyClasses.jsx',
  'components/classes/ClassTestBadge.jsx',
  'components/charts/ChartCard.jsx',
  'components/charts/ProgressChart.jsx',
  'context/NotificationsContext.jsx',
  'utils/extractApiError.js',
  'utils/notifications.js',
  'utils/formatScore.js',
  'utils/formatDate.js',
  'utils/formatRelative.js',
  'utils/grades.js',
  'utils/classes.js',
  'utils/languageLevels.js',
  'utils/labels.js',
  'utils/roles.js',
  'utils/theme.js',
  'utils/passwordRules.js',
  'utils/studentTests.js',
  'utils/studentResults.js',
  'utils/testCode.js',
  'utils/avatar.js',
  'utils/certificateErrors.js',
  'utils/publicLinks.js',
  'hooks/useDocumentTitle.js',
  'hooks/useMetaDescription.js',
];

// Ruxsat etilgan istisnolar (sabab bilan): backend ma'lumotini aniqlash uchun mantiqiy satrlar.
const ALLOWED_LINES = [
  /startsWith\('olimpiada'\)/, // olimpiada belgisi: test NOMI (backend ma'lumoti) "Olimpiada" bilan boshlanadi
  /OLYMPIAD_SEARCH = 'Olimpiada'/, // backend qidiruv so'zi
];

const MARKS = /[og]\\?[ʻ'‘’][a-z]|\b(?:sahifa|sahifaga|natija|natijalar|urinish|savol|savollar|javob|javoblar|parol|bildirishnoma|kirish|chiqish|yuklanmoqda|xatolik|tanlang|kiriting|o'quvchi|o'qituvchi|sertifikat)\b/i;

/** Izohlarni olib tashlaydi (satr literallari ichidagi // va /* ga tegmaydi). */
function stripComments(src) {
  let out = '';
  let i = 0;
  let str = null;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (str) {
      out += c;
      if (c === '\\') {
        out += n ?? '';
        i += 2;
        continue;
      }
      if (c === str) str = null;
      i += 1;
      continue;
    }
    if (c === '/' && n === '/' && src[i - 1] !== ':') {
      while (i < src.length && src[i] !== '\n') i += 1;
      continue;
    }
    if (c === '/' && n === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }
    // JSX matnidagi apostrof (o&apos;) string emas: faqat kod kontekstida ('"` ) literal deb olinadi; JSX matn qatorlari alohida
    // tekshiriladi, shuning uchun bu yerda faqat string holatini kuzatamiz.
    if (c === '"' || c === '`' || c === "'") {
      // Heuristika: harf+apostrof (don't, o'quvchi) JSX matnida bo'lishi mumkin — literal boshlanishi emas.
      const prev = src[i - 1] ?? '';
      if (!(c === "'" && /[A-Za-z]/.test(prev))) str = c;
    }
    out += c;
    i += 1;
  }
  return out;
}

function listFiles(rel) {
  const full = path.join(SRC, rel);
  if (!fs.existsSync(full)) return [];
  if (fs.statSync(full).isFile()) return [rel];
  return fs
    .readdirSync(full, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? listFiles(path.join(rel, e.name)) : [path.join(rel, e.name)]))
    .filter((f) => /\.(jsx?|mjs)$/.test(f) && !/\.test\./.test(f) && !/\.css$/.test(f));
}


/** Manba matnidagi o'zbekcha qolgan satrlar: [{ line, text }]. */
function scanSource(src) {
  const found = [];
  stripComments(src)
    .split('\n')
    .forEach((line, idx) => {
      if (ALLOWED_LINES.some((re) => re.test(line))) return;
      // import satrlari, i18n kalit chaqiruvlari va oddiy identifikatorlar tekshirilmaydi
      if (/^\s*import /.test(line) || /^\s*export \{/.test(line)) return;
      const cleaned = line.replace(/\b(?:t|tx|translate)\(\s*(['"`])[\w.${}-]+\1/g, '').replace(/(['"`])[\w.]*\.[\w.${}-]*\1/g, '');
      if (MARKS.test(cleaned)) found.push({ line: idx + 1, text: line.trim().slice(0, 110) });
    });
  return found;
}

describe('qattiq matn skaneri (16a doirasi)', () => {
  const files = [...new Set(IN_SCOPE.flatMap(listFiles))].map((f) => f.replace(/\\/g, '/'));

  it("o'z-o'zini tekshirish: o'zbekcha literal va JSX matnini topadi, izoh va kalitlarga tegmaydi", () => {
    const sample = [
      "// bu izoh o'quvchi haqida",
      "const a = t('student.tests.title'); /* blok izoh: sahifa */",
      'const b = "Bosh sahifa";',
      "const c = 'Xush kelibsiz, o\\'quvchi';",
      '<p>Natijalar yo&apos;q</p>',
      '<p>Siz natija oldingiz</p>',
      "const d = { variant: 'info', role: 'student' };",
    ].join('\n');
    const found = scanSource(sample).map((f) => f.line);
    expect(found).toEqual([3, 4, 5, 6]);
  });

  it('skaner fayllarni topdi', () => {
    expect(files.length).toBeGreaterThan(80);
  });

  it("16a fayllarida o'zbekcha qolgan matn (satr literali yoki JSX matni) yo'q", () => {
    const offenders = [];
    for (const rel of files) {
      for (const f of scanSource(fs.readFileSync(path.join(SRC, rel), 'utf8'))) offenders.push(`${rel}:${f.line}: ${f.text}`);
    }
    expect(offenders).toEqual([]);
  });
});
