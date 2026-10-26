import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FiLock, FiPlay } from 'react-icons/fi';
import { getStudentTest, startTest } from '../../api/studentTests';
import ClassTestBadge from '../../components/classes/ClassTestBadge';
import { Badge, Button, ErrorState, PageHeader, Skeleton } from '../../components/common';
import { TestGradesBadge } from '../../components/grades/GradeBadge';
import { OlympiadBadge, TestLanguageBadge } from '../../components/language/LanguageBadge';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { beginSession } from '../../utils/examSession';
import { exitFullscreen, isFullscreenSupported, requestFullscreen } from '../../utils/fullscreen';
import { errorWithHint, parseApiError } from '../../utils/extractApiError';
import { classTestGone, classTestNotFound } from '../../utils/classes';
import { useI18n } from '../../i18n';
import { DIFFICULTY_LABELS, DIFFICULTY_VARIANTS, SHOW_RESULTS_LABELS, label } from '../../utils/labels';
import { attemptsInfo, formatMinutes, showResultsRule } from '../../utils/studentTests';
import '../admin/Admin.css';
import './Student.css';

export default function StudentTestDetail() {
  const { t, tx } = useI18n();
  const { id } = useParams();
  const navigate = useNavigate();
  const validId = /^\d{1,18}$/.test(id || '');
  const { data: test, error, loading, reload } = useAsync(
    (signal) => (validId ? getStudentTest(id, { signal }) : Promise.reject({ response: { status: 404, data: {} }, isAxiosError: true })),
    `student-test-${id}`,
  );
  useDocumentTitle(test ? test.title : t('common.test'));

  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  const startingRef = useRef(false);

  const start = async () => {
    if (startingRef.current) return; // double-click himoyasi
    startingRef.current = true;
    setStarting(true);
    setStartError('');
    // To'liq ekran so'rovi FOYDALANUVCHI AMALI ichida, `await` dan OLDIN (aks holda brauzer rad etadi). Natijasi kutilmaydi va
    // rad etilsa (yoki qo'llab-quvvatlanmasa) test baribir boshlanadi: imtihon sahifasi o'zi to'liq ekran holatini tekshiradi.
    const wantsFullscreen = Boolean(test?.require_fullscreen);
    if (wantsFullscreen) requestFullscreen();
    try {
      const data = await startTest(id);
      beginSession(Number(id), data);
      navigate(`/student/take/${id}`);
    } catch (err) {
      const parsed = parseApiError(err);
      // Ruxsatsiz (sinfda emas) yoki yopilgan test: backend ataylab farqlamaydi (404) — mijoz ham bitta xabar beradi.
      setStartError(parsed.status === 404 ? classTestNotFound() : errorWithHint(err));
      if (wantsFullscreen) exitFullscreen(); // test boshlanmadi: to'liq ekranda qolmaymiz
      // Limit tugagan / test yopilgan bo'lsa ma'lumotni yangilaymiz (urinishlar soni, holat).
      if (parsed.code === 'max_attempts_reached' || parsed.code === 'test_not_active') reload();
      startingRef.current = false;
      setStarting(false);
    }
  };

  if (error) {
    const gone = error.status === 404;
    return (
      <div className="admin-page student-page">
        <PageHeader title={t('common.test')} back={{ to: '/student/tests', label: t('layout.nav.tests') }} />
        <ErrorState
          title={gone ? t('exam.take.notFound') : t('common.loadFailedTitle')}
          message={gone ? classTestGone() : error.message}
          onRetry={gone ? undefined : reload}
        />
      </div>
    );
  }

  if (!test) {
    return (
      <div className="admin-page student-page" role="status" aria-busy="true">
        <span className="sr-only">{t('common.loadingTest')}</span>
        <Skeleton width="50%" height={32} />
        <Skeleton height={180} radius="18px" style={{ marginTop: 16 }} />
      </div>
    );
  }

  const info = attemptsInfo(test);
  const noQuestions = (test.questions_count ?? 0) === 0;
  const blocked = info.exhausted || noQuestions;

  return (
    <div className="admin-page student-page">
      <PageHeader title={test.title} back={{ to: '/student/tests', label: t('layout.nav.tests') }} description={test.subject_name} />

      <div className="test-detail" aria-busy={loading}>
        <section className="card" aria-labelledby="about-title">
          <h2 id="about-title">{t('student.detail.about')}</h2>
          <p>
            <Badge variant={DIFFICULTY_VARIANTS[test.difficulty]}>{label(DIFFICULTY_LABELS, test.difficulty)}</Badge>{' '}
            <Badge variant="neutral">{t('student.detail.code', { code: test.test_code })}</Badge>
            {test.is_class_test && (
              <>
                {' '}
                <ClassTestBadge />
              </>
            )}
            {test.grade_levels?.length > 0 && (
              <>
                {' '}
                <TestGradesBadge levels={test.grade_levels} />
              </>
            )}
            <>
              {' '}
              <OlympiadBadge test={test} />
            </>
            {test.language && (
              <>
                {' '}
                <TestLanguageBadge language={test.language} level={test.language_level} />
              </>
            )}
            {test.require_fullscreen && (
              <>
                {' '}
                <Badge variant="info">{t('student.card.fullscreenBadge')}</Badge>
              </>
            )}
          </p>
          {test.description ? <p>{test.description}</p> : <p>{t('student.detail.noDescription')}</p>}
          <dl className="test-detail__facts">
            <div>
              <dt>{t('student.detail.subject')}</dt>
              <dd>{test.subject_name}</dd>
            </div>
            <div>
              <dt>{t('student.detail.teacher')}</dt>
              <dd>{test.created_by_name || '—'}</dd>
            </div>
            <div>
              <dt>{t('student.card.duration')}</dt>
              <dd>{formatMinutes(test.duration_minutes)}</dd>
            </div>
            <div>
              <dt>{t('student.detail.questionsCount')}</dt>
              <dd>{t('student.card.countValue', { count: test.questions_count ?? 0 })}</dd>
            </div>
            <div>
              <dt>{t('student.card.attempts')}</dt>
              <dd>{info.label}</dd>
            </div>
            <div>
              <dt>{t('student.detail.showResults')}</dt>
              <dd>{label(SHOW_RESULTS_LABELS, test.show_results)}</dd>
            </div>
          </dl>
        </section>

        <section className="card" aria-labelledby="rules-title">
          <h2 id="rules-title">{t('student.detail.rules')}</h2>
          <ul className="rules-list">
            <li>
              {tx('student.detail.ruleTime', { server: <strong>{t('student.detail.ruleTimeServer')}</strong>, duration: formatMinutes(test.duration_minutes) })}
            </li>
            <li>{tx('student.detail.ruleAutosave', { b: <strong>{t('student.detail.ruleAutosaveB')}</strong> })}</li>
            <li>
              {tx('student.detail.ruleLeave', { rec: <strong>{t('student.detail.ruleLeaveRec')}</strong>, auto: <strong>{t('student.detail.ruleLeaveAuto')}</strong> })}
            </li>
            {test.require_fullscreen && (
              <li>
                {tx('student.detail.ruleFullscreen', { fs: <strong>{t('student.detail.ruleFullscreenB')}</strong>, rec: <strong>{t('student.detail.ruleLeaveRec')}</strong> })}
                {!isFullscreenSupported() && ` ${t('student.detail.ruleFullscreenUnsupported')}`}
              </li>
            )}
            <li>{tx('student.detail.ruleResume', { b: <strong>{t('student.detail.ruleResumeB')}</strong> })}</li>
            <li>{tx('student.detail.ruleExpire', { b: <strong>{t('student.detail.ruleExpireB')}</strong> })}</li>
            <li>{showResultsRule(test)}</li>
          </ul>

          <div className="start-box">
            {startError && (
              <p className="start-box__error" role="alert">
                {startError}
              </p>
            )}
            {info.exhausted && (
              <p className="start-box__reason" id="start-reason">
                {t('student.detail.exhaustedReason', { max: info.max })}
              </p>
            )}
            {noQuestions && !info.exhausted && (
              <p className="start-box__reason" id="start-reason">
                {t('student.detail.noQuestions')}
              </p>
            )}
            <Button
              size="lg"
              onClick={start}
              loading={starting}
              disabled={blocked}
              aria-describedby={blocked ? 'start-reason' : undefined}
              icon={blocked ? <FiLock aria-hidden="true" /> : <FiPlay aria-hidden="true" />}
            >
              {info.exhausted ? t('student.card.exhausted') : t('student.detail.start')}
            </Button>
            {!blocked && <p className="test-card__note">{t('student.detail.resumeNote')}</p>}
          </div>
        </section>
      </div>
    </div>
  );
}
