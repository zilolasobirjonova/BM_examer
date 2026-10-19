import { useContext } from 'react';
import { NotificationsContext } from '../context/notifications-context';

/**
 * Bildirishnomalar holati: `count` (o'qilmaganlar), `version` (yangi bildirishnoma kelganda oshadi — ochiq ro'yxatlar
 * yangilanishi uchun), `refresh()` (sanoqni darhol qayta o'qish), `adjust(delta)` (mahalliy tuzatish: o'qildi -> -1).
 */
export default function useNotifications() {
  return useContext(NotificationsContext);
}
