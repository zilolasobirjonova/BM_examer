import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiEdit2, FiHelpCircle, FiList, FiPlus, FiSend, FiTrash2, FiUpload } from 'react-icons/fi';
import { deleteBank, getBank, listBankQuestions, reorderBankQuestions } from '../../api/banks';
import { deleteQuestion, duplicateQuestion } from '../../api/questions';
import { Badge, Button, Checkbox, ConfirmModal, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, Select, Skeleton } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { errorWithHint } from '../../utils/extractApiError';
import { fetchAll, lastPageAfterAdd } from '../../utils/fetchAll';
import { DIFFICULTY_LABELS, QUESTION_TYPE_LABELS } from '../../utils/labels';
import AddToTestModal from './AddToTestModal';
import BankFormModal from './BankFormModal';
import ImportModal from './ImportModal';
import QuestionCard from './QuestionCard';
import QuestionEditorModal from './QuestionEditorModal';
import QuestionReorder from './QuestionReorder';
import '../admin/Admin.css';
import './Teacher.css';
import './Teacher5b.css';

const TYPE_FILTER = [{ value: '', label: 'Barcha turlar' }, ...Object.entries(QUESTION_TYPE_LABELS).map(([value, text]) => ({ value, label: text }))];
const DIFFICULTY_FILTER = [{ value: '', label: 'Barcha qiyinliklar' }, ...Object.entries(DIFFICULTY_LABELS).map(([value, text]) => ({ value, label: text }))];
const INITIAL = { search: '', type: '', difficulty: '', page: 1, pageSize: 20 };
const MAX_ADD = 1000; // backend add-to-test: question_ids <= 1000

export default function TeacherBankDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const bankState = useAsync((signal) => getBank(id, { signal }), String(id));
  const bank = bankState.data && String(bankState.data.id) === String(id) ? bankState.data : null;
  useDocumentTitle(bank ? `${bank.name} — savol banki` : 'Savol banki');

  const [filters, setFilters] = useState(INITIAL);
  const [selected, setSelected] = useState(() => new Set());
  const [editorFor, setEditorFor] = useState(undefined);
  const [deleting, setDeleting] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [bankForm, setBankForm] = useState(false);
  const [deletingBank, setDeletingBank] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState(null);
  const focusIdRef = useRef(null);

  const update = (patch) => setFilters((f) => ({ ...f, page: 1, ...patch }));
  const params = { page: filters.page, page_size: filters.pageSize, search: filters.search, question_type: filters.type, difficulty: filters.difficulty };
  const qState = useAsync((signal) => listBankQuestions(id, params, { signal }), JSON.stringify([id, params]));
  const rows = useMemo(() => qState.data?.results ?? [], [qState.data]);
  const count = qState.data?.count ?? 0;
  const hasFilters = Boolean(filters.search || filters.type || filters.difficulty);
  const offset = (filters.page - 1) * filters.pageSize;

  const refresh = useCallback(() => {
    qState.reload();
    bankState.reload();
  }, [qState, bankState]);

  // Nusxa bank OXIRIGA qo'shiladi: filtrsiz oxirgi sahifaga o'tib, yangi savolga skroll/fokus qilamiz.
  const onDuplicate = useCallback(
    async (q) => {
      if (duplicatingId) return;
      setDuplicatingId(q.id);
      try {
        const copy = await duplicateQuestion(q.id);
        toast.success("Savol nusxalandi: bank oxiriga qo'shildi");
        const total = bankState.data?.questions_count ?? count;
        setFilters((f) => ({ ...INITIAL, pageSize: f.pageSize, page: lastPageAfterAdd(total, f.pageSize) }));
        focusIdRef.current = copy?.id ?? null;
        refresh();
      } catch (err) {
        toast.error(`Nusxalanmadi: ${errorWithHint(err)}`);
      } finally {
        setDuplicatingId(null);
      }
    },
    [duplicatingId, bankState.data, count, refresh],
  );

  useEffect(() => {
    const focusId = focusIdRef.current;
    if (focusId == null || qState.loading) return;
    const el = document.getElementById(`qcard-${focusId}`);
    if (!el) return;
    el.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    el.focus({ preventScroll: true });
    focusIdRef.current = null;
  }, [rows, qState.loading]);

  const onEdit = useCallback((q) => setEditorFor(q), []);
  const onDelete = useCallback((q) => setDeleting(q), []);
  const onToggle = useCallback(
    (qid) =>
      setSelected((prev) => {
        const next = new Set(prev);
        if (next.has(qid)) next.delete(qid);
        else next.add(qid);
        return next;
      }),
    [],
  );

  const pageIds = rows.map((q) => q.id);
  const allOnPage = pageIds.length > 0 && pageIds.every((qid) => selected.has(qid));
  const togglePage = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (allOnPage) pageIds.forEach((qid) => next.delete(qid));
      else pageIds.forEach((qid) => next.add(qid));
      return next;
    });

  const onSaved = (saved, { isNew, partial, addAnother } = {}) => {
    refresh();
    if (partial) return;
    toast.success(isNew ? "Savol bankka qo'shildi" : 'Savol saqlandi');
    if (!addAnother) setEditorFor(undefined);
  };

  const confirmDelete = async () => {
    const target = deleting;
    await deleteQuestion(target.id);
    setDeleting(null);
    setSelected((prev) => {
      const next = new Set(prev);
      next.delete(target.id);
      return next;
    });
    toast.success("Savol o'chirildi");
    if (rows.length === 1 && filters.page > 1) setFilters((f) => ({ ...f, page: f.page - 1 }));
    refresh();
  };

  const confirmDeleteBank = async () => {
    await deleteBank(bank.id);
    setDeletingBank(false);
    toast.success(`"${bank.name}" banki o'chirildi`);
    navigate('/teacher/banks');
  };

  const list = useMemo(
    () =>
      rows.map((q, i) => (
        <QuestionCard key={q.id} question={q} number={offset + i + 1} editable onEdit={onEdit} onDelete={onDelete} onDuplicate={onDuplicate} duplicating={duplicatingId === q.id} selectable selected={selected.has(q.id)} onToggle={onToggle} />
      )),
    [rows, offset, onEdit, onDelete, onDuplicate, duplicatingId, selected, onToggle],
  );

  const back = { to: '/teacher/banks', label: 'Savol banki' };

  if (bankState.error && !bank) {
    const notFound = bankState.error.status === 404;
    return (
      <div className="admin-page">
        <PageHeader title="Savol banki" back={back} />
        <ErrorState
          title={notFound ? 'Bank topilmadi' : "Bankni yuklab bo'lmadi"}
          message={notFound ? 'Bunday bank mavjud emas yoki u sizga tegishli emas.' : bankState.error.message}
          onRetry={notFound ? undefined : bankState.reload}
        />
      </div>
    );
  }

  if (!bank) {
    return (
      <div className="admin-page" aria-busy="true">
        <PageHeader title="Bank yuklanmoqda…" back={back} />
        <div className="card" role="status">
          <span className="sr-only">Bank yuklanmoqda…</span>
          <Skeleton height={18} width="40%" />
          <Skeleton height={14} style={{ marginTop: 14 }} />
        </div>
      </div>
    );
  }

  const tooMany = selected.size > MAX_ADD;
  return (
    <div className="admin-page">
      <PageHeader
        title={bank.name}
        back={back}
        description={
          <>
            <Badge variant="primary">{bank.subject_name}</Badge> <span>{bank.questions_count ?? 0} ta savol</span>
          </>
        }
        actions={
          <div className="status-actions">
            <Button variant="secondary" icon={<FiEdit2 aria-hidden="true" />} onClick={() => setBankForm(true)}>
              Tahrirlash
            </Button>
            <Button variant="danger" icon={<FiTrash2 aria-hidden="true" />} onClick={() => setDeletingBank(true)}>
              O&apos;chirish
            </Button>
          </div>
        }
      />

      <div className="q-actions">
        <Button icon={<FiPlus aria-hidden="true" />} onClick={() => setEditorFor(null)}>
          Savol qo&apos;shish
        </Button>
        <Button variant="secondary" icon={<FiUpload aria-hidden="true" />} onClick={() => setImportOpen(true)}>
          Excel&apos;dan import
        </Button>
        {(bank.questions_count ?? 0) > 1 && (
          <Button variant="secondary" icon={<FiList aria-hidden="true" />} onClick={() => setReordering(true)}>
            Tartibni o&apos;zgartirish
          </Button>
        )}
      </div>

      {reordering && (
        <QuestionReorder
          title="Bank savollari tartibi"
          load={(signal) => fetchAll((page, page_size) => listBankQuestions(bank.id, { page, page_size }, { signal }))}
          save={(ids) => reorderBankQuestions(bank.id, ids)}
          onClose={(saved) => {
            setReordering(false);
            if (saved) refresh();
          }}
        />
      )}

      {!reordering && (
      <>
      <div className="toolbar">
        <SearchInput label="Bank savollarini qidirish" placeholder="Savol matni bo'yicha…" onChange={(search) => update({ search })} />
        <Select label="Tur bo'yicha" hideLabel value={filters.type} onChange={(type) => update({ type })} options={TYPE_FILTER} />
        <Select label="Qiyinlik bo'yicha" hideLabel value={filters.difficulty} onChange={(difficulty) => update({ difficulty })} options={DIFFICULTY_FILTER} />
      </div>

      {qState.error ? (
        <ErrorState
          message={qState.error.message}
          onRetry={() => (qState.error.status === 404 && filters.page > 1 ? setFilters((f) => ({ ...f, page: 1 })) : qState.reload())}
        />
      ) : qState.loading && !qState.data ? (
        <div className="card" role="status">
          <span className="sr-only">Savollar yuklanmoqda…</span>
          <Skeleton height={18} width="70%" />
          <Skeleton height={14} width="50%" style={{ marginTop: 12 }} />
        </div>
      ) : rows.length === 0 ? (
        <div className="card">
          <EmptyState
            compact
            icon={<FiHelpCircle />}
            title={hasFilters ? 'Hech narsa topilmadi' : "Bu bankda hali savollar yo'q"}
            description={hasFilters ? "Qidiruv yoki filtrlarni o'zgartirib ko'ring." : "\"Savol qo'shish\" tugmasi bilan yoki Excel'dan import qilib boshlang."}
          />
        </div>
      ) : (
        <>
          <div className="bank-select-bar">
            <Checkbox label="Shu sahifadagi hammasini tanlash" checked={allOnPage} onChange={togglePage} />
            {selected.size > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                Tanlovni tozalash
              </Button>
            )}
            <span className="bank-select-bar__count" role="status" aria-live="polite">
              Tanlangan: {selected.size} ta
            </span>
            <Button icon={<FiSend aria-hidden="true" />} onClick={() => setAddOpen(true)} disabled={selected.size === 0 || tooMany} aria-describedby={tooMany ? 'too-many' : undefined}>
              {selected.size > 0 ? `Testga qo'shish (${selected.size})` : "Testga qo'shish"}
            </Button>
            {tooMany && (
              <p id="too-many" className="field__error" role="alert">
                Bir martada ko&apos;pi bilan {MAX_ADD} ta savol qo&apos;shiladi.
              </p>
            )}
          </div>
          <ol className={`qlist ${qState.loading ? 'is-refreshing' : ''}`}>{list}</ol>
          <Pagination
            page={filters.page}
            pageSize={filters.pageSize}
            count={count}
            disabled={qState.loading}
            onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
            onPageSizeChange={(pageSize) => update({ pageSize })}
            label="Savollar sahifalash"
          />
        </>
      )}
      </>
      )}

      {editorFor !== undefined && (
        <QuestionEditorModal key={editorFor?.id ?? 'new'} bankId={bank.id} question={editorFor} onClose={() => setEditorFor(undefined)} onSaved={onSaved} />
      )}
      {importOpen && (
        <ImportModal
          bankId={bank.id}
          onClose={() => setImportOpen(false)}
          onImported={(created) => {
            setImportOpen(false);
            toast.success(created === 1 ? '1 ta savol import qilindi' : `${created} ta savol import qilindi`);
            refresh();
          }}
        />
      )}
      {addOpen && <AddToTestModal bank={bank} questionIds={[...selected]} onClose={() => setAddOpen(false)} onDone={() => setSelected(new Set())} />}
      {bankForm && (
        <BankFormModal
          bank={bank}
          onClose={() => setBankForm(false)}
          onSaved={() => {
            setBankForm(false);
            toast.success('Bank saqlandi');
            bankState.reload();
          }}
        />
      )}

      <ConfirmModal open={Boolean(deleting)} danger title="Savolni o'chirish" confirmLabel="Ha, o'chirish" onConfirm={confirmDelete} onCancel={() => setDeleting(null)} getErrorMessage={errorWithHint}>
        {deleting && <p>Savol bankdan o&apos;chiriladi. Testlarga avval nusxalangan savollar o&apos;chmaydi.</p>}
      </ConfirmModal>
      <ConfirmModal open={deletingBank} danger title="Bankni o'chirish" confirmLabel="Ha, o'chirish" onConfirm={confirmDeleteBank} onCancel={() => setDeletingBank(false)} getErrorMessage={errorWithHint}>
        <p>
          <strong>{bank.name}</strong> banki va undagi {bank.questions_count ?? 0} ta savol o&apos;chiriladi. Amalni qaytarib bo&apos;lmaydi.
        </p>
      </ConfirmModal>
    </div>
  );
}
