// Imtihon vaqt ogohlantirishi uchun qisqa ovoz signali (WebAudio). Faqat o'quvchi toggle'ni yoqqanda ishlatiladi.
// Brauzer autoplay siyosati: AudioContext FOYDALANUVCHI HARAKATI (toggle bosilishi) ichida yaratiladi/resume qilinadi
// (`primeAudio`); undan keyin taymer chegaralarida (5 va 1 daqiqa) ovoz chiqadi. Hamma xato (AudioContext yo'q,
// bloklangan, yopilgan) JIM yutiladi — imtihon ovozsiz ham to'liq ishlaydi.

export const SOUND_KEY = 'bm:exam-sound';

let ctx = null;

function getContextClass() {
  if (typeof window === 'undefined') return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

/** Saqlangan tanlov (default o'chiq). */
export function loadSoundPref() {
  try {
    return localStorage.getItem(SOUND_KEY) === '1';
  } catch {
    return false;
  }
}
export function saveSoundPref(on) {
  try {
    localStorage.setItem(SOUND_KEY, on ? '1' : '0');
  } catch {
    /* storage yo'q — faqat joriy sessiya */
  }
}

/** Foydalanuvchi harakati ichida chaqiring: kontekstni yaratadi va (to'xtatilgan bo'lsa) davom ettiradi. true — tayyor. */
export function primeAudio() {
  try {
    const Ctor = getContextClass();
    if (!Ctor) return false;
    if (!ctx || ctx.state === 'closed') ctx = new Ctor();
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
    return true;
  } catch {
    ctx = null;
    return false;
  }
}

/**
 * `count` ta qisqa signal (0.18 s, 880 Hz), oralig'i 0.3 s. Past ovoz (gain 0.15). Hech qachon xato otmaydi.
 * @returns {boolean} signal rejalashtirildimi
 */
export function playBeeps(count = 1) {
  try {
    if (!ctx || ctx.state === 'closed') return false;
    const start = ctx.currentTime;
    for (let i = 0; i < count; i += 1) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      const t0 = start + i * 0.3;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.15, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.2);
    }
    return true;
  } catch {
    return false;
  }
}

/** Faqat testlar uchun. */
export function resetAudioForTests() {
  ctx = null;
}
