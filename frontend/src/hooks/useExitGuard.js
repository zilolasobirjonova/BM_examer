import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Faol urinishdan tasodifan chiqib ketishdan himoya.
 *  1) `beforeunload` — yorliqni yopish / yangilash / tashqi havola (brauzerning o'z oynasi).
 *  2) Brauzer "Orqaga": sahifa ochilganda tarixga bitta "qo'riqchi" yozuv qo'shiladi; Orqaga bosilsa (popstate)
 *     sahifa o'zgarmaydi, `pending` o'rnatiladi (ConfirmModal ko'rsatiladi). Tasdiqlansa — haqiqiy orqaga,
 *     bekor qilinsa qo'riqchi qayta qo'yiladi.
 *  3) Ichki havola bosilishi (capture): navigatsiya to'xtatiladi va `pending` o'rnatiladi.
 *
 * Ilova `BrowserRouter` ishlatadi (data router emas), shuning uchun `useBlocker` mavjud emas — shu sabab qo'lda.
 * `active=false` bo'lganda (topshirilgan) hamma narsa o'chadi.
 *
 * @param {object} opts
 * @param {boolean} opts.active
 * @param {(href:string) => void} opts.navigate  tasdiqlangan ichki havola uchun (react-router navigate)
 * @returns {{ pending: null|{type:'link'|'history', href?:string}, confirmLeave: () => void, stay: () => void }}
 */
export default function useExitGuard({ active, navigate }) {
  const [pending, setPending] = useState(null);
  const leavingRef = useRef(false);
  const navigateRef = useRef(navigate);
  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  useEffect(() => {
    if (!active) return undefined;
    leavingRef.current = false;

    const onBeforeUnload = (e) => {
      if (leavingRef.current) return;
      e.preventDefault();
      e.returnValue = ''; // eski brauzerlar uchun
    };

    const pushSentinel = () => {
      // Qayta ishga tushirishda (StrictMode, qayta render) qo'riqchini ikkilamaymiz.
      if (window.history.state?.bmExamGuard) return;
      window.history.pushState({ ...(window.history.state || {}), bmExamGuard: true }, '', window.location.href);
    };
    pushSentinel();

    const onPopState = () => {
      if (leavingRef.current) return;
      if (window.history.state?.bmExamGuard) return; // oldinga: qo'riqchining o'zi
      setPending({ type: 'history' });
    };

    const onClick = (e) => {
      if (leavingRef.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!anchor || (anchor.target && anchor.target !== '_self') || anchor.hasAttribute('download')) return;
      let url;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return; // tashqi: beforeunload ushlaydi
      const here = window.location.pathname + window.location.search;
      if (url.pathname + url.search === here) return; // shu sahifaning ichki (#) havolasi
      e.preventDefault();
      e.stopPropagation();
      setPending({ type: 'link', href: url.pathname + url.search + url.hash });
    };

    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('popstate', onPopState);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('popstate', onPopState);
      document.removeEventListener('click', onClick, true);
    };
  }, [active]);

  const confirmLeave = useCallback(() => {
    const target = pending;
    leavingRef.current = true;
    setPending(null);
    if (target?.type === 'link') navigateRef.current(target.href);
    else window.history.back();
  }, [pending]);

  const stay = useCallback(() => {
    if (pending?.type === 'history') {
      window.history.pushState({ ...(window.history.state || {}), bmExamGuard: true }, '', window.location.href);
    }
    setPending(null);
  }, [pending]);

  return { pending, confirmLeave, stay };
}
