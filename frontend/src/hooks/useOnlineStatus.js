import { useEffect, useRef, useState } from 'react';

export const RESTORED_VISIBLE_MS = 3000;

const readOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;

/**
 * `navigator.onLine` + `online`/`offline` hodisalari. DIQQAT: `onLine` ishonchsiz (true bo'lsa ham internet bo'lmasligi
 * mumkin) — bu faqat TEZKOR signal; haqiqiy API xatolari alohida ko'rsatiladi.
 * `restored` — oflayndan qaytgandan keyin qisqa vaqt (3 s) true bo'ladi ("Aloqa tiklandi").
 */
export default function useOnlineStatus({ restoredMs = RESTORED_VISIBLE_MS } = {}) {
  const [online, setOnline] = useState(readOnline);
  const [restored, setRestored] = useState(false);
  const wasOffline = useRef(!readOnline());

  useEffect(() => {
    let timer = null;
    const goOffline = () => {
      wasOffline.current = true;
      clearTimeout(timer);
      setOnline(false);
      setRestored(false);
    };
    const goOnline = () => {
      setOnline(true);
      if (!wasOffline.current) return; // oflayn bo'lmagan: "tiklandi" ko'rsatilmaydi
      wasOffline.current = false;
      setRestored(true);
      clearTimeout(timer);
      timer = setTimeout(() => setRestored(false), restoredMs);
    };
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, [restoredMs]);

  return { online, restored };
}
