import { FiGlobe, FiAward } from 'react-icons/fi';
import { Badge } from '../common';
import { formatLanguage, isOlympiad } from '../../utils/languageLevels';
import { useT } from '../../i18n';
import '../grades/Grades.css';

/** Test tili va darajasi belgisi: ("en","B1") -> "Ingliz tili · B1". Til yo'q -> hech narsa. */
export function TestLanguageBadge({ language, level }) {
  useT(); // til o'zgarganda qayta renderlanadi (til nomi utils'dan keladi)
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
  const t = useT();
  if (!isOlympiad(test)) return null;
  return (
    <Badge variant="warning" className="grade-badge">
      <FiAward aria-hidden="true" /> {t('grades.language.olympiad')}
    </Badge>
  );
}
