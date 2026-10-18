import { useEffect, useRef } from 'react';

export const TAB_SWITCH_THROTTLE_MS = 1500;

/**
 * Boshqa oynaga/tabga o'tishni aniqlaydi (anti-cheating). Bitta "chiqish" = bitta hisoblash:
 *  - `visibilitychange` (hidden) va `window blur` ODDATDA ikkalasi ham keladi — "tashqarida" bayrog'i bilan bittaga
 *    birlashtiriladi (qaytib kelganda: focus / visible bo'lganda bayroq tushadi);
 *  - ketma-ket hisoblashlar orasida kamida `throttleMs` (tez alt-tab spami);
 *  - `blur` faqat sahifa HAQIQATAN fokusni yo'qotganda sanaladi: `document.hasFocus()` false yoki sahifa yashirin.
 *    Sahifa ichidagi iframe/ichki oynaga fokus ko'chishi (hasFocus true qoladi) hisoblanmaydi; ichki Modal
 *    window blur keltirmaydi.
 * `active=false` bo'lganda (topshirilgandan keyin) hech narsa tinglanmaydi.
 *
 * @param {object} opts
 * @param {boolean} opts.active
 * @param {() => void} opts.onSwitch  har hisoblangan chiqishda bir marta
 */
export default function useTabSwitchTracker({ active, onSwitch, throttleMs = TAB_SWITCH_THROTTLE_MS }) {
  const onSwitchRef = useRef(onSwitch);
  useEffect(() => {
    onSwitchRef.current = onSwitch;
  }, [onSwitch]);

  useEffect(() => {
    if (!active) return undefined;
    let away = false;
    let lastCountedAt = -Infinity;

    const leave = () => {
      if (away) return;
      away = true;
      const now = Date.now();
      if (now - lastCountedAt < throttleMs) return;
      lastCountedAt = now;
      onSwitchRef.current?.();
    };
    const back = () => {
      if (document.visibilityState !== 'hidden') away = false;
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') leave();
      else back();
    };
    const onBlur = () => {
      const pageHasFocus = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
      if (document.visibilityState === 'hidden' || !pageHasFocus) leave();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', back);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', back);
    };
  }, [active, throttleMs]);
}
