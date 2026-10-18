/**
 * Formulali matnning oddiy-matn ko'rinishi (ekran o'quvchi / aria-label uchun).
 * KaTeX'ning yashirin MathML'i ba'zi yordamchi texnologiyalarda (va axe'da) forma elementining nomini bermaydi,
 * shuning uchun formulali variantlarga aniq `aria-label` beriladi: `$` belgilari olib tashlanadi,
 * `\frac{1}{2}` -> "frac 1 2" kabi oddiylashtiriladi. Formulasiz matnda `null` (label mazmunidan olinadi).
 */
export function plainMathLabel(text) {
  const source = String(text ?? '');
  if (!source.includes('$')) return null;
  const plain = source
    .replace(/\\\$/g, '') // `\$` — literal dollar (vaqtincha belgi: private-use)
    .replace(/\$+/g, ' ')
    .replace(/\\([a-zA-Z]+)/g, ' $1 ') // \frac -> frac
    .replace(/[{}\\]/g, ' ')
    .replace(//g, '$')
    .replace(/\s+/g, ' ')
    .trim();
  return plain || null;
}
