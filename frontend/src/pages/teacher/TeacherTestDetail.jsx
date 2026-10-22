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
  return (
    <ul className="test-chips" aria-label="Test haqida qisqacha">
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
      <li>{test.duration_minutes} daqiqa</li>
      <li>{test.questions_count ?? 0} ta savol</li>
      <li>{test.max_attempts === 0 ? 'Cheksiz urinish' : `${test.max_attempts} ta urinish`}</li>
      {test.require_fullscreen && (
        <li>
          <Badge variant="info">To&apos;liq ekran</Badge>
        </li>
      )}
    </ul>
  );
}

function CodeCard({ code, classesOnly }) {
  return (
    <section className="card card--accent code-card" aria-labelledby="code-card-title">
      <h2 id="code-card-title" className="code-card__label">
        Test kodi
      </h2>
      <div className="code-card__row">
        <code className="code-card__value" data-testid="test-code">
          {code}
        </code>
        <CopyButton text={code} label="Nusxalash" successMessage="Test kodi nusxalandi" ariaLabel={`Test kodini nusxalash: ${code}`} />
      </div>
      <p className="code-card__hint">
        {classesOnly ? "Test faqat tanlangan sinflarga ochiq: ularning o'quvchilari uni ro'yxatda ko'radi yoki shu kod bilan topadi." : "O'quvchilar testni shu kod bilan topadi."}
      </p>
    </section>
  );
}

export default function TeacherTestDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data, error, reload } = useAsync((signal) => getTest(id, { signal }), String(id));
  const test = data && String(data.id) === String(id) ? data : null;
  const [dialog, setDialog] = useState(null); // 'activate' | 'complete' | 'delete'
  useDocumentTitle(test ? `${test.title} — test` : 'Test');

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
  const back = { to: '/teacher/tests', label: 'Testlarim' };

  // Holat o'zgarishi bo'yicha server bilan nomuvofiqlik (boshqa tabda o'zgargan) bo'lsa — yangilaymiz.
  const onActionError = (err) => {
    const { code } = parseApiError(err);
    if (code === 'invalid_transition') reload();
  };

  const doActivate = async () => {
    await activateTest(test.id);
    setDialog(null);
    toast.success('Test faollashtirildi');
    reload();
  };
  const doComplete = async () => {
    const result = await completeTest(test.id);
    setDialog(null);
    const closed = Number(result?.closed_attempts) || 0;
    toast.success(closed > 0 ? `Test yakunlandi. ${closed} ta ochiq urinish yopildi va hisoblandi.` : "Test yakunlandi. Ochiq urinishlar yo'q edi.");
    reload();
  };
  const doDelete = async () => {
    await deleteTest(test.id);
    setDialog(null);
    toast.success(`"${test.title}" testi o'chirildi`);
    navigate('/teacher/tests');
  };

  if (error && !test) {
    return (
      <div className="admin-page">
        <PageHeader title="Test" back={back} />
        <ErrorState
          title={error.status === 404 ? 'Test topilmadi' : "Testni yuklab bo'lmadi"}
          message={error.status === 404 ? "Bunday test mavjud emas yoki u sizga tegishli emas." : error.message}
          onRetry={error.status === 404 ? undefined : reload}
        />
      </div>
    );
  }

  if (!test) {
    return (
      <div className="admin-page" aria-busy="true">
        <PageHeader title="Test yuklanmoqda…" back={back} />
        <div className="card" role="status">
          <span className="sr-only">Test yuklanmoqda…</span>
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
          Aktivlashtirish
        </Button>
      )}
      {test.status === 'active' && (
        <Button icon={<FiCheckCircle aria-hidden="true" />} onClick={() => setDialog('complete')}>
          Yakunlash
        </Button>
      )}
      <Button variant="secondary" icon={<FiCopy aria-hidden="true" />} onClick={() => setDialog('duplicate')}>
        Nusxa yaratish
      </Button>
      <Button variant="danger" icon={<FiTrash2 aria-hidden="true" />} onClick={() => setDialog('delete')}>
        O&apos;chirish
      </Button>
    </div>
  );

  return (
    <div className="admin-page">
      <PageHeader title={test.title} back={back} actions={actions} description={test.description || undefined} />
      {test.status === 'draft' && noQuestions && (
        <p id={reasonId} className="form-note__hint status-reason">
          Aktivlashtirish uchun avval kamida bitta savol qo&apos;shing.
        </p>
      )}
      <TestSummary test={test} />
      <CodeCard code={test.test_code} classesOnly={test.access === 'classes'} />

      <Tabs
        label="Test bo'limlari"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'questions', label: 'Savollar', count: test.questions_count ?? 0, content: <QuestionsTab test={test} onChanged={refresh} /> },
          // Natijalar faqat faol tabda yuklanadi (ortiqcha so'rov yo'q)
          { id: 'results', label: 'Natijalar', content: tab === 'results' ? <ResultsTab test={test} /> : null },
          // Savollar tahlili ham faqat faol tabda yuklanadi
          { id: 'analysis', label: 'Savollar tahlili', content: tab === 'analysis' ? <QuestionsAnalysisTab test={test} /> : null },
          {
            id: 'settings',
            label: 'Sozlamalar',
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
        title="Testni aktivlashtirish"
        confirmLabel="Ha, aktivlashtirish"
        onConfirm={doActivate}
        onCancel={() => setDialog(null)}
        onError={onActionError}
        getErrorMessage={errorWithHint}
      >
        <p>
          <strong>{test.title}</strong> testi faollashadi va o&apos;quvchilar uni kod ({test.test_code}) bilan topib, yecha oladi.
        </p>
        <p>
          Diqqat: shundan keyin testning fani, davomiyligi, qiyinligi, urinishlar soni va aralashtirish sozlamalari hamda
          <strong> savollar qulflanadi</strong> — ularni o&apos;zgartirib bo&apos;lmaydi. Faqat nom, tavsif, natijani ko&apos;rsatish usuli va
          &quot;Kim yecha oladi&quot; sozlamasi o&apos;zgaradi.
        </p>
        {test.access === 'classes' && (
          <p>
            Test faqat tanlangan sinflarga ochiq: {classNamesText(test, 5) || 'sinflar'} o&apos;quvchilariga bildirishnoma yuboriladi.
          </p>
        )}
      </ConfirmModal>

      <ConfirmModal
        open={dialog === 'complete'}
        danger
        title="Testni yakunlash"
        confirmLabel="Ha, yakunlash"
        onConfirm={doComplete}
        onCancel={() => setDialog(null)}
        onError={onActionError}
        getErrorMessage={errorWithHint}
      >
        <p>
          <strong>{test.title}</strong> testi yakunlanadi. O&apos;quvchilarning hozir yechayotgan (ochiq) urinishlari{' '}
          <strong>shu zahoti avtomatik topshirilib, hisoblanadi</strong>.
        </p>
        <p>Bundan keyin hech kim javob yubora olmaydi va testni qayta faollashtirib bo&apos;lmaydi.</p>
      </ConfirmModal>

      <ConfirmModal
        open={dialog === 'delete'}
        danger
        title="Testni o'chirish"
        confirmLabel="Ha, o'chirish"
        onConfirm={doDelete}
        onCancel={() => setDialog(null)}
        getErrorMessage={errorWithHint}
      >
        <p>
          <strong>{test.title}</strong> testi va uning barcha savollari o&apos;chiriladi. Amalni qaytarib bo&apos;lmaydi.
        </p>
        <p>O&apos;quvchilar urinish boshlagan bo&apos;lsa, natijalarni saqlash uchun test o&apos;chirilmaydi.</p>
      </ConfirmModal>
    </div>
  );
}
