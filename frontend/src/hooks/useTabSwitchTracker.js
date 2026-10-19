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
 * `fullscreen=true` (test `require_fullscreen` va brauzer qo'llab-quvvatlaydi): to'liq ekrandan CHIQISH (`fullscreenchange`,
 *    `document.fullscreenElement` yo'q) ham chiqish sifatida sanaladi — o'sha `throttleMs` bilan: brauzer yorliq almashganda to'liq
 *    ekrandan ham chiqarsa (visibility + fullscreenchange) bu BIR hisob. Esc bilan chiqishda blur/visibility kelmaydi — faqat
 *    shu hodisa sanaydi. To'liq ekranga KIRISH sanalmaydi.
 * `active=false` bo'lganda (topshirilgandan keyin) hech narsa tinglanmaydi.
 *
 * @param {object} opts
 * @param {boolean} opts.active
 * @param {() => void} opts.onSwitch  har hisoblangan chiqishda bir marta
 * @param {boolean} [opts.fullscreen]  to'liq ekrandan chiqishni ham sanash
 */
export default function useTabSwitchTracker({ active, onSwitch, throttleMs = TAB_SWITCH_THROTTLE_MS, fullscreen = false }) {
  const onSwitchRef = useRef(onSwitch);
  useEffect(() => {
    onSwitchRef.current = onSwitch;
  }, [onSwitch]);

  useEffect(() => {
    if (!active) return undefined;
    let away = false;
    let lastCountedAt = -Infinity;

    const count = () => {
      const now = Date.now();
      if (now - lastCountedAt < throttleMs) return;
      lastCountedAt = now;
      onSwitchRef.current?.();
    };
    const leave = () => {
      if (away) return;
      away = true;
      count();
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) count();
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
    if (fullscreen) document.addEventListener('fullscreenchange', onFullscreen);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', back);
      document.removeEventListener('fullscreenchange', onFullscreen);
    };
  }, [active, throttleMs, fullscreen]);
}
