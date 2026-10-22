import { FiGlobe, FiAward } from 'react-icons/fi';
import { Badge } from '../common';
import { formatLanguage, isOlympiad } from '../../utils/languageLevels';
import '../grades/Grades.css';

/** Test tili va darajasi belgisi: ("en","B1") -> "Ingliz tili · B1". Til yo'q -> hech narsa. */
export function TestLanguageBadge({ language, level }) {
  const text = formatLanguage(language, level);
  if (!text) return null;
  return (
    <Badge variant="info" className="grade-badge">
      <FiGlobe aria-hidden="true" /> {text}
    </Badge>
  );
}

/** "Olimpiada" belgisi: test nomi "Olimpiada" bilan boshlansa. */
export function OlympiadBadge({ test }) {
  if (!isOlympiad(test)) return null;
  return (
    <Badge variant="warning" className="grade-badge">
      <FiAward aria-hidden="true" /> Olimpiada
    </Badge>
  );
}

/** O'quvchining test tiliga mos darajasi belgisi ("B1"); daraja yo'q -> `fallback`. */
export function StudentLevelBadge({ level, fallback = null }) {
  if (!level) return fallback;
  return (
    <Badge variant="neutral" className="grade-badge">
      {level}
    </Badge>
  );
}
