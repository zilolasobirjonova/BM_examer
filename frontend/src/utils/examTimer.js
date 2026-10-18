// Imtihon taymeri darajalari: 5 daqiqadan kam — ogohlantirish, 1 daqiqadan kam — xavf.
export const WARNING_SECONDS = 300;
export const DANGER_SECONDS = 60;

export function timerLevel(remainingSeconds, expired) {
  if (expired) return 'expired';
  if (remainingSeconds <= DANGER_SECONDS) return 'danger';
  if (remainingSeconds <= WARNING_SECONDS) return 'warning';
  return 'ok';
}
