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
import { CLASS_TEST_GONE, CLASS_TEST_NOT_FOUND } from '../../utils/classes';
import { DIFFICULTY_LABELS, DIFFICULTY_VARIANTS, SHOW_RESULTS_LABELS, label } from '../../utils/labels';
import { attemptsInfo, formatMinutes, showResultsRule } from '../../utils/studentTests';
import '../admin/Admin.css';
import './Student.css';

export default function StudentTestDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const validId = /^\d{1,18}$/.test(id || '');
  const { data: test, error, loading, reload } = useAsync(
    (signal) => (validId ? getStudentTest(id, { signal }) : Promise.reject({ response: { status: 404, data: {} }, isAxiosError: true })),
    `student-test-${id}`,
  );
  useDocumentTitle(test ? test.title : 'Test');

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
      setStartError(parsed.status === 404 ? CLASS_TEST_NOT_FOUND : errorWithHint(err));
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
        <PageHeader title="Test" back={{ to: '/student/tests', label: 'Testlar' }} />
        <ErrorState
          title={gone ? 'Test topilmadi' : "Ma'lumotni yuklab bo'lmadi"}
          message={gone ? CLASS_TEST_GONE : error.message}
          onRetry={gone ? undefined : reload}
        />
      </div>
    );
  }

  if (!test) {
    return (
      <div className="admin-page student-page" role="status" aria-busy="true">
        <span className="sr-only">Test yuklanmoqda…</span>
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
      <PageHeader title={test.title} back={{ to: '/student/tests', label: 'Testlar' }} description={test.subject_name} />

      <div className="test-detail" aria-busy={loading}>
        <section className="card" aria-labelledby="about-title">
          <h2 id="about-title">Test haqida</h2>
          <p>
            <Badge variant={DIFFICULTY_VARIANTS[test.difficulty]}>{label(DIFFICULTY_LABELS, test.difficulty)}</Badge>{' '}
            <Badge variant="neutral">Kod: {test.test_code}</Badge>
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
                <Badge variant="info">To&apos;liq ekran</Badge>
              </>
            )}
          </p>
          {test.description ? <p>{test.description}</p> : <p>Tavsif berilmagan.</p>}
          <dl className="test-detail__facts">
            <div>
              <dt>Fan</dt>
              <dd>{test.subject_name}</dd>
            </div>
            <div>
              <dt>O&apos;qituvchi</dt>
              <dd>{test.created_by_name || '—'}</dd>
            </div>
            <div>
              <dt>Davomiyligi</dt>
              <dd>{formatMinutes(test.duration_minutes)}</dd>
            </div>
            <div>
              <dt>Savollar soni</dt>
              <dd>{test.questions_count ?? 0} ta</dd>
            </div>
            <div>
              <dt>Urinishlar</dt>
              <dd>{info.label}</dd>
            </div>
            <div>
              <dt>Natija ko&apos;rsatish</dt>
              <dd>{label(SHOW_RESULTS_LABELS, test.show_results)}</dd>
            </div>
          </dl>
        </section>

        <section className="card" aria-labelledby="rules-title">
          <h2 id="rules-title">Qoidalar</h2>
          <ul className="rules-list">
            <li>
              Vaqt <strong>serverda</strong> hisoblanadi: {formatMinutes(test.duration_minutes)}. Boshlaganingizdan so&apos;ng taymer to&apos;xtamaydi — sahifani yopsangiz ham.
            </li>
            <li>Javoblaringiz har tanlovda <strong>avtomatik saqlanadi</strong>.</li>
            <li>
              Boshqa oynaga yoki tabga o&apos;tish <strong>qayd etiladi</strong> va o&apos;qituvchiga ko&apos;rinadi. Oynadan chiqishlar soni cheklangan: limitga yetsangiz test <strong>avtomatik yakunlanadi</strong>.
            </li>
            {test.require_fullscreen && (
              <li>
                Bu test <strong>to&apos;liq ekranda</strong> yechiladi. To&apos;liq ekrandan chiqsangiz bu ham <strong>qayd etiladi</strong>, va davom etish uchun to&apos;liq ekranga qaytishingiz kerak.
                {!isFullscreenSupported() && " Qurilmangiz to'liq ekranni qo'llab-quvvatlamaydi — talab qo'llanmaydi."}
              </li>
            )}
            <li>Sahifani yangilasangiz yoki qaytib kirsangiz, testni qolgan vaqt bilan <strong>davom ettirasiz</strong>.</li>
            <li>Vaqt tugasa, test <strong>avtomatik topshiriladi</strong>.</li>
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
                Urinishlar tugagan: ruxsat etilgan {info.max} ta urinishning hammasini ishlatgansiz.
              </p>
            )}
            {noQuestions && !info.exhausted && (
              <p className="start-box__reason" id="start-reason">
                Bu testda hali savollar yo&apos;q.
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
              {info.exhausted ? 'Urinishlar tugagan' : 'Testni boshlash'}
            </Button>
            {!blocked && <p className="test-card__note">Avval boshlagan bo&apos;lsangiz, test davom ettiriladi.</p>}
          </div>
        </section>
      </div>
    </div>
  );
}
