import useTheme from '../../hooks/useTheme';
import './Floral.css';

/**
 * Dekorativ gul SVG'lari (FAQAT "rose" rang sxemasi: boshqa sxemalarda CSS bilan yashirilgan, sprite ham chiqarilmaydi). Tashqi rasm/shrift yo'q: barcha shakllar shu yerda,
 * ranglar CSS tokenlardan (--petal-1..3, --leaf) — tema bilan almashadi.
 *
 * <FloralSprite /> ilovada BIR marta chiqariladi (App.jsx); <Floral name="rose" /> unga <use> bilan murojaat qiladi.
 * Hammasi aria-hidden, focusable=false, pointer-events:none.
 */
export function FloralSprite() {
  return (
    <svg className="floral-sprite" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <symbol id="bm-rose" viewBox="0 0 100 100">
          <g fill="var(--petal-1)" stroke="var(--petal-2)" strokeWidth="1.5">
            <circle cx="50" cy="24" r="20" />
            <circle cx="74" cy="42" r="20" />
            <circle cx="65" cy="71" r="20" />
            <circle cx="35" cy="71" r="20" />
            <circle cx="26" cy="42" r="20" />
          </g>
          <g fill="var(--petal-2)" fillOpacity="0.6" stroke="var(--petal-2)" strokeWidth="1.2">
            <circle cx="50" cy="38" r="13" />
            <circle cx="62" cy="50" r="13" />
            <circle cx="42" cy="58" r="13" />
          </g>
          <path d="M50 44c6 0 8 8 2 10s-9-4-5-8" stroke="var(--petal-1)" strokeWidth="2" fill="none" strokeLinecap="round" />
        </symbol>
        <symbol id="bm-daisy" viewBox="0 0 100 100">
          <g fill="var(--petal-3)" stroke="var(--petal-2)" strokeWidth="1">
            <ellipse cx="50" cy="20" rx="9" ry="19" />
            <ellipse cx="50" cy="20" rx="9" ry="19" transform="rotate(45 50 50)" />
            <ellipse cx="50" cy="20" rx="9" ry="19" transform="rotate(90 50 50)" />
            <ellipse cx="50" cy="20" rx="9" ry="19" transform="rotate(135 50 50)" />
            <ellipse cx="50" cy="20" rx="9" ry="19" transform="rotate(180 50 50)" />
            <ellipse cx="50" cy="20" rx="9" ry="19" transform="rotate(225 50 50)" />
            <ellipse cx="50" cy="20" rx="9" ry="19" transform="rotate(270 50 50)" />
            <ellipse cx="50" cy="20" rx="9" ry="19" transform="rotate(315 50 50)" />
          </g>
          <circle cx="50" cy="50" r="10" fill="var(--petal-1)" stroke="var(--petal-2)" strokeWidth="1.5" />
        </symbol>
        <symbol id="bm-tulip" viewBox="0 0 100 100">
          <path d="M50 94V52" stroke="var(--leaf)" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M50 80c-14-2-22-10-24-18 12 0 20 6 24 18z" fill="var(--leaf)" />
          <path
            d="M28 18c0 22 4 38 22 38s22-16 22-38c-8 6-14 6-22-4-8 10-14 10-22 4z"
            fill="var(--petal-2)"
            stroke="var(--petal-1)"
            strokeWidth="1.5"
          />
          <path d="M50 14c-4 12-4 26 0 42" stroke="var(--petal-1)" strokeWidth="2" fill="none" />
        </symbol>
        <symbol id="bm-sprig" viewBox="0 0 160 100">
          <path d="M6 94C40 80 90 60 150 10" stroke="var(--leaf)" strokeWidth="3" strokeLinecap="round" fill="none" />
          <g fill="var(--leaf)">
            <ellipse cx="34" cy="76" rx="14" ry="6" transform="rotate(-30 34 76)" />
            <ellipse cx="60" cy="62" rx="14" ry="6" transform="rotate(-50 60 62)" />
            <ellipse cx="88" cy="48" rx="14" ry="6" transform="rotate(-35 88 48)" />
            <ellipse cx="116" cy="30" rx="13" ry="5.5" transform="rotate(-50 116 30)" />
          </g>
          <circle cx="150" cy="10" r="7" fill="var(--petal-2)" />
          <circle cx="128" cy="44" r="5" fill="var(--petal-1)" stroke="var(--petal-2)" />
          <circle cx="72" cy="78" r="5" fill="var(--petal-3)" />
        </symbol>
      </defs>
    </svg>
  );
}

/** Sprite faqat "rose" sxemasida chiqariladi (boshqa sxemalarda gul ko'rinmaydi — ortiqcha DOM kerak emas). */
export function SchemeFloralSprite() {
  const { scheme } = useTheme();
  return scheme === 'rose' ? <FloralSprite /> : null;
}

/** Bitta gul/shoxcha. `className` orqali o'lcham va joylashuv beriladi. */
export default function Floral({ name = 'rose', className = '' }) {
  return (
    <svg className={`floral floral--${name} ${className}`.trim()} aria-hidden="true" focusable="false">
      <use href={`#bm-${name}`} />
    </svg>
  );
}
