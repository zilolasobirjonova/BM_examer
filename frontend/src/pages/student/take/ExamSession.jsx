import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiAlertTriangle, FiArrowLeft, FiArrowRight, FiCheckCircle, FiChevronUp, FiEye, FiInfo, FiMaximize, FiMinimize, FiMonitor, FiRefreshCw, FiX } from 'react-icons/fi';
import { registerTabSwitch, saveAnswer, submitTest } from '../../../api/studentTests';
import { Button, ConfirmModal, Spinner, Switch } from '../../../components/common';
import ConnectionBanner from '../../../components/exam/ConnectionBanner';
import ExamTimer from '../../../components/exam/ExamTimer';
import FullscreenOverlay from '../../../components/exam/FullscreenOverlay';
import QuestionNavigator, { NavigatorLegend } from '../../../components/exam/QuestionNavigator';
import { classifyError } from '../../../hooks/autosaveEngine';
import useAutosave from '../../../hooks/useAutosave';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useExitGuard from '../../../hooks/useExitGuard';
import useFullscreen, { useExitFullscreenOnUnmount } from '../../../hooks/useFullscreen';
import useMediaQuery from '../../../hooks/useMediaQuery';
import useTabSwitchTracker from '../../../hooks/useTabSwitchTracker';
import { clearAttempt, loadFlags, loadPending, saveFlags } from '../../../utils/attemptStore';
import { loadSoundPref, playBeeps, primeAudio, saveSoundPref } from '../../../utils/examSound';
import { errorWithHint, parseApiError } from '../../../utils/extractApiError';
import QuestionView from './QuestionView';
import './Take.css';

export const MOBILE_QUERY = '(max-width: 899px)';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const TEST_ENDED_NOTICE = "Test o'qituvchi tomonidan yakunlandi — urinishingiz avtomatik topshirildi.";

function initialIndex(questions, saved, attemptId, resumed) {
  if (!resumed) return 0;
  const local = loadPending(attemptId);
  const has = (q) => {
    const mine = local[q.id] ?? saved?.[q.id];
    return Array.isArray(mine) && mine.length > 0;
  };
  const first = questions.findIndex((q) => !has(q));
  return first === -1 ? 0 : first;
}

/**
 * Test yechish seansi (start javobi tayyor bo'lgandan keyin). Mas'uliyatlar:
 *  - javoblar (useAutosave: navbat, retry, mahalliy nusxa), taymer + avto-topshirish, tab almashtirish hisobi,
 *  - topshirish (bir marta, double-submit himoyasi, tarmoq xatosida qayta urinish), chiqishdan himoya,
 *  - qurilma nazorati (Bosqich 10b): urinish boshqa qurilmaga ko'chirilsa (409 attempt_taken_over) bu qurilmada hamma narsa
 *    to'xtaydi (autosave, avto-topshirish, tab hisobi; qayta urinish YO'Q) va butun ekranni bloklovchi panel chiqadi.
 *    "Shu qurilmada davom etish" `onReclaim` (start qayta chaqiriladi) — server holati ustun: javoblar `saved_answers` dan,
 *    taymer server vaqtidan tiklanadi; bu qurilmadagi saqlanmagan mahalliy nusxa tashlanadi (boshqa qurilma o'zgartirgan bo'lishi
 *    mumkin, ustidan yozib yubormaslik uchun). Panel ochiq turganda mahalliy nusxa saqlanib qoladi.
 */
export default function ExamSession({ testId, session, onReclaim }) {
  const { data, serverOffsetMs } = session;
  const { attempt, test, questions, saved_answers: savedAnswers } = data;
  const attemptId = attempt.id;
  const navigate = useNavigate();
  const isMobile = useMediaQuery(MOBILE_QUERY);
  useDocumentTitle(`Test: ${test.title}`);

  // ---- holat
  const [index, setIndex] = useState(() => initialIndex(questions, savedAnswers, attemptId, attempt.resumed));
  const [flags, setFlags] = useState(() => new Set(loadFlags(attemptId)));
  const [phase, setPhase] = useState('active'); // active | expired
  const [manualBusy, setManualBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [finished, setFinished] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [tabSwitches, setTabSwitches] = useState(attempt.tab_switches || 0);
  const [infoDismissed, setInfoDismissed] = useState(false);
  const [resumeDismissed, setResumeDismissed] = useState(false);
  const [fatalMessage, setFatalMessage] = useState('');
  const [fsLeft, setFsLeft] = useState(false);
  const [fsDenied, setFsDenied] = useState(false);
  const [soundOn, setSoundOn] = useState(loadSoundPref);
  const [takenOver, setTakenOver] = useState(null); // { message } — urinish boshqa qurilmaga ko'chirilgan

  const doneRef = useRef(false);
  const leavingRef = useRef(false);
  const aliveRef = useRef(true);
  const expiryRef = useRef(false);
  const bodylessRef = useRef(false);
  const submitInflight = useRef(null);
  const api = useRef(null); // useAutosave'ning barqaror funksiyalari (callback'lar render tartibidan mustaqil bo'lsin)
  const headingRef = useRef(null);
  const shownIndex = useRef(index);
  const sheetToggleRef = useRef(null);
  const fatalRef = useRef(null);
  const takenOverRef = useRef(false);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  // Boshqa qurilmadan ko'chirilgani start javobida aytilgan bo'lsa — kichik ma'lumot (bir id: takror toast yaratmaydi).
  useEffect(() => {
    if (attempt.device_taken_over) toast("Test boshqa qurilmadan ko'chirildi — endi shu qurilmada davom etasiz.", { id: `device-takeover-${attemptId}` });
  }, [attempt.device_taken_over, attemptId]);

  // ---- tugatish (bir marta)
  const finish = useCallback(
    (result, notice) => {
      if (doneRef.current) return;
      doneRef.current = true;
      api.current?.close();
      clearAttempt(testId, attemptId);
      setFinished(true);
      navigate(`/student/results/${attemptId}`, { replace: true, state: { result: result || null, notice: notice || null } });
    },
    [navigate, testId, attemptId],
  );

  // Urinish boshqa qurilmaga ko'chirilgan: to'xtatamiz (autosave dvigateli yopiladi — qayta urinish yo'q), panel ochiladi.
  const markTakenOver = useCallback((message) => {
    if (doneRef.current || takenOverRef.current) return;
    takenOverRef.current = true;
    api.current?.close();
    setConfirmOpen(false);
    setSheetOpen(false);
    setTakenOver({ message: message || 'Bu test boshqa qurilmada davom ettirilmoqda.' });
  }, []);

  // Bitta urinish: avval kutayotgan javoblar yuboriladi (flush), keyin submit (tana — xavfsizlik to'ri). Parallel chaqiruvlar
  // BITTA promise'ni bo'lishadi (qo'lda "Yakunlash" + taymer tugashi bir vaqtga tushsa ham bitta so'rov).
  const runSubmit = useCallback(() => {
    if (submitInflight.current) return submitInflight.current;
    const promise = (async () => {
      await api.current.flush({ timeoutMs: 3000 });
      try {
        const body = bodylessRef.current ? {} : { answers: api.current.getSubmitAnswers() };
        const result = await submitTest(testId, body);
        finish(result);
      } catch (err) {
        const parsed = parseApiError(err);
        if (parsed.code === 'already_submitted') {
          finish(null);
          return;
        }
        if (parsed.code === 'test_not_active') {
          finish(null, TEST_ENDED_NOTICE);
          return;
        }
        if (parsed.code === 'attempt_taken_over') {
          markTakenOver(parsed.message); // xato EMAS: oqim to'xtaydi (chaqiruvchilar qayta urinmaydi)
          return;
        }
        if (parsed.status === 400) bodylessRef.current = true; // tana rad etilsa (kutilmagan), keyingi urinish tanasiz
        throw err;
      }
    })();
    submitInflight.current = promise;
    const clear = () => {
      submitInflight.current = null;
    };
    promise.then(clear, clear);
    return promise;
  }, [testId, finish, markTakenOver]);

  // ---- vaqt tugashi: kiritish bloklanadi, topshirish muvaffaqiyatli bo'lguncha qayta uriniladi (backoff)
  const startExpiry = useCallback(async () => {
    if (expiryRef.current || doneRef.current || takenOverRef.current) return;
    expiryRef.current = true;
    setPhase('expired');
    setConfirmOpen(false);
    setSheetOpen(false);
    let delay = 1500;
    while (aliveRef.current && !doneRef.current && !takenOverRef.current) {
      try {
        setSubmitError('');
        await runSubmit();
        return;
      } catch (err) {
        if (!aliveRef.current || doneRef.current) return;
        setSubmitError(errorWithHint(err));
        await sleep(delay);
        delay = Math.min(delay * 2, 15000);
      }
    }
  }, [runSubmit]);

  const handleFatal = useCallback(
    (fatal) => {
      if (fatal.code === 'time_expired') startExpiry();
      else if (fatal.code === 'already_submitted') finish(null);
      else if (fatal.code === 'test_not_active') finish(null, TEST_ENDED_NOTICE);
      else if (fatal.code === 'attempt_taken_over') markTakenOver(fatal.message);
      else setFatalMessage(fatal.message);
    },
    [startExpiry, finish, markTakenOver],
  );

  // ---- javoblar
  const saveFn = useCallback((qid, ids, opts) => saveAnswer(testId, qid, ids, opts), [testId]);
  const autosave = useAutosave({ attemptId, saveFn, initialSaved: savedAnswers, onFatal: handleFatal });
  const { answers, statuses, errors, setAnswer, flush, getSubmitAnswers, close, retryNow } = autosave;
  useEffect(() => {
    api.current = { flush, getSubmitAnswers, close };
  }, [flush, getSubmitAnswers, close]);

  // ---- to'liq ekran (faqat test.require_fullscreen va brauzer qo'llab-quvvatlasa; aks holda xatti-harakat o'zgarmaydi)
  const fs = useFullscreen();
  useExitFullscreenOnUnmount();
  const requireFs = Boolean(test.require_fullscreen);
  const fsEnforced = requireFs && fs.supported;
  useEffect(() => {
    if (!fsEnforced) return undefined;
    const onChange = () => {
      if (!document.fullscreenElement) setFsLeft(true);
      else setFsDenied(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [fsEnforced]);
  // User gesture saqlansin: so'rov click ichida SINXRON chaqiriladi.
  const enterFullscreen = () => {
    fs.request().then((ok) => setFsDenied(!ok));
  };

  // ---- ovozli vaqt ogohlantirishi (ixtiyoriy; default o'chiq). AudioContext toggle bosilishi (foydalanuvchi harakati) ichida tayyorlanadi.
  const soundRef = useRef(soundOn);
  useEffect(() => {
    soundRef.current = soundOn;
  }, [soundOn]);
  const toggleSound = (on) => {
    setSoundOn(on);
    saveSoundPref(on);
    if (on && primeAudio()) playBeeps(1); // yoqilganini eshittiramiz
  };
  const onTimerThreshold = useCallback((seconds) => {
    if (!soundRef.current || doneRef.current || takenOverRef.current) return;
    playBeeps(seconds <= 60 ? 3 : 2);
  }, []);

  // ---- tab almashtirish
  const trackingActive = phase === 'active' && !finished && !takenOver;
  const onSwitch = useCallback(() => {
    // Topshirish / chiqishni tasdiqlash natijasidagi to'liq ekrandan chiqish (o'zimiz chiqaramiz) hisoblanmaydi.
    if (doneRef.current || leavingRef.current || takenOverRef.current) return;
    setTabSwitches((n) => n + 1);
    registerTabSwitch(testId).then(
      (res) => setTabSwitches((n) => Math.max(n, Number(res?.tab_switches) || 0)),
      (err) => {
        // Tarmoq xatosi jim yutiladi; faqat fatal kodlar (urinish yopilgan) oqimga uzatiladi.
        const c = classifyError(err);
        if (c.kind === 'fatal') handleFatal(c.parsed);
      },
    );
  }, [testId, handleFatal]);
  useTabSwitchTracker({ active: trackingActive, onSwitch, fullscreen: fsEnforced });

  // ---- chiqishdan himoya
  const guard = useExitGuard({ active: !finished && !takenOver, navigate });

  // ---- savollar
  const total = questions.length;
  const question = questions[index];
  const selectedOf = (q) => answers[q.id] || [];
  const answeredCount = questions.reduce((n, q) => n + (selectedOf(q).length > 0 ? 1 : 0), 0);
  const unanswered = total - answeredCount;
  const locked = phase !== 'active' || manualBusy || finished || Boolean(takenOver);
  const fsMissing = fsEnforced && !fs.active && phase === 'active' && !finished && !takenOver;
  const flaggedCount = flags.size;

  const goTo = useCallback(
    (i) => {
      setIndex(Math.min(total - 1, Math.max(0, i)));
      setSheetOpen(false);
    },
    [total],
  );

  // Savol almashganda fokus savol sarlavhasiga (ekran o'quvchi "Savol N / M" ni o'qiydi).
  useEffect(() => {
    if (shownIndex.current === index) return; // birinchi chizish (va StrictMode takrori) fokusni o'g'irlamaydi
    shownIndex.current = index;
    headingRef.current?.focus();
  }, [index]);

  // Klaviatura: Chap/O'ng — oldingi/keyingi savol (faqat fokus kiritish elementida bo'lmaganda; modal ochiq emas).
  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const t = e.target;
      if (t instanceof Element && t.closest('input, select, textarea, [contenteditable="true"], [data-no-shortcuts]')) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      if (locked) return;
      setIndex((i) => Math.min(total - 1, Math.max(0, i + (e.key === 'ArrowRight' ? 1 : -1))));
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [total, locked]);

  // Mobil panel: Esc yopadi (fokus tugmaga qaytadi).
  useEffect(() => {
    if (!sheetOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) {
        setSheetOpen(false);
        sheetToggleRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sheetOpen]);

  const choose = (ids) => {
    if (locked) return;
    setAnswer(question.id, ids, { debounce: question.question_type === 'multiple' });
  };
  const clear = () => {
    if (locked) return;
    setAnswer(question.id, []);
  };
  const toggleFlag = () => {
    setFlags((prev) => {
      const next = new Set(prev);
      if (next.has(question.id)) next.delete(question.id);
      else next.add(question.id);
      saveFlags(attemptId, [...next]);
      return next;
    });
  };

  const confirmFinish = async () => {
    setManualBusy(true);
    try {
      await runSubmit();
    } catch (err) {
      setManualBusy(false);
      throw err;
    }
  };

  const retrySubmitNow = () => {
    setSubmitError('');
    runSubmit().catch((err) => setSubmitError(errorWithHint(err)));
  };

  // Fatal xabar (kutilmagan) ko'rsatilganda fokus unga.
  useEffect(() => {
    if (fatalMessage) fatalRef.current?.focus();
  }, [fatalMessage]);

  const status = statuses[question.id];
  const flagged = flags.has(question.id);
  const connection = {
    offline: !autosave.online,
    problem: autosave.connectionProblem,
    unsaved: autosave.unsaved,
  };

  const navigatorProps = useMemo(
    () => ({
      total,
      current: index,
      isAnswered: (i) => (answers[questions[i].id] || []).length > 0,
      isFlagged: (i) => flags.has(questions[i].id),
      onSelect: goTo,
      locked,
    }),
    [total, index, answers, questions, flags, goTo, locked],
  );

  const summary = (
    <p className="take__summary">
      <strong>Javobsiz: {unanswered} ta</strong>
      {flaggedCount > 0 && <span> · Belgilangan: {flaggedCount} ta</span>}
    </p>
  );

  const prevNext = (
    <div className="take__steps">
      <Button variant="secondary" icon={<FiArrowLeft aria-hidden="true" />} onClick={() => goTo(index - 1)} disabled={index === 0 || locked}>
        Oldingi
      </Button>
      {isMobile && (
        <Button
          ref={sheetToggleRef}
          variant="secondary"
          icon={<FiChevronUp aria-hidden="true" />}
          aria-expanded={sheetOpen}
          aria-controls="qnav-sheet"
          onClick={() => setSheetOpen((v) => !v)}
        >
          Savollar ({unanswered})
        </Button>
      )}
      <Button variant="secondary" onClick={() => goTo(index + 1)} disabled={index === total - 1 || locked}>
        <span className="btn__label-inline">Keyingi</span>
        <FiArrowRight aria-hidden="true" />
      </Button>
    </div>
  );

  return (
    <div className="take">
      <header className="take__bar">
        <div className="take__id">
          <h1 className="take__test" title={test.title}>
            {test.title}
          </h1>
          <p className="take__progress">
            Savol {index + 1} / {total}
            <span className="take__sep" aria-hidden="true">
              {' · '}
            </span>
            <span className="take__unanswered">Javobsiz: {unanswered} ta</span>
          </p>
        </div>
        <ExamTimer expiresAt={attempt.expires_at} serverOffsetMs={serverOffsetMs} onExpire={startExpiry} onThreshold={onTimerThreshold} />
        {fs.supported && !requireFs && (
          <Button
            variant="ghost"
            size="sm"
            icon={fs.active ? <FiMinimize aria-hidden="true" /> : <FiMaximize aria-hidden="true" />}
            aria-pressed={fs.active}
            onClick={() => (fs.active ? fs.exit() : fs.request())}
          >
            To&apos;liq ekran
          </Button>
        )}
        <Button variant="primary" size="sm" icon={<FiCheckCircle aria-hidden="true" />} onClick={() => setConfirmOpen(true)} disabled={locked}>
          Yakunlash
        </Button>
      </header>

      <div className="take__body">
        <main className="take__main" id="take-main" tabIndex={-1}>
          <ConnectionBanner offline={connection.offline} problem={connection.problem} unsaved={connection.unsaved} onRetry={retryNow} />

          {fatalMessage && (
            <div className="exam-banner exam-banner--danger" role="alert" tabIndex={-1} ref={fatalRef}>
              <FiAlertTriangle className="exam-banner__icon" aria-hidden="true" />
              <div className="exam-banner__text">{fatalMessage}</div>
            </div>
          )}

          {session.replaced && (
            <div className="exam-banner exam-banner--warning" role="status">
              <FiInfo className="exam-banner__icon" aria-hidden="true" />
              <div className="exam-banner__text">
                Oldingi urinishingiz vaqti tugagani uchun yopildi (natijasi &quot;Natijalarim&quot; da). Yangi urinish boshlandi.
              </div>
            </div>
          )}

          {attempt.resumed && !resumeDismissed && (
            <div className="exam-banner exam-banner--info" role="status">
              <FiRefreshCw className="exam-banner__icon" aria-hidden="true" />
              <div className="exam-banner__text">
                <strong>Davom ettirilmoqda.</strong> Oldingi javoblaringiz tiklandi; vaqt boshlanishdan hisoblanadi (server soati bo&apos;yicha).
              </div>
              <Button variant="ghost" size="sm" icon={<FiX aria-hidden="true" />} onClick={() => setResumeDismissed(true)} aria-label="Xabarni yopish" />
            </div>
          )}

          {requireFs && !fs.supported && (
            <div className="exam-banner exam-banner--info" role="status">
              <FiInfo className="exam-banner__icon" aria-hidden="true" />
              <div className="exam-banner__text">Qurilmangiz to&apos;liq ekranni qo&apos;llab-quvvatlamaydi — talab qo&apos;llanmaydi.</div>
            </div>
          )}

          {tabSwitches > 0 ? (
            <div className="exam-banner exam-banner--warning" role="status">
              <FiEye className="exam-banner__icon" aria-hidden="true" />
              <div className="exam-banner__text">
                {fsEnforced ? "Boshqa oynaga o'tish yoki to'liq ekrandan chiqish" : "Boshqa oynaga o'tish"} qayd etildi: <strong>{tabSwitches} marta</strong>. O&apos;qituvchi buni ko&apos;radi.
              </div>
            </div>
          ) : (
            !infoDismissed && (
              <div className="exam-banner exam-banner--info">
                <FiInfo className="exam-banner__icon" aria-hidden="true" />
                <div className="exam-banner__text">
                  Diqqat: test davomida boshqa oynaga yoki ilovaga o&apos;tish{fsEnforced ? " hamda to'liq ekrandan chiqish" : ''} qayd etiladi.
                </div>
                <Button variant="ghost" size="sm" icon={<FiX aria-hidden="true" />} onClick={() => setInfoDismissed(true)} aria-label="Ogohlantirishni yopish" />
              </div>
            )
          )}

          <div className="take__sound">
            <Switch
              label="Vaqt ogohlantirishi (ovoz)"
              hint={soundOn ? 'Qolgan 5 daqiqa va 1 daqiqada qisqa signal chiqadi (ekranda matnli ogohlantirish ham bor).' : "Qolgan 5 va 1 daqiqada qisqa signal. Ekranda matnli ogohlantirish doim ko'rsatiladi."}
              checked={soundOn}
              onChange={toggleSound}
            />
          </div>

          <QuestionView
            ref={headingRef}
            question={question}
            number={index + 1}
            total={total}
            selected={selectedOf(question)}
            onChange={choose}
            onClear={clear}
            flagged={flagged}
            onToggleFlag={toggleFlag}
            locked={locked}
            status={status}
            error={errors[question.id]}
          />

          {!isMobile && prevNext}
        </main>

        {!isMobile && (
          <aside className="take__aside" aria-label="Savol navigatori">
            <h2 className="take__aside-title">Savollar</h2>
            {summary}
            <QuestionNavigator {...navigatorProps} />
            <NavigatorLegend />
          </aside>
        )}
      </div>

      {isMobile && (
        <div className="take__dock">
          {sheetOpen && (
            <section id="qnav-sheet" className="take__sheet" aria-label="Savol navigatori">
              {summary}
              <QuestionNavigator {...navigatorProps} />
              <NavigatorLegend />
            </section>
          )}
          {prevNext}
        </div>
      )}

      <ConfirmModal
        open={confirmOpen && phase === 'active'}
        title="Testni yakunlash"
        confirmLabel="Ha, yakunlash"
        cancelLabel="Testga qaytish"
        onConfirm={confirmFinish}
        onCancel={() => setConfirmOpen(false)}
        getErrorMessage={errorWithHint}
      >
        <p>{unanswered > 0 ? `${unanswered} ta savolga javob berilmagan.` : 'Barcha savollarga javob berilgan.'}</p>
        {flaggedCount > 0 && <p>{flaggedCount} ta savol &quot;keyinroq ko&apos;raman&quot; deb belgilangan.</p>}
        <p>Yakunlagandan keyin javoblarni o&apos;zgartirib bo&apos;lmaydi.</p>
      </ConfirmModal>

      <ConfirmModal
        open={Boolean(guard.pending) && phase === 'active'}
        danger
        title="Testdan chiqmoqchimisiz?"
        confirmLabel="Chiqish"
        cancelLabel="Testda qolish"
        onConfirm={async () => {
          leavingRef.current = true; // chiqishdagi to'liq ekrandan chiqish hisoblanmasin
          guard.confirmLeave();
        }}
        onCancel={guard.stay}
      >
        <p>Test davom etmoqda. Chiqsangiz ham vaqt ketaveradi va tugagach javoblaringiz avtomatik topshiriladi.</p>
        <p>Qaytib kelsangiz, testni davom ettirishingiz mumkin.</p>
      </ConfirmModal>

      {fsMissing && <FullscreenOverlay left={fsLeft} switches={tabSwitches} denied={fsDenied} onEnter={enterFullscreen} />}

      {takenOver && !finished && (
        <TakenOverOverlay
          message={takenOver.message}
          onReclaim={onReclaim}
          onHome={() => {
            leavingRef.current = true; // chiqishdagi to'liq ekrandan chiqish hisoblanmasin
            navigate('/student', { replace: true });
          }}
        />
      )}

      {phase === 'expired' && !finished && !takenOver && (
        <ExpiredOverlay error={submitError} onRetry={retrySubmitNow} unsaved={autosave.unsaved} />
      )}
    </div>
  );
}

function TakenOverOverlay({ message, onReclaim, onHome }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    ref.current?.focus();
  }, []);
  useEffect(() => {
    const root = document.querySelector('.take__bar')?.parentElement;
    const nodes = root ? [...root.children].filter((n) => !n.classList.contains('take__lock')) : [];
    nodes.forEach((n) => n.setAttribute('inert', ''));
    return () => nodes.forEach((n) => n.removeAttribute('inert'));
  }, []);
  const reclaim = async () => {
    if (busy || !onReclaim) return;
    setBusy(true);
    setError('');
    try {
      await onReclaim(); // muvaffaqiyatda sessiya qayta quriladi (bu komponent yo'qoladi)
    } catch (err) {
      setError(errorWithHint(err));
      setBusy(false);
    }
  };
  return (
    <div className="take__lock" role="alertdialog" aria-modal="true" aria-labelledby="takeover-title" aria-describedby="takeover-desc" tabIndex={-1} ref={ref}>
      <div className="take__lock-card">
        <span className="take__lock-icon" aria-hidden="true">
          <FiMonitor />
        </span>
        <h2 id="takeover-title">Test boshqa qurilmada davom etmoqda</h2>
        <p id="takeover-desc">{message}</p>
        <p>
          Bu qurilmada javoblar saqlanmaydi va test topshirilmaydi. Shu yerda davom etsangiz, boshqa qurilma bloklanadi; javoblaringiz serverdan tiklanadi,
          vaqt server soati bo&apos;yicha davom etadi.
        </p>
        {error && (
          <p className="take__lock-error" role="alert">
            {error}
          </p>
        )}
        <div className="take__lock-actions">
          <Button variant="primary" onClick={reclaim} loading={busy} icon={<FiRefreshCw aria-hidden="true" />}>
            Shu qurilmada davom etish
          </Button>
          <Button variant="secondary" onClick={onHome} disabled={busy}>
            Bosh sahifaga
          </Button>
        </div>
      </div>
    </div>
  );
}

function ExpiredOverlay({ error, onRetry, unsaved }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  // Orqadagi sahifani ekran o'quvchi va klaviaturadan yashiramiz (inert).
  useEffect(() => {
    const root = document.querySelector('.take__bar')?.parentElement;
    const nodes = root ? [...root.children].filter((n) => !n.classList.contains('take__lock')) : [];
    nodes.forEach((n) => n.setAttribute('inert', ''));
    return () => nodes.forEach((n) => n.removeAttribute('inert'));
  }, []);
  return (
    <div className="take__lock" role="alertdialog" aria-modal="true" aria-labelledby="expired-title" aria-describedby="expired-desc" tabIndex={-1} ref={ref}>
      <div className="take__lock-card">
        <h2 id="expired-title">Vaqt tugadi</h2>
        <p id="expired-desc">
          Javoblaringiz topshirilmoqda…
          {unsaved > 0 ? ' Saqlanmagan javoblar topshirish bilan birga yuboriladi.' : ''}
        </p>
        {!error && <Spinner size={32} label="Topshirilmoqda…" />}
        {error && (
          <>
            <p className="take__lock-error" role="alert">
              {error}
            </p>
            <p>Javoblaringiz yo&apos;qolmaydi: aloqa tiklanishi bilan avtomatik qayta uriniladi.</p>
            <Button variant="primary" onClick={onRetry} icon={<FiRefreshCw aria-hidden="true" />}>
              Hozir qayta urinish
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
