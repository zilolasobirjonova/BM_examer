import client from './client';
import { get } from './http';

// Backend: backend/apps/notifications/views.py. Faqat O'Z bildirishnomalari (boshqasiniki 404).
//  - list: sahifalangan `{count,next,previous,results,unread_count}` (`unread_count` — sahifa/filtrdan mustaqil jami o'qilmaganlar), yangisi birinchi; `is_read=true|false` (noto'g'ri qiymat 400 invalid_filter).
//  - unread-count: `{count}` (bitta indeksli COUNT — polling uchun arzon).
//  - read: idempotent, bildirishnomani qaytaradi; read-all: `{updated}`; DELETE: 204.

export const listNotifications = (params, opts) => get('/notifications/', params, opts);
export const getUnreadCount = (opts) => get('/notifications/unread-count/', undefined, opts);
export const markNotificationRead = (id, { signal } = {}) => client.post(`/notifications/${id}/read/`, undefined, { signal }).then((r) => r.data);
export const markAllNotificationsRead = ({ signal } = {}) => client.post('/notifications/read-all/', undefined, { signal }).then((r) => r.data);
export const deleteNotification = (id, { signal } = {}) => client.delete(`/notifications/${id}/`, { signal }).then(() => undefined);
