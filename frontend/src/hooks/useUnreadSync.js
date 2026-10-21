import { useEffect } from 'react';
import useNotifications from './useNotifications';

/**
 * Bildirishnomalar ro'yxati javobidagi `unread_count` ni navbar nishoniga sinxronlaydi (alohida so'rovsiz).
 * `data` — `listNotifications()` natijasi; faqat yangi javob kelganda ishlaydi.
 */
export default function useUnreadSync(data) {
  const { sync } = useNotifications();
  const unread = data?.unread_count;
  useEffect(() => {
    if (typeof unread === 'number' && Number.isFinite(unread)) sync(unread);
  }, [data, unread, sync]);
}
