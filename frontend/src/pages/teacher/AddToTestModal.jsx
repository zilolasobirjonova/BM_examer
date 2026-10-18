import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiCheckCircle, FiPlus } from 'react-icons/fi';
import { addBankToTest } from '../../api/banks';
import { listTests } from '../../api/tests';
import { Button, ErrorState, Modal, Select } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import { errorWithHint } from '../../utils/extractApiError';
import './Teacher5b.css';

/**
 * Tanlangan bank savollarini O'Z DRAFT testlaridan biriga NUSXALAYDI (POST /question-banks/{id}/add-to-test/).
 * Draft bo'lmasa backend 409 test_not_draft beradi (xabar modal ichida). Muvaffaqiyatda nusxalangan soni va testga havola.
 */
export default function AddToTestModal({ bank, questionIds, onClose, onDone }) {
  const [testId, setTestId] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const [result, setResult] = useState(null); // { added, test }

  const testsState = useAsync((signal) => listTests({ status: 'draft', page_size: 100, ordering: '-created_at' }, { signal }), 'add-to-test-drafts');
  const tests = useMemo(() => testsState.data?.results ?? [], [testsState.data]);
  const options = useMemo(
    () => [
      { value: '', label: testsState.loading && !testsState.data ? 'Testlar yuklanmoqda…' : 'Testni tanlang…' },
      ...tests.map((t) => ({ value: String(t.id), label: `${t.title} (${t.test_code}) — ${t.questions_count ?? 0} ta savol` })),
    ],
    [tests, testsState.loading, testsState.data],
  );
  const total = questionIds.length;

  const submit = async () => {
    if (saving) return;
    if (!testId) {
      setProblem('Avval testni tanlang.');
      return;
    }
    setSaving(true);
    setProblem('');
    try {
      const res = await addBankToTest(bank.id, { testId: Number(testId), questionIds });
      setResult({ added: res.added ?? total, test: tests.find((t) => String(t.id) === testId) });
      onDone?.(res.added ?? total);
    } catch (err) {
      setProblem(errorWithHint(err));
    } finally {
      setSaving(false);
    }
  };
  const close = () => {
    if (!saving) onClose();
  };

  const noDrafts = !testsState.loading && !testsState.error && tests.length === 0;

  return (
    <Modal
      open
      onClose={close}
      title="Testga qo'shish"
      closeOnBackdrop={false}
      footer={
        result ? (
          <Button onClick={onClose}>Yopish</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={close} disabled={saving}>
              Bekor qilish
            </Button>
            <Button icon={<FiPlus aria-hidden="true" />} onClick={submit} loading={saving} disabled={noDrafts || Boolean(testsState.error)}>
              {`Qo'shish (${total})`}
            </Button>
          </>
        )
      }
    >
      {result ? (
        <div className="add-success" role="status">
          <p>
            <FiCheckCircle aria-hidden="true" /> <strong>{result.added} ta savol</strong> testga nusxalandi.
          </p>
          {result.test && (
            <Link to={`/teacher/tests/${result.test.id}`}>
              {result.test.title} testini ochish
            </Link>
          )}
        </div>
      ) : (
        <>
          <p className="field__hint">
            <strong>{bank.name}</strong> bankidan tanlangan <strong>{total} ta savol</strong> variantlari bilan testga nusxalanadi (bank o&apos;zgarmaydi). Faqat qoralama holatidagi testlar ko&apos;rsatiladi.
          </p>
          {problem && (
            <p className="form-banner" role="alert">
              {problem}
            </p>
          )}
          {testsState.error ? (
            <ErrorState compact message={testsState.error.message} onRetry={testsState.reload} />
          ) : noDrafts ? (
            <p role="note">
              Qoralama holatidagi testingiz yo&apos;q. Savollar faqat qoralama testga qo&apos;shiladi — avval{' '}
              <Link to="/teacher/tests/new">yangi test yarating</Link>.
            </p>
          ) : (
            <Select label="Qoralama test" value={testId} onChange={setTestId} options={options} data-autofocus />
          )}
        </>
      )}
    </Modal>
  );
}
