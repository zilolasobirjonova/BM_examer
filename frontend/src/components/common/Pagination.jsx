import { FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import { getPageItems } from '../../utils/pagination';
import Select from './Select';
import './Pagination.css';
import { useT } from '../../i18n';

/**
 * Sahifalash. `count` — jami yozuvlar (backend `count`). Yozuv yo'q bo'lsa hech narsa chiqmaydi.
 * onPageSizeChange berilmasa sahifa hajmi tanlagichi ko'rsatilmaydi.
 */
export default function Pagination({
  page,
  pageSize,
  count,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
  disabled = false,
  label,
}) {
  const t = useT();
  if (!count) return null;
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const current = Math.min(Math.max(1, page), totalPages);
  const from = (current - 1) * pageSize + 1;
  const to = Math.min(current * pageSize, count);

  return (
    <nav className="pagination" aria-label={label ?? t('common.pagination.label')}>
      <p className="pagination__summary">
        <span className="sr-only">{t('common.pagination.showing')}</span>
        {from}–{to} / {count}
      </p>

      <div className="pagination__controls">
        <button
          type="button"
          className="pagination__btn"
          onClick={() => onPageChange(current - 1)}
          disabled={disabled || current <= 1}
          aria-label={t('common.pagination.prev')}
        >
          <FiChevronLeft aria-hidden="true" />
        </button>

        <ul className="pagination__pages">
          {getPageItems(current, totalPages).map((item) =>
            typeof item === 'string' ? (
              <li key={item} className="pagination__gap" aria-hidden="true">
                …
              </li>
            ) : (
              <li key={item}>
                <button
                  type="button"
                  className={`pagination__btn ${item === current ? 'is-current' : ''}`}
                  onClick={() => onPageChange(item)}
                  disabled={disabled}
                  aria-label={t('common.pagination.page', { n: item })}
                  aria-current={item === current ? 'page' : undefined}
                >
                  {item}
                </button>
              </li>
            ),
          )}
        </ul>
        <span className="pagination__status" aria-hidden="true">
          {current} / {totalPages}
        </span>

        <button
          type="button"
          className="pagination__btn"
          onClick={() => onPageChange(current + 1)}
          disabled={disabled || current >= totalPages}
          aria-label={t('common.pagination.next')}
        >
          <FiChevronRight aria-hidden="true" />
        </button>
      </div>

      {onPageSizeChange && (
        <Select
          className="pagination__size"
          label={t('common.pagination.perPage')}
          value={String(pageSize)}
          onChange={(v) => onPageSizeChange(Number(v))}
          options={pageSizeOptions.map((n) => ({ value: String(n), label: t('common.pagination.size', { n }) }))}
          disabled={disabled}
        />
      )}
    </nav>
  );
}
