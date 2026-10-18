import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import AutosaveEngine from './autosaveEngine';
import { loadPending, savePending } from '../utils/attemptStore';

const subscribeOnline = (cb) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};
const getOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;

/**
 * Javoblarni avtomatik saqlash (navbat + qayta urinish + mahalliy nusxa). Mantiq `autosaveEngine.js` da.
 *
 * @param {object} opts
 * @param {number|string} opts.attemptId        mahalliy nusxa kaliti
 * @param {(questionId:number, ids:number[], o:{signal:AbortSignal}) => Promise} opts.saveFn
 * @param {object} [opts.initialSaved]          server `saved_answers` ({qid: [ids]}) — asosiy haqiqat
 * @param {(fatal:{code,message,status}) => void} [opts.onFatal] time_expired / test_not_active / already_submitted
 * @param {number} [opts.debounceMs]            checkbox (multiple) uchun qisqa kutish
 * @param {number[]} [opts.retryDelays]
 */
export default function useAutosave({ attemptId, saveFn, initialSaved, onFatal, debounceMs = 300, retryDelays }) {
  const [engine] = useState(
    () =>
      new AutosaveEngine({
        saveFn,
        initialSaved,
        // Mahalliy nusxada faqat serverga yetib bormaganlar bor (u serverdagidan yangi).
        pending: loadPending(attemptId),
        debounceMs,
        retryDelays,
        onFatal,
        persist: (pending) => savePending(attemptId, pending),
      }),
  );

  useEffect(() => {
    engine.setHandlers({ saveFn, onFatal });
  }, [engine, saveFn, onFatal]);

  useEffect(() => {
    engine.start();
    const onOnline = () => engine.retryAll();
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
      engine.halt();
    };
  }, [engine]);

  const snapshot = useSyncExternalStore(engine.subscribe, engine.getSnapshot);
  const online = useSyncExternalStore(subscribeOnline, getOnline, () => true);

  const setAnswer = useCallback((qid, ids, opts) => engine.set(qid, ids, opts), [engine]);
  const flush = useCallback((opts) => engine.flush(opts), [engine]);
  const retryNow = useCallback(() => engine.retryAll(), [engine]);
  const getSubmitAnswers = useCallback(() => engine.getSubmitAnswers(), [engine]);
  const close = useCallback(() => engine.close(), [engine]);

  return { ...snapshot, online, setAnswer, flush, retryNow, getSubmitAnswers, close };
}
