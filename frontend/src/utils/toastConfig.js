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

export function toasterProps({ isDark, isMobile }) {
  const style = {
    background: isDark ? '#1b2140' : '#ffffff',
    color: isDark ? '#e8eaf6' : '#1b1f3b',
    border: `1px solid ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(27,31,59,0.14)'}`,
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
