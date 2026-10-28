import { useMemo } from 'react';
import { FiClipboard } from 'react-icons/fi';
import { listSubjects } from '../../api/subjects';
import { listStudentTests } from '../../api/studentTests';
import { EmptyState, ErrorState, PageHeader, Pagination, Skeleton } from '../../components/common';
import CodeEntryForm from '../../components/exam/CodeEntryForm';
import GradeNotice from '../../components/grades/GradeNotice';
import useAuth from '../../hooks/useAuth';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useUrlFilters from '../../hooks/useUrlFilters';
import { gradeOptions, parseGrade } from '../../utils/grades';
import { DIFFICULTY_LABELS } from '../../utils/labels';
import { LANGUAGE_LABELS, isOlympiad, languageLevelOptions, parseLanguage, parseLanguageLevel } from '../../utils/languageLevels';
import { useI18n } from '../../i18n';
import TestCard from './TestCard';
import TestFilters from './TestFilters';
import '../admin/Admin.css';
import './Student.css';

const OLYMPIAD_SEARCH = 'Olimpiada';
const DEFAULT_FILTERS = { search: '', subject: '', difficulty: '', access: '', grade: '', language: '', language_level: '', olympiad: '', page: 1, pageSize: 12 };
const PAGE_SIZES = [6, 12, 24, 48];

function CardSkeletons() {
  const { t } = useI18n();
  return (
    <div className="student-grid" role="status" aria-busy="true">
      <span className="sr-only">{t('student.tests.loading')}</span>
      {[0, 1, 2].map((i) => (
        <div key={i} className="test-card" aria-hidden="true">
          <Skeleton width="70%" height={20} />
          <Skeleton width="40%" height={14} />
          <Skeleton height={44} />
          <Skeleton height={44} radius="12px" />
        </div>
      ))}
    </div>
  );
}

export default function StudentTests() {
  const { t } = useI18n();
  useDocumentTitle(t('student.tests.docTitle'));
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);
  const { user } = useAuth();
  const onlyOlympiads = filters.olympiad === 'only';
  const language = parseLanguage(filters.language);
  const languageLevel = parseLanguageLevel(filters.language_level);

  const params = {
    page: filters.page,
    page_size: filters.pageSize,
    // Backend'da olimpiada filtri yo'q: faqat olimpiadalar = nomi bo'yicha qidiruv. Foydalanuvchi o'z qidiruvini yozsa, u ustun va natija mijozda toraytiriladi.
    search: filters.search || (onlyOlympiads ? OLYMPIAD_SEARCH : ''),
    subject: filters.subject,
    difficulty: filters.difficulty,
    access: filters.access === 'classes' ? 'classes' : '',
    // Yaroqsiz ?grade= (masalan 99) so'rovga qo'shilmaydi: backend 400 invalid_grade bermasin.
    grade: parseGrade(filters.grade) ?? undefined,
    // Yaroqsiz ?language= so'rovga qo'shilmaydi (backend 400 invalid_language bermasin).
    language: language || undefined,
    // Til darajasi faqat filtr (ko'rinish qoidasi emas); yaroqsiz qiymat yuborilmaydi.
    language_level: languageLevel || undefined,
  };
  const { data, error, loading, reload } = useAsync(
    (signal) => listStudentTests(params, { signal }),
    // Ko'rinish qoidasi sinf darajasiga bog'liq: u o'zgarsa ro'yxat qayta yuklanadi (til darajasi o'quvchi profiliga bog'liq emas).
    `${JSON.stringify(params)}|${user?.grade_level ?? ''}`,
  );
  const subjectsState = useAsync((signal) => listSubjects({ page_size: 200, ordering: 'name' }, { signal }), 'student-subject-options');
  const subjectOptions = useMemo(
    () => [{ value: '', label: t('student.tests.filters.allSubjects') }, ...(subjectsState.data?.results ?? []).map((s) => ({ value: String(s.id), label: s.name }))],
    [subjectsState.data, t],
  );
  const difficultyFilter = [{ value: '', label: t('student.tests.filters.allDifficulties') }, ...Object.entries(DIFFICULTY_LABELS).map(([value, text]) => ({ value, label: text }))];
  const accessFilter = [
    { value: '', label: t('student.tests.filters.allTests') },
    { value: 'classes', label: t('student.tests.filters.onlyMyClass') },
  ];
  const gradeFilter = gradeOptions(t('student.tests.filters.allGrades'));
  const languageFilter = [{ value: '', label: t('student.tests.filters.allLanguages') }, ...Object.entries(LANGUAGE_LABELS).map(([value, text]) => ({ value, label: text }))];
  const levelFilter = languageLevelOptions(language || languageLevel ? t('student.tests.filters.allGrades') : t('student.tests.filters.levelNeedsLanguage'));
  const olympiadFilter = [
    { value: '', label: t('student.tests.filters.olympiadAll') },
    { value: 'only', label: t('student.tests.filters.olympiadOnly') },
  ];

  const clientFiltered = onlyOlympiads && Boolean(filters.search);
  const rows = clientFiltered ? (data?.results ?? []).filter(isOlympiad) : (data?.results ?? []);
  const count = clientFiltered ? rows.length : (data?.count ?? 0);
  const extraActive = [filters.difficulty, language, languageLevel, onlyOlympiads, filters.access === 'classes'].filter(Boolean).length;
  const hasFilters = Boolean(filters.search || filters.subject || filters.difficulty || filters.access || params.grade || language || languageLevel || onlyOlympiads);

  const handleRetry = () => {
    if (error?.status === 404 && filters.page > 1) update({ page: 1 });
    else reload();
  };

  return (
    <div className="admin-page student-page">
      <PageHeader title={t('student.tests.title')} description={t('student.tests.description')} />

      <GradeNotice />

      <section className="card code-card" aria-labelledby="code-title">
        <h2 id="code-title">{t('student.codeTitle')}</h2>
        <p className="code-card__lead">{t('student.tests.codeLead')}</p>
        <CodeEntryForm />
      </section>

      <TestFilters
        values={{
          search: filters.search,
          subject: filters.subject,
          grade: String(params.grade ?? ''),
          difficulty: filters.difficulty,
          language,
          languageLevel,
          olympiad: onlyOlympiads ? 'only' : '',
          access: filters.access === 'classes' ? 'classes' : '',
        }}
        options={{ subject: subjectOptions, grade: gradeFilter, difficulty: difficultyFilter, language: languageFilter, level: levelFilter, olympiad: olympiadFilter, access: accessFilter }}
        onChange={(patch) => update(patch.language === '' ? { ...patch, language_level: '' } : patch)}
        onClear={() => update({ search: '', subject: '', difficulty: '', access: '', grade: '', language: '', language_level: '', olympiad: '' })}
        extraActive={extraActive}
        hasFilters={hasFilters}
        levelEnabled={Boolean(language || languageLevel)}
        resultText={error || (loading && !data) ? '' : t('student.tests.filters.resultCount', { count })}
      />

      {error ? (
        <ErrorState message={error.message} onRetry={handleRetry} />
      ) : loading && !data ? (
        <CardSkeletons />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<FiClipboard />}
          title={hasFilters ? t('student.tests.nothingTitle') : t('student.tests.noActiveTitle')}
          description={hasFilters ? t('student.tests.nothingDesc') : t('student.tests.noActiveDesc')}
        />
      ) : (
        <div aria-busy={loading}>
          <h2 className="sr-only">{t('student.tests.listTitle')}</h2>
          <div className="student-grid">
            {rows.map((row) => (
              <TestCard key={row.id} test={row} headingLevel={3} />
            ))}
          </div>
          <Pagination
            page={filters.page}
            pageSize={filters.pageSize}
            count={count}
            disabled={loading}
            pageSizeOptions={PAGE_SIZES}
            onPageChange={(page) => update({ page })}
            onPageSizeChange={(pageSize) => update({ pageSize })}
          />
        </div>
      )}
    </div>
  );
}
