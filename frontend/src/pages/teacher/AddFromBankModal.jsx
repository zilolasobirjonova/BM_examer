import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiPlus } from 'react-icons/fi';
import { addBankToTest, listBankQuestions, listBanks } from '../../api/banks';
import { Button, Checkbox, ErrorState, Modal, Pagination, SearchInput, Select, Skeleton } from '../../components/common';
import MathRenderer from '../../components/common/MathRenderer';
import useAsync from '../../hooks/useAsync';
import { errorWithHint } from '../../utils/extractApiError';
import { QUESTION_TYPE_LABELS, label } from '../../utils/labels';
import { formatPoints } from '../../utils/formatScore';
import './Teacher5b.css';

const PAGE_SIZE = 10;

/**
 * Test tafsilotidan: "Bankdan qo'shish". 1) bank tanlanadi, 2) savollar (sahifalangan, qidiruvli) tanlanadi,
 * 3) POST /question-banks/{id}/add-to-test/ — savollar testga NUSXALANADI (bank o'zgarmaydi). Faqat draft testda
 * (chaqiruvchi tekshiradi; backend ham 409 test_not_draft beradi). Tanlov sahifalar orasida saqlanadi.
 */
export default function AddFromBankModal({ test, onClose, onAdded }) {
  const [bankId, setBankId] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(() => new Set());
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  const banksState = useAsync((signal) => listBanks({ page_size: 200, ordering: 'name' }, { signal }), 'add-from-bank-banks');
  const banks = useMemo(() => banksState.data?.results ?? [], [banksState.data]);
  const bankOptions = useMemo(
    () => [
      { value: '', label: banksState.loading && !banksState.data ? 'Banklar yuklanmoqda…' : 'Bankni tanlang…' },
      ...banks.map((b) => ({ value: String(b.id), label: `${b.name} — ${b.subject_name} (${b.questions_count ?? 0} ta savol)` })),
    ],
    [banks, banksState.loading, banksState.data],
  );

  const params = { page, page_size: PAGE_SIZE, search };
  const qState = useAsync(
    (signal) => (bankId ? listBankQuestions(bankId, params, { signal }) : Promise.resolve(null)),
    JSON.stringify([bankId, params]),
  );
  const rows = qState.data?.results ?? [];
  const count = qState.data?.count ?? 0;

  const changeBank = (value) => {
    setBankId(value);
    setSelected(new Set());
    setSearch('');
    setPage(1);
    setProblem('');
  };
  const toggle = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const pageIds = rows.map((q) => q.id);
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const togglePage = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (allOnPage) pageIds.forEach((id) => next.delete(id));
      else pageIds.forEach((id) => next.add(id));
      return next;
    });

  const submit = async () => {
    if (saving || selected.size === 0) return;
    setSaving(true);
    setProblem('');
    try {
      const result = await addBankToTest(bankId, { testId: test.id, questionIds: [...selected] });
      onAdded(result.added ?? selected.size);
    } catch (err) {
      setProblem(errorWithHint(err));
      setSaving(false);
    }
  };
  const close = () => {
    if (!saving) onClose();
  };

  const noBanks = !banksState.loading && !banksState.error && banks.length === 0;

  return (
    <Modal
      open
      onClose={close}
      title="Bankdan savol qo'shish"
      size="lg"
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={saving}>
            Bekor qilish
          </Button>
          <Button icon={<FiPlus aria-hidden="true" />} onClick={submit} loading={saving} disabled={selected.size === 0}>
            {selected.size > 0 ? `Qo'shish (${selected.size})` : "Qo'shish"}
          </Button>
        </>
      }
    >
      <p className="field__hint">
        Tanlangan savollar variantlari bilan <strong>{test.title}</strong> testiga nusxalanadi; bankdagi savollar o&apos;zgarmaydi.
      </p>
      {problem && (
        <p className="form-banner" role="alert">
          {problem}
        </p>
      )}
      {banksState.error ? (
        <ErrorState compact message={banksState.error.message} onRetry={banksState.reload} />
      ) : noBanks ? (
        <p role="note">
          Savol banklaringiz yo&apos;q. <Link to="/teacher/banks">Savol banklari</Link> bo&apos;limida bank yarating.
        </p>
      ) : (
        <Select label="Savol banki" value={bankId} onChange={changeBank} options={bankOptions} data-autofocus />
      )}

      {bankId && (
        <div className="admin-section" aria-busy={qState.loading}>
          <div className="toolbar">
            <SearchInput
              label="Bank savollarini qidirish"
              placeholder="Savol matni bo'yicha…"
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
            />
          </div>
          {qState.error ? (
            <ErrorState compact message={qState.error.message} onRetry={qState.reload} />
          ) : qState.loading && !qState.data ? (
            <div role="status">
              <span className="sr-only">Savollar yuklanmoqda…</span>
              <Skeleton height={16} width="70%" />
              <Skeleton height={16} width="50%" style={{ marginTop: 8 }} />
            </div>
          ) : rows.length === 0 ? (
            <p role="note">{search ? 'Hech narsa topilmadi.' : "Bu bankda savollar yo'q."}</p>
          ) : (
            <>
              <Checkbox label="Shu sahifadagi hammasini tanlash" checked={allOnPage} onChange={togglePage} />
              <ul className="pick-list">
                {rows.map((q) => (
                  <li key={q.id} className="pick-list__item">
                    <Checkbox
                      label={<MathRenderer text={q.text} />}
                      checked={selected.has(q.id)}
                      onChange={() => toggle(q.id)}
                      hint={`${label(QUESTION_TYPE_LABELS, q.question_type)} • ${formatPoints(q.points)} ball`}
                    />
                  </li>
                ))}
              </ul>
              <p className="pick-list__meta" role="status" aria-live="polite">
                Tanlangan: {selected.size} ta
              </p>
              <Pagination page={page} pageSize={PAGE_SIZE} count={count} disabled={qState.loading} onPageChange={setPage} label="Bank savollari sahifalash" />
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
