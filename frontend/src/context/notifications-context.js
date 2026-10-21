import { createContext } from 'react';

// Polling oraliqlari (ms). Muvaffaqiyatda har 60 s; xatoda eksponensial backoff: 30 -> 60 -> 120 -> 240 -> 300 (5 daq chegarasi).
export const POLL_INTERVAL_MS = 60_000;
export const BACKOFF_BASE_MS = 30_000;
export const BACKOFF_MAX_MS = 300_000;
// Hodisa (focus / visibilitychange / online) sabab so'rovlar orasidagi minimal masofa (ikki hodisa ikki so'rov bo'lmasin).
export const EVENT_MIN_GAP_MS = 1_000;

export function backoffDelay(failures) {
  return Math.min(BACKOFF_BASE_MS * 2 ** Math.max(0, failures - 1), BACKOFF_MAX_MS);
}

// Provider bo'lmasa (masalan, izolyatsiyada renderlangan komponent testi) — inert qiymat: polling ham, so'rov ham yo'q.
export const INERT_NOTIFICATIONS = Object.freeze({
  count: 0,
  version: 0,
  enabled: false,
  refresh: () => Promise.resolve(),
  adjust: () => {},
  sync: () => {},
});

export const NotificationsContext = createContext(INERT_NOTIFICATIONS);
