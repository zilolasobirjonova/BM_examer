/**
 * Til bayrog'i (inline SVG, 20x14): emoji bayroqlar Windows'da harf bo'lib ko'rinadi, shuning uchun SVG.
 * Dekorativ (aria-hidden): til nomi har doim yonida MATN sifatida turadi. Ramka tokendan — yorug' va qorong'i temada ko'rinadi.
 */
const FLAGS = {
  uz: (
    <>
      <rect width="20" height="14" fill="#ffffff" />
      <rect width="20" height="4.2" fill="#0099b5" />
      <rect y="9.8" width="20" height="4.2" fill="#1eb53a" />
      <rect y="4.2" width="20" height="0.6" fill="#ce1126" />
      <rect y="9.2" width="20" height="0.6" fill="#ce1126" />
      <circle cx="3.6" cy="2.1" r="1.45" fill="#ffffff" />
      <circle cx="4.15" cy="2.1" r="1.2" fill="#0099b5" />
      <circle cx="6.4" cy="1.1" r="0.35" fill="#ffffff" />
      <circle cx="7.6" cy="2.1" r="0.35" fill="#ffffff" />
      <circle cx="6.4" cy="3.1" r="0.35" fill="#ffffff" />
    </>
  ),
  ru: (
    <>
      <rect width="20" height="14" fill="#ffffff" />
      <rect y="4.67" width="20" height="4.67" fill="#0039a6" />
      <rect y="9.33" width="20" height="4.67" fill="#d52b1e" />
    </>
  ),
  en: (
    <>
      <rect width="20" height="14" fill="#012169" />
      <path d="M0 0L20 14M20 0L0 14" stroke="#ffffff" strokeWidth="2.6" />
      <path d="M0 0L20 14M20 0L0 14" stroke="#c8102e" strokeWidth="1" />
      <path d="M10 0V14M0 7H20" stroke="#ffffff" strokeWidth="4.6" />
      <path d="M10 0V14M0 7H20" stroke="#c8102e" strokeWidth="2.6" />
    </>
  ),
};

export default function Flag({ lang, className = '' }) {
  const shape = FLAGS[lang];
  if (!shape) return null;
  return (
    <svg
      className={`flag ${className}`.trim()}
      width="20"
      height="14"
      viewBox="0 0 20 14"
      aria-hidden="true"
      focusable="false"
    >
      {shape}
    </svg>
  );
}
