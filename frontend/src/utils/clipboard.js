// Matnni buferga nusxalaydi. navigator.clipboard (faqat secure context: https/localhost) bo'lmasa yoki rad etilsa —
// vaqtinchalik <textarea> + document.execCommand('copy') (eski brauzer / http).
function legacyCopy(text) {
  const previous = document.activeElement;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.setAttribute('aria-hidden', 'true');
  area.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;';
  document.body.appendChild(area);
  let ok = false;
  try {
    area.select();
    area.setSelectionRange(0, text.length);
    ok = Boolean(document.execCommand && document.execCommand('copy'));
  } catch {
    ok = false;
  }
  area.remove();
  if (previous && typeof previous.focus === 'function') previous.focus();
  return ok;
}

/** @returns {Promise<boolean>} nusxalandimi */
export async function copyText(text) {
  const value = String(text ?? '');
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      /* ruxsat berilmagan / fokus yo'q -> zaxira usul */
    }
  }
  return legacyCopy(value);
}
