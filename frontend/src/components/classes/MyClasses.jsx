import { useId } from 'react';
import { FiUser, FiUsers } from 'react-icons/fi';
import { listClasses } from '../../api/classes';
import { EmptyState, ErrorState, Skeleton } from '../common';
import useAsync from '../../hooks/useAsync';
import './Classes.css';

/**
 * O'quvchining sinflari ("Mening sinflarim"): nom, o'qituvchi, o'quvchilar soni. Backend o'quvchiga faqat
 * cheklangan maydonlarni beradi (a'zolar ro'yxati va tavsif yo'q). `as` — o'rama teg (section/div), sarlavha `h2`.
 */
export default function MyClasses({ className = '', cardClass = '' }) {
  const titleId = useId();
  const { data, error, loading, reload } = useAsync((signal) => listClasses({ page_size: 100, ordering: 'name' }, { signal }), 'my-classes');
  const rows = data?.results ?? [];

  return (
    <section className={`my-classes ${cardClass} ${className}`.trim()} aria-labelledby={titleId} aria-busy={loading}>
      <h2 id={titleId} className="my-classes__title">
        <FiUsers aria-hidden="true" /> Mening sinflarim
      </h2>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} compact />
      ) : loading && !data ? (
        <div role="status">
          <span className="sr-only">Sinflar yuklanmoqda…</span>
          <Skeleton height={56} radius="12px" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState compact icon={<FiUsers />} title="Siz hali sinfga qo'shilmagansiz" description="O'qituvchingiz sizni sinfga qo'shgach, u shu yerda ko'rinadi va sinf testlari ochiladi." />
      ) : (
        <ul className="my-classes__list">
          {rows.map((c) => (
            <li key={c.id} className="my-classes__item">
              <strong className="my-classes__name">{c.name}</strong>
              <span className="my-classes__meta">
                <FiUser aria-hidden="true" /> {c.owner_name}
              </span>
              <span className="my-classes__meta">
                <FiUsers aria-hidden="true" /> {c.students_count} ta o&apos;quvchi
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
