import { FiAward } from 'react-icons/fi';
import { rankLabel } from '../../utils/studentResults';
import './Results.css';

const MEDAL = { 1: 'Oltin', 2: 'Kumush', 3: 'Bronza' };

/**
 * O'rin belgisi. Top-3 uchun medal (rang + ikonka) va MATNLI ma'no ("1-o'rin, oltin medal") ekran o'quvchiga;
 * ko'rinadigan raqam har doim bor — ma'no faqat rangga tayanmaydi.
 */
export default function RankBadge({ rank }) {
  const medal = MEDAL[rank];
  return (
    <span className={`rank-badge ${medal ? `rank-badge--${rank}` : ''}`.trim()}>
      {medal && <FiAward aria-hidden="true" className="rank-badge__icon" />}
      <span className="rank-badge__num" aria-hidden="true">
        {rank}
      </span>
      <span className="sr-only">{medal ? `${rankLabel(rank)}, ${medal.toLowerCase()} medal` : rankLabel(rank)}</span>
    </span>
  );
}
