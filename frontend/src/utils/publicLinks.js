// Ommaviy sahifalar havolalari (matn: tarjima kaliti `labelKey`, komponentda t(labelKey)) (PublicLayout sarlavhasi; Footer ham shu manzillarga bog'liq).
export const PUBLIC_LINKS = Object.freeze([
  { to: '/about', labelKey: 'layout.publicLinks.about' },
  { to: '/guide', labelKey: 'layout.publicLinks.guide' },
  { to: '/verify', labelKey: 'layout.publicLinks.verify' },
]);

// Huquqiy sahifalar: faqat Footer'da (sarlavha navigatsiyasini to'ldirmaydi) va ro'yxatdan o'tish formasida.
export const LEGAL_LINKS = Object.freeze([
  { to: '/privacy', labelKey: 'public.legal.link.privacy' },
  { to: '/terms', labelKey: 'public.legal.link.terms' },
]);
