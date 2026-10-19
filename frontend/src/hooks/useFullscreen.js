import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { exitFullscreen, isFullscreenActive, isFullscreenSupported, requestFullscreen } from '../utils/fullscreen';

const subscribe = (cb) => {
  document.addEventListener('fullscreenchange', cb);
  return () => document.removeEventListener('fullscreenchange', cb);
};

/**
 * To'liq ekran holati (`fullscreenchange` bilan sinxron). `request()` FOYDALANUVCHI AMALI (click) ichida chaqirilishi kerak.
 * @returns {{ supported: boolean, active: boolean, request: () => Promise<boolean>, exit: () => Promise<void> }}
 */
export default function useFullscreen() {
  const active = useSyncExternalStore(subscribe, isFullscreenActive, () => false);
  const request = useCallback(() => requestFullscreen(), []);
  const exit = useCallback(() => exitFullscreen(), []);
  return { supported: isFullscreenSupported(), active, request, exit };
}

// Hozir ochiq imtihon seanslari soni (StrictMode'da mount -> unmount -> mount ketma-ketligi chiqishni keltirib chiqarmasin).
let liveSessions = 0;

/**
 * Komponent o'chganda (topshirildi / chiqish tasdiqlandi / xato chegarasi) to'liq ekrandan chiqadi. `setTimeout 0` —
 * StrictMode'ning soxta unmount'ida (darhol qayta mount) chiqib ketmaslik uchun.
 */
export function useExitFullscreenOnUnmount() {
  useEffect(() => {
    liveSessions += 1;
    return () => {
      liveSessions -= 1;
      setTimeout(() => {
        if (liveSessions === 0) exitFullscreen();
      }, 0);
    };
  }, []);
}
