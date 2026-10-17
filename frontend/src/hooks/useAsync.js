import { useCallback, useEffect, useRef, useState } from 'react';
import { parseApiError } from '../utils/extractApiError';

/**
 * So'rovni bajaradi va natijani qaytaradi. `key` o'zgarsa (yoki reload() chaqirilsa) so'rov qayta yuboriladi.
 *
 * Stale-response himoyasi (ikki qavat):
 *  1) effect cleanup'da AbortController.abort() — eski so'rov tarmoqda bekor qilinadi;
 *  2) natija faqat HOZIRGI so'rov identifikatoriga mos bo'lsa qabul qilinadi (signal'ni e'tiborsiz
 *     qoldiradigan fetcher bo'lsa ham eski javob yangisini bosib keta olmaydi).
 *
 * `loading` — natija hozirgi `key` uchun hali kelmagan. Yuklanayotganda oldingi `data` saqlanadi
 * (jadval miltillamasligi uchun), `error` esa yashiriladi.
 *
 * @param {(signal: AbortSignal) => Promise<any>} fetcher
 * @param {string} key so'rov parametrlarining barqaror ifodasi (masalan JSON.stringify(params))
 */
export default function useAsync(fetcher, key) {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState({ id: null, data: null, error: null });
  const fetcherRef = useRef(fetcher);
  const requestId = `${key}#${attempt}`;

  // Eng so'nggi fetcher (closure'dagi parametrlar bilan). Bu effect fetch effect'idan OLDIN ishlaydi.
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  useEffect(() => {
    const controller = new AbortController();
    fetcherRef
      .current(controller.signal)
      .then(
        (data) => {
          if (!controller.signal.aborted) setSettled({ id: requestId, data, error: null });
        },
        (err) => {
          if (controller.signal.aborted || err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') return;
          setSettled({ id: requestId, data: null, error: parseApiError(err) });
        },
      );
    return () => controller.abort();
  }, [requestId]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const loading = settled.id !== requestId;

  return { data: settled.data, error: loading ? null : settled.error, loading, reload };
}
