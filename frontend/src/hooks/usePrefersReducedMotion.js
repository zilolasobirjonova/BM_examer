import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(callback) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mql = window.matchMedia(QUERY);
  if (mql.addEventListener) mql.addEventListener('change', callback);
  else if (mql.addListener) mql.addListener(callback);
  return () => {
    if (mql.removeEventListener) mql.removeEventListener('change', callback);
    else if (mql.removeListener) mql.removeListener(callback);
  };
}

const getSnapshot = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY).matches : false);

/** Foydalanuvchi "harakatni kamaytirish" ni yoqqanmi (grafik animatsiyalarini o'chirish uchun). */
export default function usePrefersReducedMotion() {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
