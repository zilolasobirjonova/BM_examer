import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { parseMath } from '../../utils/parseMath';
import './MathRenderer.css';

function renderFormula(source, displayMode) {
  try {
    // XAVFSIZLIK: trust:false (\href, \includegraphics va h.k. o'chiq), throwOnError:false
    // (xato formula ham qizil matn sifatida chiqadi, ilova yiqilmaydi). dangerouslySetInnerHTML
    // FAQAT shu katex chiqishi uchun ishlatiladi; oddiy matn React orqali escape qilinadi.
    return katex.renderToString(source, {
      displayMode,
      throwOnError: false,
      trust: false,
      strict: 'ignore',
      output: 'htmlAndMathml',
      maxExpand: 1000,
    });
  } catch {
    return null;
  }
}

/**
 * `$...$` (inline) va `$$...$$` (blok) formulalarni KaTeX bilan chiqaradi,
 * qolgan matn escape qilinadi (HTML sifatida talqin qilinmaydi).
 */
export default function MathRenderer({ text, className = '', as: Tag = 'span' }) {
  const nodes = useMemo(
    () =>
      parseMath(text).map((seg, idx) => {
        if (seg.type === 'text') return <span key={idx}>{seg.value}</span>;
        const isBlock = seg.type === 'block';
        const html = renderFormula(seg.value, isBlock);
        if (html == null) {
          return <span key={idx}>{isBlock ? `$$${seg.value}$$` : `$${seg.value}$`}</span>;
        }
        return (
          <span
            key={idx}
            className={isBlock ? 'math-block' : 'math-inline'}
            data-math={isBlock ? 'block' : 'inline'}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      }),
    [text],
  );

  return <Tag className={`math-text ${className}`}>{nodes}</Tag>;
}
