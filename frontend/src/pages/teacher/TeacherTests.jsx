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
import { errorWithHint } from '../../utils/extractApiError';
import { formatDate } from '../../utils/formatDate';
import { gradeOptions, parseGrade } from '../../utils/grades';
import { DIFFICULTY_LABELS, DIFFICULTY_VARIANTS, STATUS_LABELS, STATUS_VARIANTS, label } from '../../utils/labels';
import '../admin/Admin.css';
import './Teacher.css';

const STATUS_FILTER = [{ value: '', label: 'Barcha holatlar' }, ...Object.entries(STATUS_LABELS).map(([value, text]) => ({ value, label: text }))];
const DIFFICULTY_FILTER = [{ value: '', label: 'Barcha qiyinliklar' }, ...Object.entries(DIFFICULTY_LABELS).map(([value, text]) => ({ value, label: text }))];

const ACCESS_FILTER = [
  { value: '', label: 'Barcha kirish turlari' },
  { value: 'code', label: 'Kod bilan (hamma)' },
  { value: 'classes', label: 'Faqat sinflar' },
];

const GRADE_FILTER = gradeOptions('Barcha darajalar');
const LANGUAGE_FILTER = [{ value: '', label: 'Barcha tillar' }, ...Object.entries(LANGUAGE_LABELS).map(([value, text]) => ({ value, label: text }))];

const DEFAULT_FILTERS = { search: '', status: '', subject: '', difficulty: '', access: '', grade: '', language: '', ordering: '-created_at', page: 1, pageSize: 20 };

export default function TeacherTests() {
  useDocumentTitle('Testlarim');
  const navigate = useNavigate();
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);
  const [deleting, setDeleting] = useState(null);
  const [duplicating, setDuplicating] = useState(null);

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
    () => [{ value: '', label: 'Barcha fanlar' }, ...(subjectsState.data?.results ?? []).map((s) => ({ value: String(s.id), label: s.name }))],
    [subjectsState.data],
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
      if (err?.response?.status === 409) toast.error("Test o'chirilmadi: unda urinishlar bor");
      throw err;
    }
    setDeleting(null);
    toast.success(`"${target.title}" testi o'chirildi`);
    if (rows.length === 1 && filters.page > 1) update({ page: filters.page - 1 });
    else reload();
  };

  const columns = [
    {
      key: 'title',
      header: 'Nomi',
      sortable: true,
      className: 'wrap',
      render: (t) => (
        <>
          <Link to={`/teacher/tests/${t.id}`} className="cell-title">
            {t.title}
          </Link>
          <span className="cell-sub cell-mono">{t.test_code}</span>
          {(t.language || isOlympiad(t)) && (
            <span className="cell-sub">
              <OlympiadBadge test={t} /> <TestLanguageBadge language={t.language} level={t.language_level} />
            </span>
          )}
          {t.require_fullscreen && (
            <span className="cell-sub">
              <Badge variant="info">To&apos;liq ekran</Badge>
            </span>
          )}
        </>
      ),
    },
    { key: 'subject_name', header: 'Fan', className: 'wrap' },
    { key: 'access', header: 'Kirish', className: 'wrap', render: (t) => <AccessBadge test={t} /> },
    {
      key: 'grade_levels',
      header: 'Darajalar',
      className: 'wrap',
      render: (t) => (t.grade_levels?.length ? <TestGradesBadge levels={t.grade_levels} /> : <span className="cell-sub">Barcha sinflar</span>),
    },
    { key: 'status', header: 'Holati', render: (t) => <Badge variant={STATUS_VARIANTS[t.status]}>{label(STATUS_LABELS, t.status)}</Badge> },
    { key: 'difficulty', header: 'Qiyinlik', render: (t) => <Badge variant={DIFFICULTY_VARIANTS[t.difficulty]}>{label(DIFFICULTY_LABELS, t.difficulty)}</Badge> },
    { key: 'duration_minutes', header: 'Davomiyligi', sortable: true, className: 'is-num', render: (t) => `${t.duration_minutes} daq` },
    { key: 'questions_count', header: 'Savollar', className: 'is-num', render: (t) => t.questions_count ?? 0 },
    { key: 'max_attempts', header: 'Urinish limiti', className: 'is-num', render: (t) => (t.max_attempts === 0 ? 'Cheksiz' : t.max_attempts) },
    {
      key: 'attempts_count',
      header: 'Topshirilgan',
      className: 'is-num',
      render: (t) =>
        (t.attempts_count ?? 0) > 0 ? (
          <Link to={`/teacher/tests/${t.id}?tab=results`} aria-label={`${t.title}: ${t.attempts_count} ta topshirilgan urinish, natijalarni ko'rish`}>
            {t.attempts_count}
          </Link>
        ) : (
          0
        ),
    },
    { key: 'created_at', header: 'Yaratilgan', sortable: true, render: (t) => formatDate(t.created_at) },
    {
      key: 'actions',
      header: 'Amallar',
      hideHeader: true,
      render: (t) => (
        <div className="row-actions">
          <Link to={`/teacher/tests/${t.id}`} className="btn btn--secondary btn--sm" aria-label={`Ochish: ${t.title}`}>
            <FiExternalLink aria-hidden="true" />
            <span className="btn__label">Ochish</span>
          </Link>
          <CopyButton
            text={t.test_code}
            size="sm"
            label="Kod"
            copiedLabel="Nusxalandi"
            ariaLabel={`Test kodini nusxalash: ${t.test_code}`}
            successMessage={`Test kodi nusxalandi: ${t.test_code}`}
          />
          <Button variant="secondary" size="sm" icon={<FiCopy aria-hidden="true" />} onClick={() => setDuplicating(t)} aria-label={`Nusxa yaratish: ${t.title}`}>
            Nusxa
          </Button>
          <Button variant="danger" size="sm" icon={<FiTrash2 aria-hidden="true" />} onClick={() => setDeleting(t)} aria-label={`O'chirish: ${t.title}`}>
            O&apos;chirish
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="admin-page">
      <PageHeader
        title="Testlarim"
        description="O'zingiz yaratgan testlar: yarating, savollar qo'shing, faollashtiring va yakunlang."
        actions={
          <Link to="/teacher/tests/new" className="btn btn--primary btn--md">
            <FiPlus aria-hidden="true" />
            <span className="btn__label">Yangi test</span>
          </Link>
        }
      />

      <div className="toolbar">
        <SearchInput label="Testni qidirish" placeholder="Nomi yoki kodi (BM-…)" value={filters.search} onChange={(search) => update({ search })} />
        <Select label="Holat bo'yicha" hideLabel value={filters.status} onChange={(status) => update({ status })} options={STATUS_FILTER} />
        <Select label="Fan bo'yicha" hideLabel value={filters.subject} onChange={(subject) => update({ subject })} options={subjectOptions} />
        <Select label="Qiyinlik bo'yicha" hideLabel value={filters.difficulty} onChange={(difficulty) => update({ difficulty })} options={DIFFICULTY_FILTER} />
        <Select label="Kirish turi bo'yicha" hideLabel value={filters.access} onChange={(access) => update({ access })} options={ACCESS_FILTER} />
        <Select label="Sinf darajasi bo'yicha" hideLabel value={String(params.grade ?? '')} onChange={(grade) => update({ grade })} options={GRADE_FILTER} />
        <Select label="Til bo'yicha" hideLabel value={params.language ?? ''} onChange={(language) => update({ language })} options={LANGUAGE_FILTER} />
      </div>

      {error ? (
        <ErrorState message={error.message} onRetry={handleRetry} />
      ) : (
        <>
          <DataTable
            caption="Mening testlarim"
            columns={columns}
            rows={rows}
            loading={loading}
            ordering={filters.ordering}
            onOrderingChange={(ordering) => update({ ordering })}
            onRowClick={(t) => navigate(`/teacher/tests/${t.id}`)}
            emptyContent={
              <EmptyState
                icon={<FiClipboard />}
                title={hasFilters ? 'Hech narsa topilmadi' : "Hali test yaratmagansiz"}
                description={hasFilters ? "Qidiruv yoki filtrlarni o'zgartirib ko'ring." : "Birinchi testni \"Yangi test\" tugmasi orqali yarating."}
                action={
                  !hasFilters ? (
                    <Link to="/teacher/tests/new" className="btn btn--primary btn--md">
                      <FiPlus aria-hidden="true" />
                      <span className="btn__label">Yangi test</span>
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
        title="Testni o'chirish"
        confirmLabel="Ha, o'chirish"
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
        getErrorMessage={errorWithHint}
      >
        {deleting && (
          <>
            <p>
              <strong>{deleting.title}</strong> ({deleting.test_code}) testi va uning savollari o&apos;chiriladi. Amalni qaytarib bo&apos;lmaydi.
            </p>
            <p>O&apos;quvchilar urinish boshlagan bo&apos;lsa, test o&apos;chirilmaydi.</p>
          </>
        )}
      </ConfirmModal>

      {duplicating && <DuplicateTestModal test={duplicating} onClose={() => setDuplicating(null)} />}
    </div>
  );
}
