import { FiLayers } from 'react-icons/fi';
import { Badge } from '../common';
import { formatGrade, formatGrades } from '../../utils/grades';
import './Grades.css';

/** Test darajalari belgisi: [5,6,7] -> "5–7-sinflar". Bo'sh ro'yxat -> hech narsa (yoki `showAll` bilan "Barcha sinflar"). */
export function TestGradesBadge({ levels, showAll = false }) {
  const text = formatGrades(levels);
  if (!text && !showAll) return null;
  return (
    <Badge variant="info" className="grade-badge">
      <FiLayers aria-hidden="true" /> {text || 'Barcha sinflar'}
    </Badge>
  );
}

/** O'quvchi darajasi: 5 -> "5-sinf"; null -> `fallback` (default: hech narsa). */
export function StudentGradeBadge({ level, fallback = null }) {
  const text = formatGrade(level);
  if (!text) return fallback;
  return (
    <Badge variant="neutral" className="grade-badge">
      {text}
    </Badge>
  );
}
