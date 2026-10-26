import { FiAward } from 'react-icons/fi';
import { rankLabel } from '../../utils/studentResults';
import { useT } from '../../i18n';
import './Results.css';

const MEDALS = { 1: 'gold', 2: 'silver', 3: 'bronze' };

/**
 * O'rin belgisi. Top-3 uchun medal (rang + ikonka) va MATNLI ma'no ("1-o'rin, oltin medal") ekran o'quvchiga;
 * ko'rinadigan raqam har doim bor — ma'no faqat rangga tayanmaydi.
 */
export default function RankBadge({ rank }) {
  const t = useT();
  const medal = MEDALS[rank];
  return (
    <span className={`rank-badge ${medal ? `rank-badge--${rank}` : ''}`.trim()}>
      {medal && <FiAward aria-hidden="true" className="rank-badge__icon" />}
      <span className="rank-badge__num" aria-hidden="true">
        {rank}
      </span>
      <span className="sr-only">{medal ? t('results.rank.withMedal', { place: rankLabel(rank), medal: t(`results.rank.medal.${medal}`) }) : rankLabel(rank)}</span>
    </span>
  );
}
