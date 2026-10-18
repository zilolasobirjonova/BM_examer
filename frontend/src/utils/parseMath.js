// Matnni oddiy matn / inline ($...$) / blok ($$...$$) segmentlariga ajratadi.
//
// Qoidalar:
//  - `\$` — literal dollar belgisi (matnda `$` bo'lib chiqadi; formula ichida KaTeX'ga `\$` beriladi)
//  - Inline: ochuvchi `$` dan keyin bo'sh joy yo'q, yopuvchi `$` dan oldin bo'sh joy yo'q va
//    undan keyin raqam yo'q, qator uzilishi yo'q  ("5$ va 10$" formula hisoblanmaydi)
//  - Yopilmagan `$` — oddiy matn.

function findClosing(text, from, delimiter, allowNewline) {
  let i = from;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (!allowNewline && ch === '\n') return -1;
    if (text.startsWith(delimiter, i)) return i;
    i += 1;
  }
  return -1;
}

export function parseMath(input) {
  const text = String(input ?? '');
  const segments = [];
  let buffer = '';

  const pushText = () => {
    if (buffer) segments.push({ type: 'text', value: buffer });
    buffer = '';
  };

  let i = 0;
  while (i < text.length) {
    const ch = text[i];

    // Juft backslash escape EMAS: `C:\\$x$` -> matn `C:\\` + formula `x` (ikkala backslash matnda qoladi).
    if (ch === '\\' && text[i + 1] === '\\') {
      buffer += '\\\\';
      i += 2;
      continue;
    }

    if (ch === '\\' && text[i + 1] === '$') {
      buffer += '$';
      i += 2;
      continue;
    }

    if (ch === '$') {
      if (text.startsWith('$$', i)) {
        const end = findClosing(text, i + 2, '$$', true);
        const content = end === -1 ? '' : text.slice(i + 2, end);
        if (end !== -1 && content.trim()) {
          pushText();
          segments.push({ type: 'block', value: content.trim() });
          i = end + 2;
          continue;
        }
        buffer += '$$';
        i += 2;
        continue;
      }

      const end = findClosing(text, i + 1, '$', false);
      if (end !== -1) {
        const content = text.slice(i + 1, end);
        const valid = content.length > 0 && !/^\s/.test(content) && !/\s$/.test(content) && !/\d/.test(text[end + 1] ?? '');
        if (valid) {
          pushText();
          segments.push({ type: 'inline', value: content });
          i = end + 1;
          continue;
        }
      }
      buffer += '$';
      i += 1;
      continue;
    }

    buffer += ch;
    i += 1;
  }
  pushText();
  return segments;
}
