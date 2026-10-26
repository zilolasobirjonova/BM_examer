import { useId, useState } from 'react';
import { FiBarChart2, FiTable } from 'react-icons/fi';
import EmptyState from '../common/EmptyState';
import { useT } from '../../i18n';
import './Charts.css';

/**
 * Grafik uchun a11y qobig'i.
 *  - <figure> + <figcaption> (ko'rinadigan sarlavha);
 *  - grafik `role="img"` va `aria-label={summary}` — barcha qiymatlar matn ko'rinishida;
 *  - "Jadval ko'rinishi" tugmasi (aria-pressed): grafik o'rniga xuddi shu ma'lumot <table> da;
 *  - ma'lumot bo'lmasa chiroyli bo'sh holat.
 *
 * table: { columns: [{ key, header, align? }], rows: [{...}] } — rows[i][key] matn/son.
 */
export default function ChartCard({ title, description, summary, table, empty = false, emptyText, children }) {
  const t = useT();
  const id = useId();
  const [view, setView] = useState('chart');
  const showTable = view === 'table' && !empty;

  return (
    <figure className="chart-card" aria-labelledby={`${id}-cap`}>
      <div className="chart-card__head">
        <figcaption id={`${id}-cap`} className="chart-card__title">
          {title}
          {description && <span className="chart-card__desc">{description}</span>}
        </figcaption>
        {!empty && table && (
          <button type="button" className="chart-card__toggle" aria-pressed={showTable} onClick={() => setView(showTable ? 'chart' : 'table')}>
            {showTable ? <FiBarChart2 aria-hidden="true" /> : <FiTable aria-hidden="true" />}
            <span>{showTable ? t('common.chart.chartView') : t('common.chart.tableView')}</span>
          </button>
        )}
      </div>

      {empty ? (
        <EmptyState compact icon={<FiBarChart2 />} title={emptyText ?? t('common.chart.noData')} />
      ) : showTable ? (
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- skroll qilinadigan hudud klaviatura bilan fokuslanishi shart (axe: scrollable-region-focusable)
        <div className="chart-card__table-wrap" role="region" aria-label={t('common.chart.tableLabel', { title })} tabIndex={0}>
          <table className="chart-table">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr>
                {table.columns.map((col) => (
                  <th key={col.key} scope="col" className={col.align === 'right' ? 'is-num' : undefined}>
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, i) => (
                <tr key={row.id ?? i}>
                  {table.columns.map((col) => (
                    <td key={col.key} className={col.align === 'right' ? 'is-num' : undefined}>
                      {row[col.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="chart-card__plot" role="img" aria-label={summary || title}>
          {children}
        </div>
      )}
    </figure>
  );
}
