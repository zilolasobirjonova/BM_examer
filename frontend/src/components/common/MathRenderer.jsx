import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { parseMath } from '../../utils/parseMath';
import './MathRenderer.css';

// Xizmat ko'rsatishni rad etish (DoS) himoyasi: foydalanuvchi matni (savol matni) ishonchsiz.
export const MAX_FORMULA_LENGTH = 2000; // bitta formula uzunligi; undan uzuni formulasiz, oddiy matn sifatida chiqadi
export const MAX_FORMULAS = 200; // bitta matndagi render qilinadigan formulalar soni; qolgani oddiy matn
export const MAX_MATH_TEXT_LENGTH = 20000; // formulalar qidiriladigan matn uzunligi; qolgan qismi oddiy matn

function renderFormula(source, displayMode) {
  try {
    // XAVFSIZLIK: trust:false (href, includegraphics va h.k. o'chiq), throwOnError:false
    // (xato formula ham qizil matn sifatida chiqadi, ilova yiqilmaydi). maxExpand — makro rekursiyasi
    // (def a{aa}), maxSize — rule{99999em}{99999em} kabi ulkan o'lchamlar. dangerouslySetInnerHTML
    // FAQAT shu katex chiqishi uchun ishlatiladi; oddiy matn React orqali escape qilinadi.
    return katex.renderToString(source, {
      displayMode,
      throwOnError: false,
      trust: false,
      strict: 'ignore',
      output: 'htmlAndMathml',
      maxExpand: 1000,
      maxSize: 10,
      minRuleThickness: 0.04,
    });
  } catch {
    return null; // ATAYIN: KaTeX render qila olmasa chaqiruvchi oddiy matnga qaytadi (throwOnError:false, xato foydalanuvchiga ko'rsatilmaydi)
  }
}

const literal = (seg) => (seg.type === 'block' ? `$$${seg.value}$$` : `$${seg.value}$`);

/** Matnni segmentlarga ajratadi; chegaradan oshgan qismlar formulasiz (to'liq matn sifatida) qoladi. */
function buildSegments(text) {
  const source = String(text ?? '');
  const head = source.length > MAX_MATH_TEXT_LENGTH ? source.slice(0, MAX_MATH_TEXT_LENGTH) : source;
  const tail = source.length > MAX_MATH_TEXT_LENGTH ? source.slice(MAX_MATH_TEXT_LENGTH) : '';
  const segments = parseMath(head);
  if (tail) segments.push({ type: 'text', value: tail });
  return segments;
}

/**
 * `$...$` (inline) va `$$...$$` (blok) formulalarni KaTeX bilan chiqaradi,
 * qolgan matn escape qilinadi (HTML sifatida talqin qilinmaydi).
 */
export default function MathRenderer({ text, className = '', as: Tag = 'span' }) {
  const nodes = useMemo(() => {
    const out = [];
    let rendered = 0;
    buildSegments(text).forEach((seg, idx) => {
      if (seg.type === 'text') {
        out.push(<span key={idx}>{seg.value}</span>);
        return;
      }
      const isBlock = seg.type === 'block';
      if (seg.value.length > MAX_FORMULA_LENGTH || rendered >= MAX_FORMULAS) {
        out.push(<span key={idx}>{literal(seg)}</span>);
        return;
      }
      rendered += 1;
      const html = renderFormula(seg.value, isBlock);
      if (html == null) {
        out.push(<span key={idx}>{literal(seg)}</span>);
        return;
      }
      out.push(
        <span
          key={idx}
          className={isBlock ? 'math-block' : 'math-inline'}
          data-math={isBlock ? 'block' : 'inline'}
          // eslint-disable-next-line react/no-danger -- yagona joy: KaTeX chiqishi (trust:false), foydalanuvchi matni emas
          dangerouslySetInnerHTML={{ __html: html }}
        />,
      );
    });
    return out;
  }, [text]);

  return <Tag className={`math-text ${className}`}>{nodes}</Tag>;
}
