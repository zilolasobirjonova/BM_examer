import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { startTest, submitTest } from '../../../api/studentTests';
import { ErrorState, ExamSkeleton } from '../../../components/common';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import { clearActiveAttempt, dropHandoff, getActiveAttempt, peekHandoff, savePending } from '../../../utils/attemptStore';
import { beginSession } from '../../../utils/examSession';
import { errorWithHint, parseApiError } from '../../../utils/extractApiError';
import { useI18n } from '../../../i18n';
import ExamSession from './ExamSession';
import './Take.css';

// Saqlangan urinishning taxminiy tugash vaqtidan shuncha o'tgan bo'lsa (server imtiyozi 30 s + zaxira), take sahifasi
// avtomatik yangi urinish boshlamaydi: oldin eski urinish yopiladi.
export const STALE_AFTER_MS = 90_000;

function initialState(testId) {
  const handoff = peekHandoff(testId);
  if (handoff) return { status: 'ready', session: handoff };
  const active = getActiveAttempt(testId);
  if (!active) return { status: 'redirect' };
  if (active.expiresAtClientMs && Date.now() > active.expiresAtClientMs + STALE_AFTER_MS) return { status: 'stale', active };
  return { status: 'loading', active };
}

function StatusScreen({ children }) {
  const { t } = useI18n();
  useDocumentTitle(t('common.test'));
  return (
    <main className="take-status" id="take-main">
      <h1 className="sr-only">{t('common.test')}</h1>
      {children}
    </main>
  );
}

function StaleAttempt({ testId, active }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const close = async () => {
    setBusy(true);
    setError('');
    try {
      await submitTest(testId, {});
    } catch (err) {
      const parsed = parseApiError(err);
      if (parsed.code !== 'already_submitted' && parsed.code !== 'test_not_active') {
        setError(errorWithHint(err));
        setBusy(false);
        return;
      }
    }
    clearActiveAttempt(testId);
    navigate(`/student/results/${active.attemptId}`, { replace: true });
  };
  return (
    <>
      <ErrorState
        title={t('exam.take.staleTitle')}
        message={t('exam.take.staleMessage')}
        onRetry={busy ? undefined : close}
        retryLabel={t('exam.take.viewResult')}
      />
      {error && (
        <p className="take-status__error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

function TakeLoader({ testId }) {
  const { t } = useI18n();
  const [state, setState] = useState(() => initialState(testId));
  const [tick, setTick] = useState(0);
  const retry = useCallback(() => {
    setState((s) => ({ ...s, status: 'loading' }));
    setTick((n) => n + 1);
  }, []);

  // Xotiradagi uzatma faqat bir marta (sahifa yangilanganda/qaytganda eskirgan holat ishlatilmasin).
  useEffect(() => () => dropHandoff(testId), [testId]);

  // "Shu qurilmada davom etish": start qayta chaqiriladi (qurilmani tortib oladi). Server holati ustun: bu qurilmadagi saqlanmagan
  // mahalliy nusxa tashlanadi (muvaffaqiyatdan KEYIN — xatoda javoblar yo'qolmaydi), ExamSession yangi `nonce` bilan qayta quriladi.
  const reclaim = useCallback(async () => {
    const data = await startTest(testId);
    savePending(data.attempt.id, {});
    const session = beginSession(testId, data);
    setState({ status: 'ready', session: { ...session, nonce: Date.now() } });
  }, [testId]);

  const loading = state.status === 'loading';
  useEffect(() => {
    if (!loading) return undefined;
    const controller = new AbortController();
    startTest(testId, { signal: controller.signal }).then(
      (data) => {
        if (controller.signal.aborted) return;
        const previous = getActiveAttempt(testId);
        const session = beginSession(testId, data);
        // Eski urinish yopilib yangisi ochilgan bo'lsa (masalan, vaqt tugagan) foydalanuvchiga aytamiz.
        const replaced = previous && previous.attemptId !== data.attempt.id && !data.attempt.resumed;
        setState({ status: 'ready', session: replaced ? { ...session, replaced: true } : session });
      },
      (err) => {
        if (controller.signal.aborted || err?.code === 'ERR_CANCELED') return;
        const parsed = parseApiError(err);
        if (parsed.status && parsed.status < 500 && parsed.status !== 429 && parsed.status !== 401) clearActiveAttempt(testId);
        setState({ status: 'error', error: parsed });
      },
    );
    return () => controller.abort();
  }, [loading, testId, tick]);

  if (state.status === 'redirect') return <Navigate to={`/student/tests/${testId}`} replace />;
  if (state.status === 'ready') return <ExamSession key={`${state.session.data.attempt.id}:${state.session.nonce || 0}`} testId={testId} session={state.session} onReclaim={reclaim} />;

  if (state.status === 'stale') {
    return (
      <StatusScreen>
        <StaleAttempt testId={testId} active={state.active} />
      </StatusScreen>
    );
  }

  if (state.status === 'error') {
    const { error } = state;
    const terminal = error.status && error.status < 500 && error.status !== 429 && error.status !== 401;
    const gone = error.status === 404;
    const title =
      error.code === 'max_attempts_reached'
        ? t('exam.take.attemptsExhausted')
        : error.code === 'test_not_active'
          ? t('exam.take.notActive')
          : gone
            ? t('exam.take.notFound')
            : t('exam.take.startFailed');
    const message = gone ? t('exam.take.goneMessage') : error.hint ? `${error.message} ${error.hint}` : error.message;
    return (
      <StatusScreen>
        <ErrorState title={title} message={message} onRetry={terminal ? undefined : retry} />
        <p className="take-status__back">
          <Link to="/student/tests" className="btn btn--secondary btn--md">
            {t('exam.take.backToList')}
          </Link>
        </p>
      </StatusScreen>
    );
  }

  return <ExamSkeleton label={t('common.loadingTest')} />;
}

/** /student/take/:id — to'liq ekranli (AppLayout'siz) test yechish sahifasi. */
export default function TakeTest() {
  const { id } = useParams();
  if (!/^\d{1,18}$/.test(id || '')) return <Navigate to="/student/tests" replace />;
  return <TakeLoader key={id} testId={Number(id)} />;
}
