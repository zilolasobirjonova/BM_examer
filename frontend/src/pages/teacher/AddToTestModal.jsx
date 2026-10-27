import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiCheckCircle, FiPlus } from 'react-icons/fi';
import { addBankToTest } from '../../api/banks';
import { listTests } from '../../api/tests';
import { Button, ErrorState, Modal, Select } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import { useI18n } from '../../i18n';
import { errorWithHint } from '../../utils/extractApiError';
import './Teacher5b.css';

/**
 * Tanlangan bank savollarini O'Z DRAFT testlaridan biriga NUSXALAYDI (POST /question-banks/{id}/add-to-test/).
 * Draft bo'lmasa backend 409 test_not_draft beradi (xabar modal ichida). Muvaffaqiyatda nusxalangan soni va testga havola.
 */
export default function AddToTestModal({ bank, questionIds, onClose, onDone }) {
  const { t, tx } = useI18n();
  const [testId, setTestId] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const [result, setResult] = useState(null); // { added, test }

  const testsState = useAsync((signal) => listTests({ status: 'draft', page_size: 100, ordering: '-created_at' }, { signal }), 'add-to-test-drafts');
  const tests = useMemo(() => testsState.data?.results ?? [], [testsState.data]);
  const options = useMemo(
    () => [
      { value: '', label: testsState.loading && !testsState.data ? t('teacher.addToTest.loadingTests') : t('teacher.addToTest.pickTest') },
      ...tests.map((row) => ({ value: String(row.id), label: `${row.title} (${row.test_code}) — ${t('teacher.detail.questionsCount', { count: row.questions_count ?? 0 })}` })),
    ],
    [tests, testsState.loading, testsState.data, t],
  );
  const total = questionIds.length;

  const submit = async () => {
    if (saving) return;
    if (!testId) {
      setProblem(t('teacher.addToTest.pickFirst'));
      return;
    }
    setSaving(true);
    setProblem('');
    try {
      const res = await addBankToTest(bank.id, { testId: Number(testId), questionIds });
      setResult({ added: res.added ?? total, test: tests.find((row) => String(row.id) === testId) });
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
      title={t('teacher.addToTest.title')}
      closeOnBackdrop={false}
      footer={
        result ? (
          <Button onClick={onClose}>{t('common.close')}</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={close} disabled={saving}>
              {t('common.cancel')}
            </Button>
            <Button icon={<FiPlus aria-hidden="true" />} onClick={submit} loading={saving} disabled={noDrafts || Boolean(testsState.error)}>
              {t('teacher.addToTest.add', { n: total })}
            </Button>
          </>
        )
      }
    >
      {result ? (
        <div className="add-success" role="status">
          <p>
            <FiCheckCircle aria-hidden="true" /> {tx('teacher.addToTest.success', { questions: <strong>{t('teacher.detail.questionsCount', { count: result.added })}</strong> })}
          </p>
          {result.test && (
            <Link to={`/teacher/tests/${result.test.id}`}>
              {t('teacher.addToTest.openTest', { title: result.test.title })}
            </Link>
          )}
        </div>
      ) : (
        <>
          <p className="field__hint">
            {tx('teacher.addToTest.hint', { bank: <strong>{bank.name}</strong>, questions: <strong>{t('teacher.detail.questionsCount', { count: total })}</strong> })}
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
              {tx('teacher.addToTest.noDrafts', { link: <Link to="/teacher/tests/new">{t('teacher.addToTest.noDraftsLink')}</Link> })}
            </p>
          ) : (
            <Select label={t('teacher.addToTest.draftTest')} value={testId} onChange={setTestId} options={options} data-autofocus />
          )}
        </>
      )}
    </Modal>
  );
}
