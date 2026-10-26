import { useEffect, useRef, useState } from 'react';
import { FiCheck, FiFlag } from 'react-icons/fi';
import { useT } from '../../i18n';
import './Exam.css';

/**
 * Savol raqamlari to'ri. Har katak — tugma: holat (javob berilgan / javobsiz / belgilangan / joriy) rang EMAS,
 * ikonka + `aria-label` matni bilan ham beriladi. Bitta tab to'xtash joyi (roving tabindex): Chap/O'ng/Yuqori/Pastki
 * strelkalar, Home/End; Enter/Space tanlaydi. 100 savol ham bitta Tab to'xtash joyi.
 *
 * @param {object} props
 * @param {number} props.total
 * @param {number} props.current           joriy indeks (0 dan)
 * @param {(i:number) => boolean} props.isAnswered
 * @param {(i:number) => boolean} props.isFlagged
 * @param {(i:number) => void} props.onSelect
 */
export default function QuestionNavigator({ total, current, isAnswered, isFlagged, onSelect, locked = false }) {
  const t = useT();
  // Tab to'xtash joyi: foydalanuvchi strelka bilan yurgan bo'lsa o'sha, aks holda (yoki joriy savol o'zgarsa) joriy savol.
  const [moved, setMoved] = useState({ base: current, index: current });
  const focusIndex = moved.base === current ? moved.index : current;
  const listRef = useRef(null);
  const moveFocus = useRef(false);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    listRef.current?.querySelector(`[data-index="${focusIndex}"]`)?.focus();
  }, [focusIndex]);

  const columns = () => {
    const cells = listRef.current?.querySelectorAll('[data-index]');
    if (!cells || cells.length < 2) return 5;
    const top = cells[0].offsetTop;
    let n = 0;
    while (n < cells.length && cells[n].offsetTop === top) n += 1;
    return Math.max(1, n);
  };

  const onKeyDown = (e) => {
    const cols = columns();
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols };
    let next = null;
    if (e.key in step) next = Math.min(total - 1, Math.max(0, focusIndex + step[e.key]));
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = total - 1;
    if (next === null) return;
    e.preventDefault();
    moveFocus.current = true;
    setMoved({ base: current, index: next });
  };

  const cells = Array.from({ length: total }, (_, i) => {
    const answered = isAnswered(i);
    const flagged = isFlagged(i);
    const label = `${t(answered ? 'exam.navigator.cellAnswered' : 'exam.navigator.cellUnanswered', { n: i + 1 })}${flagged ? t('exam.navigator.cellFlagged') : ''}`;
    return (
      <li key={i}>
        <button
          type="button"
          data-index={i}
          className={`qnav__cell ${answered ? 'is-answered' : ''} ${flagged ? 'is-flagged' : ''} ${i === current ? 'is-current' : ''}`}
          tabIndex={i === focusIndex ? 0 : -1}
          aria-label={label}
          aria-current={i === current ? 'step' : undefined}
          disabled={locked}
          onClick={() => onSelect(i)}
          onFocus={() => setMoved({ base: current, index: i })}
          onKeyDown={onKeyDown}
        >
          <span className="qnav__num">{i + 1}</span>
          {answered && <FiCheck className="qnav__icon qnav__icon--ok" aria-hidden="true" />}
          {flagged && <FiFlag className="qnav__icon qnav__icon--flag" aria-hidden="true" />}
        </button>
      </li>
    );
  });

  return (
    <ol className="qnav" ref={listRef} aria-label={t('exam.navigator.list')} data-no-shortcuts>
      {cells}
    </ol>
  );
}

/** Belgilar izohi (legenda): ma'no matnda ham beriladi. */
export function NavigatorLegend() {
  const t = useT();
  return (
    <ul className="qnav-legend" aria-label={t('exam.navigator.legend')}>
      <li>
        <span className="qnav-legend__swatch is-answered" aria-hidden="true">
          <FiCheck />
        </span>{' '}
        {t('exam.navigator.legendAnswered')}
      </li>
      <li>
        <span className="qnav-legend__swatch" aria-hidden="true" /> {t('exam.navigator.legendUnanswered')}
      </li>
      <li>
        <span className="qnav-legend__swatch is-flagged" aria-hidden="true">
          <FiFlag />
        </span>{' '}
        {t('exam.navigator.legendFlagged')}
      </li>
    </ul>
  );
}
