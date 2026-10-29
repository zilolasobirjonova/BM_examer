import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Faqat ochiq (hisobsiz ko'rinadigan) sahifalar indekslanadi; qolgani — shaxsiy/ilova ichidagi. */
export const INDEXABLE_PATHS = Object.freeze(['/', '/login', '/register', '/about', '/guide', '/verify', '/privacy', '/terms']);
export const ROBOTS_INDEX = 'index,follow';
export const ROBOTS_NOINDEX = 'noindex,nofollow';

/** Yo'l (pathname) uchun `robots` qiymati. Oxiridagi `/` e'tiborga olinmaydi; `/login/x` indekslanmaydi. */
export function robotsFor(pathname) {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  return INDEXABLE_PATHS.includes(clean) ? ROBOTS_INDEX : ROBOTS_NOINDEX;
}

/** `<meta name="robots">` ni yaratadi/yangilaydi. SPA: marshrut almashganda qayta hisoblanadi. */
export function applyRobots(value) {
  let meta = document.head.querySelector('meta[name="robots"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'robots');
    document.head.appendChild(meta);
  }
  if (meta.getAttribute('content') !== value) meta.setAttribute('content', value);
}

/** Router ichida bir marta (App) chaqiriladi. */
export default function useRobots() {
  const { pathname } = useLocation();
  useEffect(() => {
    applyRobots(robotsFor(pathname));
  }, [pathname]);
}
