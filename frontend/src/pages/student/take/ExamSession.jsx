import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiAlertTriangle, FiArrowLeft, FiArrowRight, FiCheckCircle, FiChevronUp, FiEye, FiInfo, FiMaximize, FiMinimize, FiMonitor, FiRefreshCw, FiX } from 'react-icons/fi';
import { registerTabSwitch, saveAnswer, submitTest } from '../../../api/studentTests';
import { Button, ConfirmModal, Spinner, Switch } from '../../../components/common';
import ConnectionBanner from '../../../components/exam/ConnectionBanner';
import ExamTimer from '../../../components/exam/ExamTimer';
import FullscreenOverlay from '../../../components/exam/FullscreenOverlay';
import { AutoSubmittedOverlay, LeaveChip, LeaveWarningModal } from '../../../components/exam/LeaveOverlays';
import QuestionNavigator, { NavigatorLegend } from '../../../components/exam/QuestionNavigator';
import { classifyError } from '../../../hooks/autosaveEngine';
import useAutosave from '../../../hooks/useAutosave';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useExitGuard from '../../../hooks/useExitGuard';
import useFullscreen, { useExitFullscreenOnUnmount } from '../../../hooks/useFullscreen';
import useMediaQuery from '../../../hooks/useMediaQuery';
import useTabSwitchTracker from '../../../hooks/useTabSwitchTracker';
import { exitFullscreen } from '../../../utils/fullscreen';
import { clearAttempt, loadFlags, loadPending, saveFlags } from '../../../utils/attemptStore';
import { loadSoundPref, playBeeps, primeAudio, saveSoundPref } from '../../../utils/examSound';
import { errorWithHint, parseApiError } from '../../../utils/extractApiError';
import QuestionView from './QuestionView';
import './Take.css';

export const MOBILE_QUERY = '(max-width: 899px)';
export const FS_REQUEST_TIMEOUT_MS = 2500;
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
 *  - oynadan chiqish (Bosqich 12b): tracker (blur / visibilitychange / to'liq ekrandan chiqish, 1.5 s ichidagilar BIR hisob) -> `onSwitch` ->
 *    YAGONA navbat (`pumpLeaves`): hodisalar ketma-ket (bittadan) POST /tab-switch/ ga ketadi. Javob: limitga yetmagan -> bloklovchi
 *    ogohlantirish modali (taymer to'xtamaydi); `auto_submitted` -> server urinishni yakunlagan: autosave/taymer/avto-topshirish to'xtaydi
 *    (qayta urinish YO'Q), "Test avtomatik yakunlandi" oynasi -> natija sahifasi (submit bilan bir xil yo'l). Tarmoq/5xx xatosi: shu hodisa
 *    uchun eksponensial (1/2/4 s) ko'pi bilan 3 marta qayta uriniladi; boshqa xatoda hodisa mahalliy hisobdan olinadi va toast chiqadi.
 *    Fatal kodlar (already_submitted, test_not_active, no_active_attempt, attempt_taken_over) mavjud oqimlarga ketadi.
 */
export const LEAVE_RETRY_MAX = 3;
export const LEAVE_RETRY_BASE_MS = 1000;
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
  const [fsWaived, setFsWaived] = useState(false); // brauzer to'liq ekranni rad etdi va o'quvchi undan voz kechdi
  const [soundOn, setSoundOn] = useState(loadSoundPref);
  const [takenOver, setTakenOver] = useState(null); // { message } — urinish boshqa qurilmaga ko'chirilgan
  const [leaveLimit, setLeaveLimit] = useState(() => Number(attempt.leave_limit) || null); // ruxsat etilgan chiqishlar soni (server)
  const [leaveWarning, setLeaveWarning] = useState(null); // { remaining } — limitga yetmagan chiqish: bloklovchi ogohlantirish
  const [autoEnded, setAutoEnded] = useState(null); // { result } — limitga yetildi, server urinishni yakunladi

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
  const endedRef = useRef(false); // oynadan chiqish limiti tufayli server yakunlagan: hamma jarayon to'xtaydi
  const leaveRef = useRef({ queue: 0, running: false });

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
    setLeaveWarning(null);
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
    if (expiryRef.current || doneRef.current || takenOverRef.current || endedRef.current) return;
    expiryRef.current = true;
    setPhase('expired');
    setConfirmOpen(false);
    setSheetOpen(false);
    let delay = 1500;
    while (aliveRef.current && !doneRef.current && !takenOverRef.current && !endedRef.current) {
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
      if (endedRef.current) return; // server allaqachon yakunlagan (oynadan chiqish): "avto-yakunlandi" oynasi turadi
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
  const fsEnforced = requireFs && fs.supported && !fsWaived;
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
  // Ba'zi mobil brauzer/WebView'larda so'rov rad etilmaydi ham, bajarilmaydi ham (promise osilib qoladi): FS_REQUEST_TIMEOUT_MS dan
  // keyin ham o'tilmagan bo'lsa "rad etildi" deb hisoblanadi (aks holda o'quvchi cheksiz kutadi).
  const enterFullscreen = () => {
    const timeout = new Promise((resolve) => setTimeout(() => resolve(false), FS_REQUEST_TIMEOUT_MS));
    Promise.race([fs.request(), timeout]).then((ok) => {
      if (!aliveRef.current) return;
      setFsDenied(!ok && !document.fullscreenElement);
    });
  };
  const skipFullscreen = () => {
    setFsWaived(true);
    setFsDenied(false);
    setFsLeft(false);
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
    if (!soundRef.current || doneRef.current || takenOverRef.current || endedRef.current) return;
    playBeeps(seconds <= 60 ? 3 : 2);
  }, []);

  // ---- oynadan chiqish (tab / blur / to'liq ekrandan chiqish): tracker -> onSwitch -> navbat -> POST /tab-switch/
  const trackingActive = phase === 'active' && !finished && !takenOver && !autoEnded;

  // Server limitga yetganini aytdi: urinish SERVERDA yakunlangan. Autosave to'xtatiladi (qayta urinish yo'q), taymer/avto-topshirish
  // endedRef orqali o'chadi, to'liq ekrandan chiqiladi, bloklovchi oyna ochiladi.
  const endByLeave = useCallback((res) => {
    if (doneRef.current || endedRef.current || takenOverRef.current) return;
    endedRef.current = true;
    leaveRef.current.queue = 0;
    api.current?.close();
    setConfirmOpen(false);
    setSheetOpen(false);
    setLeaveWarning(null);
    setAutoEnded({ result: res?.result || null });
    exitFullscreen();
  }, []);

  const handleLeaveResponse = useCallback(
    (res) => {
      const server = Number(res?.tab_switches);
      if (Number.isFinite(server)) setTabSwitches((n) => Math.max(n, server));
      const limit = Number(res?.limit);
      if (Number.isFinite(limit) && limit > 0) setLeaveLimit(limit);
      if (res?.auto_submitted) {
        endByLeave(res);
        return;
      }
      const remaining = Number(res?.remaining);
      // `remaining` kelmasa (eski server) — modal yo'q, faqat banner/chip.
      if (res?.remaining != null && Number.isFinite(remaining) && remaining > 0) setLeaveWarning({ remaining });
    },
    [endByLeave],
  );

  // Navbat: hodisalar BITTADAN yuboriladi (server ikkinchi mustaqil chiqishda yakunlashi uchun tartib muhim). Tarmoq/5xx xatosida SHU hodisa
  // eksponensial (1/2/4 s) ko'pi bilan LEAVE_RETRY_MAX marta qayta uriniladi; boshqa xatoda — qayta urinish yo'q.
  const pumpLeaves = useCallback(async () => {
    const st = leaveRef.current;
    if (st.running) return;
    st.running = true;
    const stopped = () => !aliveRef.current || doneRef.current || takenOverRef.current || endedRef.current;
    try {
      while (st.queue > 0 && !stopped()) {
        for (let tryNo = 0; ; tryNo += 1) {
          try {
            handleLeaveResponse(await registerTabSwitch(testId));
            break;
          } catch (err) {
            if (stopped()) return;
            const c = classifyError(err);
            if (c.kind === 'aborted') break;
            if (c.kind === 'fatal') {
              st.queue = 0;
              handleFatal(c.parsed);
              return;
            }
            if (c.kind === 'retry' && tryNo < LEAVE_RETRY_MAX) {
              await sleep(LEAVE_RETRY_BASE_MS * 2 ** tryNo);
              if (stopped()) return;
              continue;
            }
            // Doimiy xato yoki qayta urinishlar tugadi: hodisa mahalliy hisobga olinmaydi, jim emas.
            setTabSwitches((n) => Math.max(0, n - 1));
            toast.error(
              c.kind === 'retry' ? 'Oynadan chiqish hodisasi serverga yetmadi (aloqa muammosi). Test davom etmoqda.' : errorWithHint(err),
              { id: 'leave-event-failed' },
            );
            break;
          }
        }
        st.queue -= 1;
      }
    } finally {
      st.running = false;
    }
  }, [testId, handleLeaveResponse, handleFatal]);

  const onSwitch = useCallback(() => {
    // Topshirish / chiqishni tasdiqlash natijasidagi to'liq ekrandan chiqish (o'zimiz chiqaramiz) hisoblanmaydi.
    if (doneRef.current || leavingRef.current || takenOverRef.current || endedRef.current) return;
    setTabSwitches((n) => n + 1);
    leaveRef.current.queue += 1;
    pumpLeaves();
  }, [pumpLeaves]);
  useTabSwitchTracker({ active: trackingActive, onSwitch, fullscreen: fsEnforced });

  // "Davom etish": to'liq ekran talab qilinsa va undan chiqilgan bo'lsa — qaytishga urinish (click ichida, sinxron). Taymer to'xtamagan.
  const continueAfterLeave = () => {
    if (fsEnforced && !fs.active) enterFullscreen();
    setLeaveWarning(null);
  };

  // ---- chiqishdan himoya
  const guard = useExitGuard({ active: !finished && !takenOver && !autoEnded, navigate });

  // ---- savollar
  const total = questions.length;
  const question = questions[index];
  const selectedOf = (q) => answers[q.id] || [];
  const answeredCount = questions.reduce((n, q) => n + (selectedOf(q).length > 0 ? 1 : 0), 0);
  const unanswered = total - answeredCount;
  const locked = phase !== 'active' || manualBusy || finished || Boolean(takenOver) || Boolean(autoEnded);
  // Chiqish ogohlantirishi ochiq bo'lsa to'liq ekran oynasi chiqmaydi (ikki oyna ustma-ust bo'lmasin): "Davom etish" o'zi qaytaradi.
  const fsMissing = fsEnforced && !fs.active && phase === 'active' && !finished && !takenOver && !autoEnded && !leaveWarning;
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
        {leaveLimit && <LeaveChip count={tabSwitches} limit={leaveLimit} />}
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
              <div className="exam-banner__text">
                Bu qurilmada to&apos;liq ekran qo&apos;llab-quvvatlanmaydi — talab qo&apos;llanmaydi, test odatdagidek davom etadi. Boshqa oynaga o&apos;tishlar
                baribir qayd etiladi.
              </div>
            </div>
          )}

          {requireFs && fs.supported && fsWaived && (
            <div className="exam-banner exam-banner--info" role="status">
              <FiInfo className="exam-banner__icon" aria-hidden="true" />
              <div className="exam-banner__text">To&apos;liq ekransiz davom etmoqdasiz. Boshqa oynaga o&apos;tishlar baribir qayd etiladi.</div>
            </div>
          )}

          {tabSwitches > 0 ? (
            <div className="exam-banner exam-banner--warning" role="status">
              <FiEye className="exam-banner__icon" aria-hidden="true" />
              <div className="exam-banner__text">
                {fsEnforced ? "Boshqa oynaga o'tish yoki to'liq ekrandan chiqish" : "Boshqa oynaga o'tish"} qayd etildi
                {leaveLimit ? (
                  <>. O&apos;qituvchi buni ko&apos;radi; limitga ({leaveLimit} marta) yetsangiz test avtomatik yakunlanadi.</>
                ) : (
                  <>
                    : <strong>{tabSwitches} marta</strong>. O&apos;qituvchi buni ko&apos;radi.
                  </>
                )}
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
        mobileFull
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
        mobileFull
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

      {leaveWarning && !autoEnded && !takenOver && !finished && (
        <LeaveWarningModal remaining={leaveWarning.remaining} fullscreen={fsEnforced} onContinue={continueAfterLeave} />
      )}

      {autoEnded && !finished && !takenOver && (
        <AutoSubmittedOverlay result={autoEnded.result} count={tabSwitches} limit={leaveLimit} onView={() => finish(autoEnded.result)} />
      )}

      {fsMissing && <FullscreenOverlay left={fsLeft} switches={tabSwitches} denied={fsDenied} onEnter={enterFullscreen} onSkip={skipFullscreen} />}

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
