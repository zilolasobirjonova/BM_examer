import { useEffect, useRef } from 'react';
import { FiAlertTriangle, FiCheckCircle } from 'react-icons/fi';
import { CopyButton } from '../common';
import { useT } from '../../i18n';
import './Classes.css';

/**
 * Ommaviy amal natijasi paneli (masalan, sinfga o'quvchi qo'shish): sarlavha, yig'ma qatorlar va "nusxalash" tugmali
 * ro'yxatlar. Ko'ringanda fokus panelga o'tadi va `role="status"` (aria-live) natijani e'lon qiladi.
 *
 * stats: [{ key, text, tone?: 'success'|'neutral'|'warning' }] — ikonka + matn (rangga tayanmaydi)
 * lists: [{ key, title, description?, items: string[], copyLabel? }] — bo'sh ro'yxat chizilmaydi
 */
export default function ResultSummaryPanel({ title, stats, lists = [] }) {
  const t = useT();
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <section ref={ref} className="result-panel" tabIndex={-1} aria-labelledby="result-panel-title" role="status">
      <h3 id="result-panel-title" className="result-panel__title">
        {title}
      </h3>
      <ul className="result-panel__stats">
        {stats.map((s) => (
          <li key={s.key} className={`result-panel__stat result-panel__stat--${s.tone || 'neutral'}`}>
            {s.tone === 'warning' ? <FiAlertTriangle aria-hidden="true" /> : <FiCheckCircle aria-hidden="true" />}
            <span>{s.text}</span>
          </li>
        ))}
      </ul>
      {lists
        .filter((l) => l.items.length > 0)
        .map((l) => (
          <div key={l.key} className="result-panel__list">
            <div className="result-panel__list-head">
              <h4>
                {l.title} ({l.items.length})
              </h4>
              <CopyButton
                text={l.items.join('\n')}
                size="sm"
                label={l.copyLabel || t('common.copy')}
                ariaLabel={t('classes.summary.copyAria', { title: l.title, count: l.items.length })}
                successMessage={t('classes.summary.copied', { count: l.items.length })}
              />
            </div>
            {l.description && <p className="result-panel__desc">{l.description}</p>}
            <ul className="result-panel__names" aria-label={l.title}>
              {l.items.map((name) => (
                <li key={name}>
                  <code>{name}</code>
                </li>
              ))}
            </ul>
          </div>
        ))}
    </section>
  );
}
