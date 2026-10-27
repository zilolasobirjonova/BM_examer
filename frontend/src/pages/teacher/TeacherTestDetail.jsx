import { useCallback, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiCheckCircle, FiCopy, FiPlay, FiTrash2 } from 'react-icons/fi';
import { activateTest, completeTest, deleteTest, getTest } from '../../api/tests';
import AccessBadge from '../../components/classes/AccessBadge';
import { TestGradesBadge } from '../../components/grades/GradeBadge';
import { OlympiadBadge, TestLanguageBadge } from '../../components/language/LanguageBadge';
import AccessCard from '../../components/classes/AccessCard';
import { Badge, Button, ConfirmModal, CopyButton, ErrorState, PageHeader, Skeleton, Tabs } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { useI18n } from '../../i18n';
import { classNamesText } from '../../utils/classes';
import { errorWithHint, parseApiError } from '../../utils/extractApiError';
import { DIFFICULTY_LABELS, DIFFICULTY_VARIANTS, STATUS_LABELS, STATUS_VARIANTS, label } from '../../utils/labels';
import { isOlympiad } from '../../utils/languageLevels';
import QuestionsTab from './QuestionsTab';
import DuplicateTestModal from './DuplicateTestModal';
import QuestionsAnalysisTab from './QuestionsAnalysisTab';
import ResultsTab from './ResultsTab';
import TestForm from './TestForm';
import '../admin/Admin.css';
import './Teacher.css';

const TAB_IDS = ['questions', 'results', 'analysis', 'settings'];

function TestSummary({ test }) {
  const { t } = useI18n();
  return (
    <ul className="test-chips" aria-label={t('teacher.detail.summaryAria')}>
      <li>
        <Badge variant={STATUS_VARIANTS[test.status]}>{label(STATUS_LABELS, test.status)}</Badge>
      </li>
      <li>
        <Badge variant={DIFFICULTY_VARIANTS[test.difficulty]}>{label(DIFFICULTY_LABELS, test.difficulty)}</Badge>
      </li>
      <li>
        <AccessBadge test={test} />
      </li>
      {test.grade_levels?.length > 0 && (
        <li>
          <TestGradesBadge levels={test.grade_levels} />
        </li>
      )}
      {(test.language || isOlympiad(test)) && (
        <li>
          <OlympiadBadge test={test} /> <TestLanguageBadge language={test.language} level={test.language_level} />
        </li>
      )}
      <li>{test.subject_name}</li>
      <li>{t('teacher.detail.minutes', { count: test.duration_minutes })}</li>
      <li>{t('teacher.detail.questionsCount', { count: test.questions_count ?? 0 })}</li>
      <li>{test.max_attempts === 0 ? t('teacher.detail.unlimitedAttempts') : t('teacher.detail.attemptsCount', { count: test.max_attempts })}</li>
      {test.require_fullscreen && (
        <li>
          <Badge variant="info">{t('teacher.common.fullscreen')}</Badge>
        </li>
      )}
    </ul>
  );
}

function CodeCard({ code, classesOnly }) {
  const { t } = useI18n();
  return (
    <section className="card card--accent code-card" aria-labelledby="code-card-title">
      <h2 id="code-card-title" className="code-card__label">
        {t('teacher.detail.codeTitle')}
      </h2>
      <div className="code-card__row">
        <code className="code-card__value" data-testid="test-code">
          {code}
        </code>
        <CopyButton text={code} label={t('common.copy')} successMessage={t('teacher.detail.codeCopied')} ariaLabel={t('teacher.common.copyCodeAria', { code })} />
      </div>
      <p className="code-card__hint">
        {classesOnly ? t('teacher.detail.codeHintClasses') : t('teacher.detail.codeHint')}
      </p>
    </section>
  );
}

export default function TeacherTestDetail() {
  const { t, tx } = useI18n();
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data, error, reload } = useAsync((signal) => getTest(id, { signal }), String(id));
  const test = data && String(data.id) === String(id) ? data : null;
  const [dialog, setDialog] = useState(null); // 'activate' | 'complete' | 'delete'
  useDocumentTitle(test ? t('teacher.detail.docTitle', { title: test.title }) : t('common.test'));

  const tab = TAB_IDS.includes(searchParams.get('tab')) ? searchParams.get('tab') : 'questions';
  const setTab = (next) =>
    setSearchParams(
      (prev) => {
        const out = new URLSearchParams(prev);
        if (next === 'questions') out.delete('tab');
        else out.set('tab', next);
        // Natijalar / savollar tahlili filtrlari (search/ordering/page/class) tab almashganda URL'da qolmasin (ordering qiymatlari ikki tabda har xil)
        ['search', 'ordering', 'page', 'page_size', 'class'].forEach((k) => out.delete(k));
        return out;
      },
      { replace: true },
    );

  const refresh = useCallback(() => reload(), [reload]);
  const back = { to: '/teacher/tests', label: t('teacher.common.myTests') };

  // Holat o'zgarishi bo'yicha server bilan nomuvofiqlik (boshqa tabda o'zgargan) bo'lsa — yangilaymiz.
  const onActionError = (err) => {
    const { code } = parseApiError(err);
    if (code === 'invalid_transition') reload();
  };

  const doActivate = async () => {
    await activateTest(test.id);
    setDialog(null);
    toast.success(t('teacher.detail.activated'));
    reload();
  };
  const doComplete = async () => {
    const result = await completeTest(test.id);
    setDialog(null);
    const closed = Number(result?.closed_attempts) || 0;
    toast.success(closed > 0 ? t('teacher.detail.completedClosed', { count: closed }) : t('teacher.detail.completedNone'));
    reload();
  };
  const doDelete = async () => {
    await deleteTest(test.id);
    setDialog(null);
    toast.success(t('teacher.tests.deleted', { title: test.title }));
    navigate('/teacher/tests');
  };

  if (error && !test) {
    return (
      <div className="admin-page">
        <PageHeader title={t('common.test')} back={back} />
        <ErrorState
          title={error.status === 404 ? t('teacher.detail.notFound') : t('teacher.detail.loadFailed')}
          message={error.status === 404 ? t('teacher.detail.notFoundText') : error.message}
          onRetry={error.status === 404 ? undefined : reload}
        />
      </div>
    );
  }

  if (!test) {
    return (
      <div className="admin-page" aria-busy="true">
        <PageHeader title={t('common.loadingTest')} back={back} />
        <div className="card" role="status">
          <span className="sr-only">{t('common.loadingTest')}</span>
          <Skeleton height={18} width="40%" />
          <Skeleton height={14} style={{ marginTop: 14 }} />
          <Skeleton height={14} width="80%" style={{ marginTop: 8 }} />
        </div>
      </div>
    );
  }

  const noQuestions = (test.questions_count ?? 0) === 0;
  const reasonId = 'activate-reason';

  const actions = (
    <div className="status-actions">
      {test.status === 'draft' && (
        <Button
          icon={<FiPlay aria-hidden="true" />}
          onClick={() => setDialog('activate')}
          disabled={noQuestions}
          aria-describedby={noQuestions ? reasonId : undefined}
        >
          {t('teacher.detail.activate')}
        </Button>
      )}
      {test.status === 'active' && (
        <Button icon={<FiCheckCircle aria-hidden="true" />} onClick={() => setDialog('complete')}>
          {t('teacher.detail.complete')}
        </Button>
      )}
      <Button variant="secondary" icon={<FiCopy aria-hidden="true" />} onClick={() => setDialog('duplicate')}>
        {t('teacher.detail.duplicate')}
      </Button>
      <Button variant="danger" icon={<FiTrash2 aria-hidden="true" />} onClick={() => setDialog('delete')}>
        {t('teacher.common.delete')}
      </Button>
    </div>
  );

  return (
    <div className="admin-page">
      <PageHeader title={test.title} back={back} actions={actions} description={test.description || undefined} />
      {test.status === 'draft' && noQuestions && (
        <p id={reasonId} className="form-note__hint status-reason">
          {t('teacher.detail.needQuestion')}
        </p>
      )}
      <TestSummary test={test} />
      <CodeCard code={test.test_code} classesOnly={test.access === 'classes'} />

      <Tabs
        label={t('teacher.detail.tabsAria')}
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'questions', label: t('teacher.common.questions'), count: test.questions_count ?? 0, content: <QuestionsTab test={test} onChanged={refresh} /> },
          // Natijalar faqat faol tabda yuklanadi (ortiqcha so'rov yo'q)
          { id: 'results', label: t('teacher.common.results'), content: tab === 'results' ? <ResultsTab test={test} /> : null },
          // Savollar tahlili ham faqat faol tabda yuklanadi
          { id: 'analysis', label: t('teacher.detail.tabAnalysis'), content: tab === 'analysis' ? <QuestionsAnalysisTab test={test} /> : null },
          {
            id: 'settings',
            label: t('teacher.detail.tabSettings'),
            content: (
              <div className="settings-stack">
                <AccessCard key={`${test.id}:${test.status}:${test.access}:${(test.assigned_classes ?? []).join(',')}`} test={test} onSaved={refresh} />
                <TestForm key={`${test.id}:${test.status}:${test.updated_at}`} test={test} onSaved={refresh} />
              </div>
            ),
          },
        ]}
      />

      {dialog === 'duplicate' && <DuplicateTestModal test={test} onClose={() => setDialog(null)} />}

      <ConfirmModal
        open={dialog === 'activate'}
        title={t('teacher.detail.activateTitle')}
        confirmLabel={t('teacher.detail.activateConfirm')}
        onConfirm={doActivate}
        onCancel={() => setDialog(null)}
        onError={onActionError}
        getErrorMessage={errorWithHint}
      >
        <p>{tx('teacher.detail.activateBody1', { title: <strong>{test.title}</strong>, code: test.test_code })}</p>
        <p>{tx('teacher.detail.activateBody2', { b: <strong>{t('teacher.detail.activateLocked')}</strong> })}</p>
        {test.access === 'classes' && <p>{t('teacher.detail.activateClasses', { classes: classNamesText(test, 5) || t('teacher.detail.classesFallback') })}</p>}
      </ConfirmModal>

      <ConfirmModal
        open={dialog === 'complete'}
        danger
        title={t('teacher.detail.completeTitle')}
        confirmLabel={t('teacher.detail.completeConfirm')}
        onConfirm={doComplete}
        onCancel={() => setDialog(null)}
        onError={onActionError}
        getErrorMessage={errorWithHint}
      >
        <p>{tx('teacher.detail.completeBody1', { title: <strong>{test.title}</strong>, b: <strong>{t('teacher.detail.completeAuto')}</strong> })}</p>
        <p>{t('teacher.detail.completeBody2')}</p>
      </ConfirmModal>

      <ConfirmModal
        open={dialog === 'delete'}
        danger
        title={t('teacher.tests.deleteTitle')}
        confirmLabel={t('teacher.tests.deleteConfirm')}
        onConfirm={doDelete}
        onCancel={() => setDialog(null)}
        getErrorMessage={errorWithHint}
      >
        <p>{tx('teacher.detail.deleteBody1', { title: <strong>{test.title}</strong> })}</p>
        <p>{t('teacher.detail.deleteBody2')}</p>
      </ConfirmModal>
    </div>
  );
}
