import { useId } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight, FiLock } from 'react-icons/fi';
import ClassTestBadge from '../../components/classes/ClassTestBadge';
import { Badge, Button } from '../../components/common';
import { TestGradesBadge } from '../../components/grades/GradeBadge';
import { OlympiadBadge, TestLanguageBadge } from '../../components/language/LanguageBadge';
import { isOlympiad } from '../../utils/languageLevels';
import { attemptsInfo } from '../../utils/studentTests';
import { DIFFICULTY_LABELS, DIFFICULTY_VARIANTS, label } from '../../utils/labels';
import './Student.css';

/** O'quvchi uchun test kartasi. Urinish limiti tugagan bo'lsa tugma o'chiq va sababi yoziladi (backend baribir 403 beradi). */
export default function TestCard({ test, headingLevel = 2 }) {
  const Heading = `h${headingLevel}`;
  const reasonId = useId();
  const info = attemptsInfo(test);

  return (
    <article className="test-card">
      <div className="test-card__head">
        <Heading className="test-card__title">
          <Link to={`/student/tests/${test.id}`}>{test.title}</Link>
        </Heading>
        <Badge variant={DIFFICULTY_VARIANTS[test.difficulty]}>{label(DIFFICULTY_LABELS, test.difficulty)}</Badge>
      </div>
      <p className="test-card__sub">
        {test.subject_name}
        {test.created_by_name ? ` · ${test.created_by_name}` : ''}
      </p>
      {(test.grade_levels?.length > 0 || test.language || isOlympiad(test)) && (
        <p className="test-card__flag">
          <OlympiadBadge test={test} /> <TestLanguageBadge language={test.language} level={test.language_level} />{' '}
          <TestGradesBadge levels={test.grade_levels} />
        </p>
      )}
      {test.description && <p className="test-card__desc">{test.description}</p>}
      {test.is_class_test && (
        <p className="test-card__flag">
          <ClassTestBadge /> <span>Faqat sinfingiz uchun.</span>
        </p>
      )}
      {test.require_fullscreen && (
        <p className="test-card__flag">
          <Badge variant="info">To&apos;liq ekran</Badge> <span>Test to&apos;liq ekranda yechiladi.</span>
        </p>
      )}
      <dl className="test-card__facts">
        <div>
          <dt>Davomiyligi</dt>
          <dd>{test.duration_minutes} daq</dd>
        </div>
        <div>
          <dt>Savollar</dt>
          <dd>{test.questions_count ?? 0} ta</dd>
        </div>
        <div>
          <dt>Urinishlar</dt>
          <dd>{info.label}</dd>
        </div>
      </dl>
      <div className="test-card__foot">
        {info.exhausted ? (
          <>
            <Button disabled icon={<FiLock aria-hidden="true" />} aria-describedby={reasonId}>
              Urinishlar tugagan
            </Button>
            <p id={reasonId} className="test-card__note">
              Bu testga ruxsat etilgan {info.max} ta urinishning hammasini ishlatgansiz.
            </p>
          </>
        ) : (
          <Link to={`/student/tests/${test.id}`} className="btn btn--primary btn--md" aria-label={`${test.title}: batafsil va boshlash`}>
            <span className="btn__label">Batafsil</span>
            <FiArrowRight aria-hidden="true" />
          </Link>
        )}
      </div>
    </article>
  );
}
