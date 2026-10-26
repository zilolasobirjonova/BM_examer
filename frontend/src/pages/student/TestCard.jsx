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
import { useI18n } from '../../i18n';
import './Student.css';

/** O'quvchi uchun test kartasi. Urinish limiti tugagan bo'lsa tugma o'chiq va sababi yoziladi (backend baribir 403 beradi). */
export default function TestCard({ test, headingLevel = 2 }) {
  const { t } = useI18n();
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
          <ClassTestBadge /> <span>{t('student.card.classOnly')}</span>
        </p>
      )}
      {test.require_fullscreen && (
        <p className="test-card__flag">
          <Badge variant="info">{t('student.card.fullscreenBadge')}</Badge> <span>{t('student.card.fullscreenText')}</span>
        </p>
      )}
      <dl className="test-card__facts">
        <div>
          <dt>{t('student.card.duration')}</dt>
          <dd>{t('student.card.minutes', { count: Number(test.duration_minutes) || 0 })}</dd>
        </div>
        <div>
          <dt>{t('student.card.questions')}</dt>
          <dd>{t('student.card.countValue', { count: test.questions_count ?? 0 })}</dd>
        </div>
        <div>
          <dt>{t('student.card.attempts')}</dt>
          <dd>{info.label}</dd>
        </div>
      </dl>
      <div className="test-card__foot">
        {info.exhausted ? (
          <>
            <Button disabled icon={<FiLock aria-hidden="true" />} aria-describedby={reasonId}>
              {t('student.card.exhausted')}
            </Button>
            <p id={reasonId} className="test-card__note">
              {t('student.card.usedAll', { max: info.max })}
            </p>
          </>
        ) : (
          <Link to={`/student/tests/${test.id}`} className="btn btn--primary btn--md" aria-label={t('student.card.detailsAria', { title: test.title })}>
            <span className="btn__label">{t('student.card.details')}</span>
            <FiArrowRight aria-hidden="true" />
          </Link>
        )}
      </div>
    </article>
  );
}
