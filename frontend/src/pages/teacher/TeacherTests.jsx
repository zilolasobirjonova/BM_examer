import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiClipboard, FiCopy, FiExternalLink, FiPlus, FiTrash2 } from 'react-icons/fi';
import { listSubjects } from '../../api/subjects';
import { deleteTest, listTests } from '../../api/tests';
import AccessBadge from '../../components/classes/AccessBadge';
import { Badge, Button, ConfirmModal, CopyButton, DataTable, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, Select } from '../../components/common';
import { TestGradesBadge } from '../../components/grades/GradeBadge';
import { OlympiadBadge, TestLanguageBadge } from '../../components/language/LanguageBadge';
import { LANGUAGE_LABELS, isOlympiad, parseLanguage } from '../../utils/languageLevels';
import DuplicateTestModal from './DuplicateTestModal';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useUrlFilters from '../../hooks/useUrlFilters';
import { useI18n } from '../../i18n';
import { errorWithHint } from '../../utils/extractApiError';
import { formatDate } from '../../utils/formatDate';
import { gradeOptions, parseGrade } from '../../utils/grades';
import { DIFFICULTY_LABELS, DIFFICULTY_VARIANTS, STATUS_LABELS, STATUS_VARIANTS, label } from '../../utils/labels';
import '../admin/Admin.css';
import './Teacher.css';

const DEFAULT_FILTERS = { search: '', status: '', subject: '', difficulty: '', access: '', grade: '', language: '', ordering: '-created_at', page: 1, pageSize: 20 };

export default function TeacherTests() {
  const { t, tx } = useI18n();
  useDocumentTitle(t('teacher.common.myTests'));
  const navigate = useNavigate();
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);
  const [deleting, setDeleting] = useState(null);
  const [duplicating, setDuplicating] = useState(null);

  const STATUS_FILTER = [{ value: '', label: t('teacher.tests.allStatuses') }, ...Object.entries(STATUS_LABELS).map(([value, text]) => ({ value, label: text }))];
  const DIFFICULTY_FILTER = [{ value: '', label: t('teacher.tests.allDifficulties') }, ...Object.entries(DIFFICULTY_LABELS).map(([value, text]) => ({ value, label: text }))];
  const ACCESS_FILTER = [
    { value: '', label: t('teacher.tests.allAccess') },
    { value: 'code', label: t('teacher.tests.accessCode') },
    { value: 'classes', label: t('teacher.tests.accessClasses') },
  ];
  const GRADE_FILTER = gradeOptions(t('teacher.tests.allGrades'));
  const LANGUAGE_FILTER = [{ value: '', label: t('teacher.tests.allLanguages') }, ...Object.entries(LANGUAGE_LABELS).map(([value, text]) => ({ value, label: text }))];

  const params = {
    page: filters.page,
    page_size: filters.pageSize,
    search: filters.search,
    status: filters.status,
    subject: filters.subject,
    difficulty: filters.difficulty,
    access: filters.access,
    grade: parseGrade(filters.grade) ?? undefined, // yaroqsiz ?grade= yuborilmaydi (backend 400 invalid_grade)
    language: parseLanguage(filters.language) || undefined, // yaroqsiz ?language= yuborilmaydi (backend 400 invalid_language)
    ordering: filters.ordering,
  };
  const { data, error, loading, reload } = useAsync((signal) => listTests(params, { signal }), JSON.stringify(params));

  const subjectsState = useAsync((signal) => listSubjects({ page_size: 200, ordering: 'name' }, { signal }), 'subject-options');
  const subjectOptions = useMemo(
    () => [{ value: '', label: t('teacher.tests.allSubjects') }, ...(subjectsState.data?.results ?? []).map((s) => ({ value: String(s.id), label: s.name }))],
    [subjectsState.data, t],
  );

  const rows = data?.results ?? [];
  const count = data?.count ?? 0;
  const hasFilters = Boolean(filters.search || filters.status || filters.subject || filters.difficulty || filters.access || params.grade || params.language);

  const handleRetry = () => {
    if (error?.status === 404 && filters.page > 1) update({ page: 1 });
    else reload();
  };

  const confirmDelete = async () => {
    const target = deleting;
    try {
      await deleteTest(target.id);
    } catch (err) {
      if (err?.response?.status === 409) toast.error(t('teacher.tests.deleteBlocked'));
      throw err;
    }
    setDeleting(null);
    toast.success(t('teacher.tests.deleted', { title: target.title }));
    if (rows.length === 1 && filters.page > 1) update({ page: filters.page - 1 });
    else reload();
  };

  const columns = [
    {
      key: 'title',
      header: t('teacher.common.name'),
      sortable: true,
      className: 'wrap',
      render: (row) => (
        <>
          <Link to={`/teacher/tests/${row.id}`} className="cell-title">
            {row.title}
          </Link>
          <span className="cell-sub cell-mono">{row.test_code}</span>
          {(row.language || isOlympiad(row)) && (
            <span className="cell-sub">
              <OlympiadBadge test={row} /> <TestLanguageBadge language={row.language} level={row.language_level} />
            </span>
          )}
          {row.require_fullscreen && (
            <span className="cell-sub">
              <Badge variant="info">{t('teacher.common.fullscreen')}</Badge>
            </span>
          )}
        </>
      ),
    },
    { key: 'subject_name', header: t('teacher.common.subject'), className: 'wrap' },
    { key: 'access', header: t('teacher.tests.colAccess'), className: 'wrap', render: (row) => <AccessBadge test={row} /> },
    {
      key: 'grade_levels',
      header: t('teacher.tests.colGrades'),
      className: 'wrap',
      render: (row) => (row.grade_levels?.length ? <TestGradesBadge levels={row.grade_levels} /> : <span className="cell-sub">{t('grades.all')}</span>),
    },
    { key: 'status', header: t('teacher.common.status'), render: (row) => <Badge variant={STATUS_VARIANTS[row.status]}>{label(STATUS_LABELS, row.status)}</Badge> },
    { key: 'difficulty', header: t('teacher.common.difficulty'), render: (row) => <Badge variant={DIFFICULTY_VARIANTS[row.difficulty]}>{label(DIFFICULTY_LABELS, row.difficulty)}</Badge> },
    { key: 'duration_minutes', header: t('teacher.tests.colDuration'), sortable: true, className: 'is-num', render: (row) => t('teacher.tests.minutesShort', { n: row.duration_minutes }) },
    { key: 'questions_count', header: t('teacher.common.questions'), className: 'is-num', render: (row) => row.questions_count ?? 0 },
    { key: 'max_attempts', header: t('teacher.tests.colLimit'), className: 'is-num', render: (row) => (row.max_attempts === 0 ? t('teacher.common.unlimited') : row.max_attempts) },
    {
      key: 'attempts_count',
      header: t('teacher.tests.colSubmitted'),
      className: 'is-num',
      render: (row) =>
        (row.attempts_count ?? 0) > 0 ? (
          <Link to={`/teacher/tests/${row.id}?tab=results`} aria-label={t('teacher.tests.submittedAria', { title: row.title, count: row.attempts_count })}>
            {row.attempts_count}
          </Link>
        ) : (
          0
        ),
    },
    { key: 'created_at', header: t('teacher.tests.colCreated'), sortable: true, render: (row) => formatDate(row.created_at) },
    {
      key: 'actions',
      header: t('teacher.common.actions'),
      hideHeader: true,
      render: (row) => (
        <div className="row-actions">
          <Link to={`/teacher/tests/${row.id}`} className="btn btn--secondary btn--sm" aria-label={t('teacher.tests.openAria', { title: row.title })}>
            <FiExternalLink aria-hidden="true" />
            <span className="btn__label">{t('teacher.common.open')}</span>
          </Link>
          <CopyButton
            text={row.test_code}
            size="sm"
            label={t('teacher.common.code')}
            copiedLabel={t('common.copied')}
            ariaLabel={t('teacher.common.copyCodeAria', { code: row.test_code })}
            successMessage={t('teacher.common.codeCopied', { code: row.test_code })}
          />
          <Button variant="secondary" size="sm" icon={<FiCopy aria-hidden="true" />} onClick={() => setDuplicating(row)} aria-label={t('teacher.tests.duplicateAria', { title: row.title })}>
            {t('teacher.common.copy')}
          </Button>
          <Button variant="danger" size="sm" icon={<FiTrash2 aria-hidden="true" />} onClick={() => setDeleting(row)} aria-label={t('teacher.tests.deleteAria', { title: row.title })}>
            {t('teacher.common.delete')}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="admin-page">
      <PageHeader
        title={t('teacher.common.myTests')}
        description={t('teacher.tests.desc')}
        actions={
          <Link to="/teacher/tests/new" className="btn btn--primary btn--md">
            <FiPlus aria-hidden="true" />
            <span className="btn__label">{t('teacher.common.newTest')}</span>
          </Link>
        }
      />

      <div className="toolbar">
        <SearchInput label={t('teacher.tests.searchLabel')} placeholder={t('teacher.tests.searchPlaceholder')} value={filters.search} onChange={(search) => update({ search })} />
        <Select label={t('teacher.tests.byStatus')} hideLabel value={filters.status} onChange={(status) => update({ status })} options={STATUS_FILTER} />
        <Select label={t('teacher.tests.bySubject')} hideLabel value={filters.subject} onChange={(subject) => update({ subject })} options={subjectOptions} />
        <Select label={t('teacher.tests.byDifficulty')} hideLabel value={filters.difficulty} onChange={(difficulty) => update({ difficulty })} options={DIFFICULTY_FILTER} />
        <Select label={t('teacher.tests.byAccess')} hideLabel value={filters.access} onChange={(access) => update({ access })} options={ACCESS_FILTER} />
        <Select label={t('teacher.tests.byGrade')} hideLabel value={String(params.grade ?? '')} onChange={(grade) => update({ grade })} options={GRADE_FILTER} />
        <Select label={t('teacher.tests.byLanguage')} hideLabel value={params.language ?? ''} onChange={(language) => update({ language })} options={LANGUAGE_FILTER} />
      </div>

      {error ? (
        <ErrorState message={error.message} onRetry={handleRetry} />
      ) : (
        <>
          <DataTable
            caption={t('teacher.tests.caption')}
            columns={columns}
            rows={rows}
            loading={loading}
            ordering={filters.ordering}
            onOrderingChange={(ordering) => update({ ordering })}
            onRowClick={(t) => navigate(`/teacher/tests/${t.id}`)}
            emptyContent={
              <EmptyState
                icon={<FiClipboard />}
                title={hasFilters ? t('teacher.tests.nothingFound') : t('teacher.common.noTestsYet')}
                description={hasFilters ? t('teacher.tests.nothingFoundHint') : t('teacher.tests.emptyHint')}
                action={
                  !hasFilters ? (
                    <Link to="/teacher/tests/new" className="btn btn--primary btn--md">
                      <FiPlus aria-hidden="true" />
                      <span className="btn__label">{t('teacher.common.newTest')}</span>
                    </Link>
                  ) : null
                }
              />
            }
          />
          <Pagination
            page={filters.page}
            pageSize={filters.pageSize}
            count={count}
            disabled={loading}
            onPageChange={(page) => update({ page })}
            onPageSizeChange={(pageSize) => update({ pageSize })}
          />
        </>
      )}

      <ConfirmModal
        open={Boolean(deleting)}
        danger
        title={t('teacher.tests.deleteTitle')}
        confirmLabel={t('teacher.tests.deleteConfirm')}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
        getErrorMessage={errorWithHint}
      >
        {deleting && (
          <>
            <p>
              {tx('teacher.tests.deleteBody', { title: <strong>{deleting.title}</strong>, code: deleting.test_code })}
            </p>
            <p>{t('teacher.tests.deleteNote')}</p>
          </>
        )}
      </ConfirmModal>

      {duplicating && <DuplicateTestModal test={duplicating} onClose={() => setDuplicating(null)} />}
    </div>
  );
}
