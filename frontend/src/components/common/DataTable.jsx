import { FiArrowDown, FiArrowUp } from 'react-icons/fi';
import { LuArrowUpDown } from 'react-icons/lu';
import Skeleton from './Skeleton';
import { useT } from '../../i18n';
import './DataTable.css';

function ariaSortFor(column, ordering) {
  if (!column.sortable) return undefined;
  const key = column.sortKey || column.key;
  if (ordering === key) return 'ascending';
  if (ordering === `-${key}`) return 'descending';
  return 'none';
}

// Sarlavhasiz (amal) ustun o'ng chetga yopishadi (DataTable.css `.is-sticky-end`).
function headClass(column) {
  return [column.className, column.hideHeader && 'is-sticky-end'].filter(Boolean).join(' ') || undefined;
}

/** Interaktiv element ustidagi bosish qatorni "ochmasin". */
function isInteractiveTarget(target) {
  return Boolean(target.closest?.('a, button, input, select, textarea, label, [role="button"]'));
}

/**
 * Qayta ishlatiladigan jadval.
 *
 * columns: [{ key, header, render?(row), sortable?, sortKey?, hideHeader?, className?, width? }]
 *   - sortable ustun sarlavhasi <button> bo'ladi, <th> da aria-sort belgilanadi.
 * ordering: DRF uslubida ("-created_at" = kamayish). onOrderingChange(nextOrdering).
 * loading: birinchi yuklashda skeleton qatorlar; keyingisida eski qatorlar xiralashadi (aria-busy).
 * rowClassName(row): qatorga qo'shimcha class (masalan, "o'zim" qatorini ajratish).
 * caption: jadval nomi (ekran o'quvchiga <caption>; gorizontal scroll hududi ham shu nom bilan).
 * Tor ekranda jadval o'z konteyneri ichida gorizontal scroll bo'ladi (sahifa kengligi buzilmaydi).
 */
export default function DataTable({
  columns,
  rows,
  caption,
  getRowKey = (row) => row.id,
  ordering,
  onOrderingChange,
  loading = false,
  onRowClick,
  skeletonRows = 5,
  emptyContent = null,
  rowClassName,
}) {
  const t = useT();
  const showSkeleton = loading && rows.length === 0;
  const showEmpty = !loading && rows.length === 0;

  const toggleSort = (column) => {
    const key = column.sortKey || column.key;
    onOrderingChange?.(ordering === key ? `-${key}` : key);
  };

  return (
    <div className={`data-table ${loading && rows.length > 0 ? 'is-refreshing' : ''}`} aria-busy={loading || undefined}>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- skroll qilinadigan hudud klaviatura bilan fokuslanishi shart (axe: scrollable-region-focusable) */}
      <div className="data-table__scroll" role="region" aria-label={caption} tabIndex={0} data-focus-fallback>
        <table className="data-table__table">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((column) => {
                const sort = ariaSortFor(column, ordering);
                return (
                  <th key={column.key} scope="col" aria-sort={sort} className={headClass(column)} style={column.width ? { width: column.width } : undefined}>
                    {column.sortable ? (
                      <button type="button" className="data-table__sort" onClick={() => toggleSort(column)}>
                        <span>{column.header}</span>
                        {sort === 'ascending' ? (
                          <FiArrowUp aria-hidden="true" />
                        ) : sort === 'descending' ? (
                          <FiArrowDown aria-hidden="true" />
                        ) : (
                          <LuArrowUpDown aria-hidden="true" className="data-table__sort-idle" />
                        )}
                      </button>
                    ) : column.hideHeader ? (
                      <span className="sr-only">{column.header}</span>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {showSkeleton &&
              Array.from({ length: skeletonRows }, (_, i) => (
                <tr key={`sk-${i}`} className="data-table__skeleton-row">
                  {columns.map((column) => (
                    <td key={column.key}>
                      <Skeleton height={14} width={column.hideHeader ? 40 : '80%'} />
                    </td>
                  ))}
                </tr>
              ))}
            {rows.map((row) => (
              <tr
                key={getRowKey(row)}
                className={[onRowClick && 'is-clickable', rowClassName?.(row)].filter(Boolean).join(' ') || undefined}
                onClick={
                  onRowClick
                    ? (e) => {
                        if (!isInteractiveTarget(e.target)) onRowClick(row);
                      }
                    : undefined
                }
              >
                {columns.map((column) => (
                  <td key={column.key} className={headClass(column)}>
                    {column.render ? column.render(row) : (row[column.key] ?? '—')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {showSkeleton && (
          <p className="sr-only" role="status">
            {t('common.loading')}
          </p>
        )}
      </div>
      {showEmpty && emptyContent}
    </div>
  );
}
