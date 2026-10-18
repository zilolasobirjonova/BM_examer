import { putHandoff, setActiveAttempt } from './attemptStore';

/**
 * Start javobidan sessiya quradi. `serverOffsetMs = serverNow - clientNow` JAVOB QABUL QILINGAN paytda o'lchanadi:
 * taymer tugash vaqtini `expires_at - offset` (mijoz soati) deb hisoblaydi, ya'ni server `remaining_seconds` ga mos.
 * (Tarmoq kechikishi ~RTT/2 ga mijozga biroz ko'proq vaqt beradi — server 30 s imtiyoz bilan qoplaydi.)
 */
export function buildSession(data, receivedAt = Date.now()) {
  const serverNow = Date.parse(data.attempt.server_time);
  const serverOffsetMs = Number.isNaN(serverNow) ? 0 : serverNow - receivedAt;
  return { data, serverOffsetMs, receivedAt };
}

/** Boshlangan urinishni eslab qoladi va take sahifasiga (xotira orqali) uzatadi. */
export function beginSession(testId, data) {
  const session = buildSession(data);
  const expires = Date.parse(data.attempt.expires_at);
  setActiveAttempt(testId, {
    attemptId: data.attempt.id,
    expiresAtClientMs: Number.isNaN(expires) ? null : expires - session.serverOffsetMs,
  });
  putHandoff(testId, session);
  return session;
}
