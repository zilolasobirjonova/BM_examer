import { useCallback, useEffect, useRef, useState } from 'react';

function toMs(value) {
  if (value == null) return null;
  if (typeof value === 'number') return value;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Ortga hisob. Qolgan vaqt HAR SAFAR Date.now() farqidan hisoblanadi (tick sonini sanamaydi),
 * shuning uchun fon tabda setInterval sekinlashsa ham to'g'ri qoladi; tab qaytganda
 * (visibilitychange) darhol qayta hisoblanadi.
 *
 * @param {object} opts
 * @param {number} [opts.seconds]       Boshlang'ich soniya (mount / qiymat o'zgarganda boshlanadi)
 * @param {number|string|Date} [opts.expiresAt]  Tugash vaqti (server soati bo'yicha, ms yoki ISO)
 * @param {number} [opts.serverOffsetMs] serverNow - clientNow (ms). expiresAt bilan birga ishlatiladi
 * @param {Function} [opts.onExpire]    Muddat tugaganda BIR marta chaqiriladi
 * @param {number} [opts.intervalMs]
 * @returns {{remainingMs: number, remainingSeconds: number, expired: boolean}}
 */
export default function useCountdown({ seconds, expiresAt, serverOffsetMs = 0, onExpire, intervalMs = 250 } = {}) {
  const onExpireRef = useRef(onExpire);
  const firedRef = useRef(false);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  const expiresMs = toMs(expiresAt);

  // Tugash momentini (client soati, ms) hisoblash. `seconds` rejimida boshlanish vaqti
  // kalit o'zgarganda qayta olinadi.
  const getEndTime = useCallback(() => {
    if (expiresMs != null) return expiresMs - serverOffsetMs;
    if (seconds != null) return Date.now() + Number(seconds) * 1000;
    return null;
  }, [expiresMs, serverOffsetMs, seconds]);

  const endRef = useRef(null); // faqat effect/tick ichida o'qiladi va yoziladi
  const hasTarget = expiresMs != null || seconds != null;
  // Holat "qaysi maqsad uchun hisoblangani" (key) bilan saqlanadi: expiresAt undefined'dan qiymatga (yoki
  // boshqa qiymatga) o'tganda effect yangi qiymatni hisoblab bo'lguncha eski 0 "tugadi" deb o'qilmaydi.
  const key = `${expiresMs ?? ''}|${serverOffsetMs}|${seconds ?? ''}`;
  const [state, setState] = useState(() => {
    const end = getEndTime();
    return { key, ms: end == null ? null : Math.max(0, end - Date.now()) };
  });

  useEffect(() => {
    firedRef.current = false;
    endRef.current = getEndTime();
    if (endRef.current == null) {
      setState({ key, ms: null });
      return undefined;
    }

    const tick = () => {
      const left = Math.max(0, endRef.current - Date.now());
      setState({ key, ms: left });
      if (left <= 0 && !firedRef.current) {
        firedRef.current = true;
        clearInterval(id);
        onExpireRef.current?.();
      }
    };

    const id = setInterval(tick, intervalMs);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    tick();

    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [getEndTime, intervalMs, key]);

  const fresh = state.key === key && state.ms !== null;
  const remainingMs = state.ms ?? 0;
  return {
    remainingMs,
    remainingSeconds: Math.ceil(remainingMs / 1000),
    expired: hasTarget && fresh && remainingMs <= 0,
  };
}
