// react-hot-toast sozlamasi BITTA joyda (App.jsx <Toaster {...toasterProps(...)} />).
//
//  - Joylashuv: desktopda yuqori-o'ng, mobilda (<=640px) yuqori-markaz; ikkalasida ham Navbar (--navbar-h) TAGIDA,
//    uni yopib qo'ymaydi (default `top: 16px` Navbar ustiga tushardi).
//  - Davomiylik: muvaffaqiyat/oddiy 3.5-4 s, XATO 6 s (o'qishga ko'proq vaqt; xato matni uzunroq). Alohida chaqiruvlar
//    `{duration}` bilan uzaytirishi mumkin (masalan, ro'yxatdan o'tish xabari 8 s).
//  - ARIA: muvaffaqiyat/oddiy — `role=status aria-live=polite` (shovqin qilmaydi); xato — `role=alert aria-live=assertive`.
//  - Bir xil `id` (masalan 'new-notification') takroriy toast yaratmaydi — chaqiruvchi o'zi beradi.
export const TOAST_DURATION = Object.freeze({ default: 4000, success: 3500, error: 6000 });
export const MOBILE_QUERY = '(max-width: 640px)';

// Ranglar CSS tokenlardan (rejim/sxema avtomatik) — JS'da isDark kerak emas.
export function toasterProps({ isMobile }) {
  const style = {
    // Ranglar CSS tokenlardan (styles/index.css): rang sxemasi x rejim avtomatik; JS'da qattiq rang yo'q (Bosqich 15).
    background: 'var(--surface-solid)',
    color: 'var(--text)',
    border: '1px solid var(--border-strong)',
    maxWidth: 'min(420px, calc(100vw - 32px))',
    overflowWrap: 'anywhere',
  };
  return {
    position: isMobile ? 'top-center' : 'top-right',
    containerStyle: { top: 'calc(var(--navbar-h, 64px) + 8px)', right: 16, left: 16 },
    toastOptions: {
      duration: TOAST_DURATION.default,
      style,
      ariaProps: { role: 'status', 'aria-live': 'polite' },
      success: { duration: TOAST_DURATION.success, ariaProps: { role: 'status', 'aria-live': 'polite' } },
      error: { duration: TOAST_DURATION.error, ariaProps: { role: 'alert', 'aria-live': 'assertive' } },
    },
  };
}
