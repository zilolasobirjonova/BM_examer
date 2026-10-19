import { useEffect } from 'react';

/**
 * Disclosure naqshi uchun yopilish qoidalari (ARIA menu EMAS): ochiq bo'lganda
 *  - Esc yopadi va fokusni trigger'ga qaytaradi;
 *  - tashqariga bosish (mousedown) yopadi;
 *  - Tab/Shift+Tab bilan konteynerdan chiqib ketish (focusin tashqarida) yopadi — fokus o'g'irlanmaydi.
 * Navbar foydalanuvchi menyusi va bildirishnoma paneli ishlatadi.
 */
export default function useDismissable({ open, onClose, containerRef, triggerRef }) {
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) onClose();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        onClose();
        triggerRef.current?.focus();
      }
    };
    const onFocusIn = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) onClose();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [open, onClose, containerRef, triggerRef]);
}
