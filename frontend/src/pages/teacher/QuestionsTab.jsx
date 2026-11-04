import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useSearchParams } from 'react-router-dom';
import { FiCheckSquare, FiDatabase, FiHelpCircle, FiList, FiLock, FiPlus, FiUpload } from 'react-icons/fi';
import { deleteQuestion, duplicateQuestion } from '../../api/questions';
import { getAnswerKeySummary, listTestQuestions, reorderTestQuestions } from '../../api/tests';
import { Button, ConfirmModal, EmptyState, ErrorState, Pagination, SearchInput, Select, Skeleton } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import { useT } from '../../i18n';
import { errorWithHint } from '../../utils/extractApiError';
import { fetchAll, lastPageAfterAdd } from '../../utils/fetchAll';
import { DIFFICULTY_LABELS, QUESTION_TYPE_LABELS } from '../../utils/labels';
import AddFromBankModal from './AddFromBankModal';
import AnswerKeyModal from './AnswerKeyModal';
import ExportMenu from './ExportMenu';
import ImportModal from './ImportModal';
import QuestionCard from './QuestionCard';
import QuestionEditorModal from './QuestionEditorModal';
import QuestionReorder from './QuestionReorder';
import TotalPoints from './TotalPoints';
import './Teacher5b.css';
import './AnswerKey.css';

const INITIAL = { search: '', type: '', difficulty: '', page: 1, pageSize: 20 };

/**
 * "Savollar" tabi. Savollarni o'zgartirish FAQAT draft testda (backend ham 409 test_not_draft beradi).
 * Filtr/sahifa holati shu komponentda (URL'da emas): tab ichidagi ikkinchi darajali holat, sahifa filtrlari
 * (Testlar ro'yxati) URL'da. `onChanged` — savollar soni o'zgargani (sarlavhani yangilash uchun).
 */
export default function QuestionsTab({ test, onChanged }) {
  const t = useT();
  const TYPE_FILTER = [{ value: '', label: t('questions.tab.allTypes') }, ...Object.entries(QUESTION_TYPE_LABELS).map(([value, text]) => ({ value, label: text }))];
  const DIFFICULTY_FILTER = [{ value: '', label: t('teacher.tests.allDifficulties') }, ...Object.entries(DIFFICULTY_LABELS).map(([value, text]) => ({ value, label: text }))];
  const editable = test.status === 'draft';
  const [filters, setFilters] = useState(INITIAL);
  const [editorFor, setEditorFor] = useState(undefined); // undefined = yopiq, null = yangi, obyekt = tahrirlash
  const [deleting, setDeleting] = useState(null);
  // `?import=1` ("Yaratish va fayldan yuklash"dan keyin): import oynasini bir marta ochamiz va parametrni darhol tozalaymiz.
  const [searchParams, setSearchParams] = useSearchParams();
  const [importOpen, setImportOpen] = useState(() => editable && searchParams.get('import') === '1');
  useEffect(() => {
    if (searchParams.get('import') !== null) {
      setSearchParams(
        (prev) => {
          const out = new URLSearchParams(prev);
          out.delete('import');
          return out;
        },
        { replace: true },
      );
    }
  }, [searchParams, setSearchParams]);
  const [bankOpen, setBankOpen] = useState(false);
  const [keyOpen, setKeyOpen] = useState(false); // "Javoblar kaliti" oynasi (javobsiz Word importdan keyin avtomatik ochiladi)
  const [reordering, setReordering] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState(null);
  const focusIdRef = useRef(null); // nusxalangan savol: ro'yxat yangilangach unga skroll/fokus

  const update = (patch) => setFilters((f) => ({ ...f, page: 1, ...patch }));
  const params = {
    page: filters.page,
    page_size: filters.pageSize,
    search: filters.search,
    question_type: filters.type,
    difficulty: filters.difficulty,
  };
  const { data, error, loading, reload } = useAsync((signal) => listTestQuestions(test.id, params, { signal }), JSON.stringify([test.id, params]));

  const rows = useMemo(() => data?.results ?? [], [data]);
  const count = data?.count ?? 0;
  const hasFilters = Boolean(filters.search || filters.type || filters.difficulty);
  const offset = (filters.page - 1) * filters.pageSize;

  const [pointsVersion, setPointsVersion] = useState(0);
  const refresh = useCallback(() => {
    setPointsVersion((v) => v + 1);
    reload();
    onChanged?.();
  }, [reload, onChanged]);

  // Javobsiz savollar soni (butun test bo'yicha, sahifalardan qat'i nazar): faqat draft testda ma'noli.
  const { data: keySummary } = useAsync(
    (signal) => (editable ? getAnswerKeySummary(test.id, { signal }) : Promise.resolve(null)),
    `answer-key-summary:${test.id}:${editable}:${pointsVersion}`,
  );
  const pendingCount = editable ? (keySummary?.needs_answers_count ?? 0) : 0;

  const handleRetry = () => {
    if (error?.status === 404 && filters.page > 1) setFilters((f) => ({ ...f, page: 1 }));
    else reload();
  };

  // Nusxa: savol ro'yxat OXIRIGA qo'shiladi -> filtrsiz oxirgi sahifaga o'tamiz va yangi savolga skroll/fokus qilamiz.
  const onDuplicate = useCallback(
    async (q) => {
      if (duplicatingId) return;
      setDuplicatingId(q.id);
      try {
        const copy = await duplicateQuestion(q.id);
        toast.success(t('questions.tab.duplicated'));
        const total = test.questions_count ?? count;
        setFilters((f) => ({ ...INITIAL, pageSize: f.pageSize, page: lastPageAfterAdd(total, f.pageSize) }));
        focusIdRef.current = copy?.id ?? null;
        refresh();
      } catch (err) {
        toast.error(t('questions.tab.duplicateFailed', { error: errorWithHint(err) }));
      } finally {
        setDuplicatingId(null);
      }
    },
    [duplicatingId, test.questions_count, count, refresh, t],
  );

  useEffect(() => {
    const focusId = focusIdRef.current;
    if (focusId == null || loading) return;
    const el = document.getElementById(`qcard-${focusId}`);
    if (!el) return;
    el.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    el.focus({ preventScroll: true });
    focusIdRef.current = null;
  }, [rows, loading]);

  const onEdit = useCallback((q) => setEditorFor(q), []);
  const onDelete = useCallback((q) => setDeleting(q), []);

  const onSaved = (saved, { isNew, partial, addAnother } = {}) => {
    refresh();
    if (partial) return; // rasm xatosi: oyna ochiq qoladi, ro'yxat orqada yangilanadi
    toast.success(isNew ? t('questions.tab.added') : t('questions.tab.saved'));
    if (!addAnother) setEditorFor(undefined);
  };

  const onImported = (created, result) => {
    setImportOpen(false);
    toast.success(t('questions.tab.imported', { count: created }));
    refresh();
    // Javobsiz Word import: to'g'ri javoblar yo'q -> darhol "Javoblar kaliti" oynasi
    if (result?.needs_answers_count > 0) setKeyOpen(true);
  };

  const onKeyClosed = (saved) => {
    setKeyOpen(false);
    if (saved) refresh();
  };

  const onAddedFromBank = (added) => {
    setBankOpen(false);
    toast.success(t('questions.tab.addedFromBank', { count: added }));
    if (filters.page !== 1) setFilters((f) => ({ ...f, page: 1 }));
    refresh();
  };

  const confirmDelete = async () => {
    const target = deleting;
    await deleteQuestion(target.id);
    setDeleting(null);
    toast.success(t('questions.tab.deleted'));
    if (rows.length === 1 && filters.page > 1) setFilters((f) => ({ ...f, page: f.page - 1 }));
    else reload();
    onChanged?.();
  };

  const list = useMemo(
    () =>
      rows.map((q, i) => (
        <QuestionCard
          key={q.id}
          question={q}
          number={offset + i + 1}
          editable={editable}
          onEdit={onEdit}
          onDelete={onDelete}
          onDuplicate={editable ? onDuplicate : undefined}
          duplicating={duplicatingId === q.id}
        />
      )),
    [rows, offset, editable, onEdit, onDelete, onDuplicate, duplicatingId],
  );

  return (
    <section className="admin-section" aria-label={t('teacher.common.questions')} aria-busy={loading}>
      {!editable && (
        <p className="form-note-box" role="note">
          <FiLock aria-hidden="true" />
          <span>{t('questions.tab.draftOnly')}</span>
        </p>
      )}

      {data && count > 0 && (
        <TotalPoints
          testId={test.id}
          version={`${pointsVersion}:${test.questions_count}`}
          known={!hasFilters && count === rows.length ? rows : undefined}
        />
      )}

      {pendingCount > 0 && (
        <div className="ak-banner" role="status" data-testid="pending-banner">
          <p className="ak-banner__text">{t('questions.tab.pendingBanner', { count: pendingCount })}</p>
          <Button size="sm" icon={<FiCheckSquare aria-hidden="true" />} onClick={() => setKeyOpen(true)}>
            {t('questions.tab.fillAnswers')}
          </Button>
        </div>
      )}

      <div className="q-actions">
        {editable && (
          <>
            <Button icon={<FiPlus aria-hidden="true" />} onClick={() => setEditorFor(null)}>
              {t('questions.tab.add')}
            </Button>
            <Button variant="secondary" icon={<FiUpload aria-hidden="true" />} onClick={() => setImportOpen(true)}>
              {t('questions.tab.import')}
            </Button>
            <Button variant="secondary" icon={<FiDatabase aria-hidden="true" />} onClick={() => setBankOpen(true)}>
              {t('questions.tab.fromBank')}
            </Button>
          </>
        )}
        {editable && (test.questions_count ?? 0) > 0 && (
          <Button variant="secondary" icon={<FiCheckSquare aria-hidden="true" />} onClick={() => setKeyOpen(true)}>
            {t('questions.tab.answerKey')}
          </Button>
        )}
        {editable && (test.questions_count ?? 0) > 1 && (
          <Button variant="secondary" icon={<FiList aria-hidden="true" />} onClick={() => setReordering(true)}>
            {t('questions.tab.reorder')}
          </Button>
        )}
        <ExportMenu test={test} />
      </div>

      {reordering && (
        <QuestionReorder
          title={t('questions.reorder.title')}
          load={(signal) => fetchAll((page, page_size) => listTestQuestions(test.id, { page, page_size }, { signal }))}
          save={(ids) => reorderTestQuestions(test.id, ids)}
          onClose={(saved) => {
            setReordering(false);
            if (saved) refresh();
          }}
        />
      )}

      {!reordering && (
        <>
      <div className="toolbar">
        <SearchInput label={t('questions.tab.searchLabel')} placeholder={t('questions.tab.searchPlaceholder')} onChange={(search) => update({ search })} />
        <Select label={t('questions.tab.byType')} hideLabel value={filters.type} onChange={(type) => update({ type })} options={TYPE_FILTER} />
        <Select label={t('teacher.tests.byDifficulty')} hideLabel value={filters.difficulty} onChange={(difficulty) => update({ difficulty })} options={DIFFICULTY_FILTER} />
      </div>

      {error ? (
        <ErrorState message={error.message} onRetry={handleRetry} />
      ) : loading && !data ? (
        <div className="card" role="status">
          <span className="sr-only">{t('questions.tab.loading')}</span>
          <Skeleton height={18} width="70%" />
          <Skeleton height={14} width="50%" style={{ marginTop: 12 }} />
          <Skeleton height={14} width="40%" style={{ marginTop: 8 }} />
        </div>
      ) : rows.length === 0 ? (
        <div className="card">
          <EmptyState
            compact
            icon={<FiHelpCircle />}
            title={hasFilters ? t('teacher.tests.nothingFound') : t('questions.tab.empty')}
            description={
              hasFilters
                ? t('teacher.tests.nothingFoundHint')
                : editable
                  ? t('questions.tab.emptyHint')
                  : undefined
            }
          />
        </div>
      ) : (
        <>
          <ol className={`qlist ${loading ? 'is-refreshing' : ''}`}>{list}</ol>
          <Pagination
            page={filters.page}
            pageSize={filters.pageSize}
            count={count}
            disabled={loading}
            onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
            onPageSizeChange={(pageSize) => update({ pageSize })}
            label={t('questions.tab.paginationLabel')}
          />
        </>
      )}
        </>
      )}

      {editorFor !== undefined && (
        <QuestionEditorModal key={editorFor?.id ?? 'new'} testId={test.id} question={editorFor} onClose={() => setEditorFor(undefined)} onSaved={onSaved} />
      )}
      {bankOpen && <AddFromBankModal test={test} onClose={() => setBankOpen(false)} onAdded={onAddedFromBank} />}
      {importOpen && <ImportModal testId={test.id} onClose={() => setImportOpen(false)} onImported={onImported} />}
      {keyOpen && <AnswerKeyModal testId={test.id} onClose={onKeyClosed} />}

      <ConfirmModal
        open={Boolean(deleting)}
        danger
        title={t('questions.tab.deleteTitle')}
        confirmLabel={t('teacher.tests.deleteConfirm')}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
        getErrorMessage={errorWithHint}
      >
        {deleting && <p>{t('questions.tab.deleteBody')}</p>}
      </ConfirmModal>
    </section>
  );
}
