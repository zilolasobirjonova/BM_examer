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

    // Sahifa yuklanishi/yangilanishi (F5, yorliqni yopish) chiqish emas: `beforeunload` dialogi oynani blur qiladi va
    // brauzer unload paytida to'liq ekrandan chiqaradi. `beforeunload` dan keyin hodisalar sanalmaydi; foydalanuvchi
    // dialogda "Qolish"ni tanlasa, fokus qaytganda (yoki kiritishda) bayroq tushadi. `pagehide` — qaytmas.
    let unloading = false;
    let clearTimer = null;
    const onBeforeUnload = () => {
      unloading = true;
    };
    const onPageHide = () => {
      unloading = true;
    };
    const onPageShow = (e) => {
      if (e.persisted) unloading = false; // bfcache'dan qaytish
    };
    function onRefocus() {
      // setTimeout 0: dialog vaqtida navbatga tushgan blur/fullscreenchange bayroq tushishidan OLDIN qayta ishlansin.
      clearTimeout(clearTimer);
      clearTimer = setTimeout(() => {
        unloading = false;
      }, 0);
    }

    const count = () => {
      if (unloading) return;
      const now = Date.now();
      if (now - lastCountedAt < throttleMs) return;
      lastCountedAt = now;
      onSwitchRef.current?.();
    };
    const leave = () => {
      if (unloading) return;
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
    window.addEventListener('focus', onRefocus);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    if (fullscreen) document.addEventListener('fullscreenchange', onFullscreen);
    return () => {
      clearTimeout(clearTimer);
      window.removeEventListener('focus', onRefocus);
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', back);
      document.removeEventListener('fullscreenchange', onFullscreen);
    };
  }, [active, throttleMs, fullscreen]);
}
