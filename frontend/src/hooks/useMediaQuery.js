import { useCallback, useSyncExternalStore } from 'react';

/** CSS media query holati (masalan, '(max-width: 900px)'). matchMedia yo'q muhitda (SSR/eski) — false. */
export default function useMediaQuery(query) {
  const subscribe = useCallback(
    (cb) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => {};
      const mql = window.matchMedia(query);
      if (mql.addEventListener) mql.addEventListener('change', cb);
      else if (mql.addListener) mql.addListener(cb);
      // Zaxira: ba'zi muhitlarda (emulyatsiya qilingan viewport) 'change' kelmaydi, 'resize' esa keladi.
      window.addEventListener('resize', cb);
      return () => {
        window.removeEventListener('resize', cb);
        if (mql.removeEventListener) mql.removeEventListener('change', cb);
        else if (mql.removeListener) mql.removeListener(cb);
      };
    },
    [query],
  );
  const getSnapshot = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false);
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
