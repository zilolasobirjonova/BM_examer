import { Link } from 'react-router-dom';
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import './Results.css';

/**
 * Shu testning boshqa urinishlariga o'tish. `nav` — `neighbours()` natijasi. Urinish 1 ta bo'lsa hech narsa chizmaydi.
 * Havola yo'q tomon `aria-disabled` matn (klaviaturadan fokuslanmaydi, lekin ekran o'quvchi o'qiydi).
 */
export default function AttemptNav({ nav }) {
  if (!nav || nav.total < 2 || nav.index < 0) return null;
  const item = (target, dir) => {
    const Icon = dir === 'prev' ? FiChevronLeft : FiChevronRight;
    const text = dir === 'prev' ? 'Oldingi urinish' : 'Keyingi urinish';
    if (!target) {
      return (
        <span className="attempt-nav__link is-disabled" aria-disabled="true">
          {dir === 'prev' && <Icon aria-hidden="true" />}
          <span>{text}</span>
          {dir === 'next' && <Icon aria-hidden="true" />}
        </span>
      );
    }
    return (
      <Link to={`/student/results/${target.id}`} className="attempt-nav__link" aria-label={`${text}: ${target.attempt_number}-urinish`}>
        {dir === 'prev' && <Icon aria-hidden="true" />}
        <span>{text}</span>
        {dir === 'next' && <Icon aria-hidden="true" />}
      </Link>
    );
  };
  return (
    <nav className="attempt-nav" aria-label="Urinishlar orasida o'tish">
      {item(nav.prev, 'prev')}
      <span className="attempt-nav__pos">
        {nav.index + 1} / {nav.total} urinish
      </span>
      {item(nav.next, 'next')}
    </nav>
  );
}
