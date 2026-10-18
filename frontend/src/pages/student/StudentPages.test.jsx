import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthContext } from '../../context/auth-context';
import StudentTests from './StudentTests';
import StudentDashboard from './StudentDashboard';
import StudentTestDetail from './StudentTestDetail';
import StudentResult from './StudentResult';
import * as studentApi from '../../api/studentTests';
import * as resultsApi from '../../api/results';
import * as subjectsApi from '../../api/subjects';
import { apiError, deferred, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';
import { getActiveAttempt, peekHandoff } from '../../utils/attemptStore';

vi.mock('../../api/studentTests', () => ({
  listStudentTests: vi.fn(),
  getStudentTest: vi.fn(),
  getTestByCode: vi.fn(),
  startTest: vi.fn(),
}));
vi.mock('../../api/results', () => ({ getMyResults: vi.fn(), getAttemptResult: vi.fn() }));
vi.mock('../../api/subjects', () => ({ listSubjects: vi.fn() }));

const student = makeUser('student', { id: 3, first_name: 'Ali', last_name: 'Valiyev' });
const T = (id, extra = {}) => ({
  id,
  title: `Test ${id}`,
  description: 'Tavsif matni',
  subject: 1,
  subject_name: 'Matematika',
  created_by_name: 'oqituvchi',
  test_code: `BM-00000${id}`,
  duration_minutes: 30,
  difficulty: 'medium',
  max_attempts: 0,
  show_results: 'score_only',
  questions_count: 10,
  my_attempts_count: 0,
  ...extra,
});
const R = (id, extra = {}) => ({ id, test: 1, test_title: `Natija test ${id}`, attempt_number: 1, score: 6, max_score: 10, percentage: 60, finished_at: '2026-01-02T10:00:00Z', total_questions: 10, answers_locked: false, ...extra });

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  studentApi.listStudentTests.mockResolvedValue(page([T(1), T(2)]));
  studentApi.getStudentTest.mockResolvedValue(T(1));
  resultsApi.getMyResults.mockResolvedValue(page([]));
  subjectsApi.listSubjects.mockResolvedValue(page([{ id: 1, name: 'Matematika' }, { id: 2, name: 'Fizika' }]));
});

function LocationProbe() {
  const loc = useLocation();
  return <div data-testid="loc">{loc.pathname + loc.search}</div>;
}

describe('StudentTests (ro‘yxat)', () => {
  const renderList = (route = '/student/tests') =>
    renderPage(
      <>
        <Routes>
          <Route path="/student/tests" element={<StudentTests />} />
        </Routes>
        <LocationProbe />
      </>,
      { user: student, route },
    );

  it('kartalar: nom, fan, o‘qituvchi, davomiylik, savollar, qiyinlik, urinishlar', async () => {
    studentApi.listStudentTests.mockResolvedValue(page([T(1, { max_attempts: 3, my_attempts_count: 1, difficulty: 'hard' }), T(2)]));
    renderList();
    const card = (await screen.findByRole('link', { name: 'Test 1' })).closest('article');
    expect(card).toHaveTextContent('Matematika · oqituvchi');
    expect(card).toHaveTextContent('30 daq');
    expect(card).toHaveTextContent('10 ta');
    expect(card).toHaveTextContent('Qiyin');
    expect(card).toHaveTextContent('1 / 3');
    expect(screen.getByRole('link', { name: 'Test 2' }).closest('article')).toHaveTextContent('0 / cheksiz');
    await waitFor(() => expect(document.title).toBe('Testlar | BM Examer'));
  });

  it('urinish limiti tugagan: tugma o‘chiq + sabab (aria-describedby)', async () => {
    studentApi.listStudentTests.mockResolvedValue(page([T(1, { max_attempts: 2, my_attempts_count: 2 })]));
    renderList();
    const btn = await screen.findByRole('button', { name: /Urinishlar tugagan/ });
    expect(btn).toBeDisabled();
    expect(document.getElementById(btn.getAttribute('aria-describedby'))).toHaveTextContent('2 ta urinishning hammasini');
  });

  it('filtr va qidiruv URL ga yoziladi va so‘rovga uzatiladi; sahifa 1 ga qaytadi', async () => {
    const user = userEvent.setup();
    renderList('/student/tests?page=2');
    await screen.findByRole('link', { name: 'Test 1' });
    await user.selectOptions(screen.getByLabelText("Fan bo'yicha"), '2');
    await user.selectOptions(screen.getByLabelText("Qiyinlik bo'yicha"), 'hard');
    await waitFor(() => expect(screen.getByTestId('loc')).toHaveTextContent('/student/tests?subject=2&difficulty=hard'));
    const last = studentApi.listStudentTests.mock.calls.at(-1)[0];
    expect(last).toMatchObject({ subject: '2', difficulty: 'hard', page: 1, page_size: 12 });
    await user.type(screen.getByRole('searchbox', { name: 'Testni qidirish' }), 'alg{Enter}');
    await waitFor(() => expect(studentApi.listStudentTests.mock.calls.at(-1)[0]).toMatchObject({ search: 'alg' }));
    expect(screen.getByTestId('loc')).toHaveTextContent('search=alg');
  });

  it('URL dan filtr tiklanadi', async () => {
    renderList('/student/tests?search=fizika&difficulty=easy');
    await screen.findByRole('link', { name: 'Test 1' });
    expect(studentApi.listStudentTests.mock.calls[0][0]).toMatchObject({ search: 'fizika', difficulty: 'easy' });
    expect(screen.getByRole('searchbox', { name: 'Testni qidirish' })).toHaveValue('fizika');
  });

  it('sahifalash', async () => {
    studentApi.listStudentTests.mockResolvedValue({ count: 30, results: [T(1)] });
    const user = userEvent.setup();
    renderList();
    await screen.findByRole('link', { name: 'Test 1' });
    await user.click(screen.getByRole('button', { name: 'Keyingi sahifa' }));
    await waitFor(() => expect(studentApi.listStudentTests.mock.calls.at(-1)[0]).toMatchObject({ page: 2 }));
    expect(screen.getByTestId('loc')).toHaveTextContent('page=2');
  });

  it('bo‘sh holat (filtrsiz va filtr bilan), yuklanish va xato', async () => {
    studentApi.listStudentTests.mockResolvedValue(page([]));
    const { unmount } = renderList();
    expect(await screen.findByText('Hozircha faol testlar yo‘q')).toBeInTheDocument();
    unmount();
    renderList('/student/tests?search=x');
    expect(await screen.findByText('Hech narsa topilmadi')).toBeInTheDocument();
  });

  it('xato: "Qayta urinish" qayta yuklaydi; yuklanish skeleti', async () => {
    const d = deferred();
    studentApi.listStudentTests.mockReturnValueOnce(d.promise);
    const user = userEvent.setup();
    renderList();
    expect(screen.getByText('Testlar yuklanmoqda…')).toBeInTheDocument();
    d.reject(apiError(500));
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
    await user.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    expect(await screen.findByRole('link', { name: 'Test 1' })).toBeInTheDocument();
  });

  it('kod bilan kirish formasi bor', async () => {
    renderList();
    expect(await screen.findByLabelText('Test kodi')).toBeInTheDocument();
  });

  it('axe', async () => {
    const { container } = renderList();
    await screen.findByRole('link', { name: 'Test 1' });
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('StudentDashboard', () => {
  const renderDash = () => renderPage(<StudentDashboard />, { user: student });

  it('yuklanish: KPI skeleti, keyin qiymatlar; so‘nggi 5 natija; 3 ta test', async () => {
    const d = deferred();
    resultsApi.getMyResults.mockReturnValueOnce(d.promise);
    studentApi.listStudentTests.mockResolvedValue({ count: 7, results: [T(1), T(2), T(3)] });
    renderDash();
    expect(screen.getByText('Natijalar yuklanmoqda…')).toBeInTheDocument();
    d.resolve({ count: 6, results: [R(1, { percentage: 80 }), R(2, { percentage: 60 }), R(3, { percentage: 40 }), R(4), R(5), R(6)] });
    await screen.findByText('Natija test 1');
    const kpi = (name) => screen.getByText(name, { selector: '.stat-card__label' }).closest('.stat-card');
    expect(kpi('Mavjud testlar')).toHaveTextContent('7');
    expect(kpi('Topshirilgan urinishlar')).toHaveTextContent('6');
    expect(kpi("O'rtacha natija")).toHaveTextContent('60%'); // (80+60+40+60+60+60)/6
    expect(screen.getAllByRole('link', { name: /^Natija test/ })).toHaveLength(5);
    expect(screen.getByRole('link', { name: 'Natija test 1' })).toHaveAttribute('href', '/student/results/1');
    expect(screen.getAllByRole('link', { name: /^Test \d$/ })).toHaveLength(3);
  });

  it('"Barcha natijalar" havolasi /student/results ga; KPI uchun bitta getMyResults(page_size=200) so‘rovi', async () => {
    resultsApi.getMyResults.mockResolvedValue(page([R(1)]));
    renderDash();
    await screen.findByText('Natija test 1');
    expect(screen.getByRole('link', { name: 'Barcha natijalar' })).toHaveAttribute('href', '/student/results');
    expect(resultsApi.getMyResults).toHaveBeenCalledTimes(1);
    expect(resultsApi.getMyResults.mock.calls[0][0]).toEqual({ page_size: 200 });
  });

  it('natija yo‘q: o‘rtacha "—", bo‘sh holat; mavjud testlar bor', async () => {
    renderDash();
    expect(await screen.findByText('Hali test topshirmagansiz')).toBeInTheDocument();
    expect(screen.getByText("O'rtacha natija", { selector: '.stat-card__label' }).closest('.stat-card')).toHaveTextContent('—');
    expect(screen.queryByText(/Boshlaymiz/)).not.toBeInTheDocument();
  });

  it('butunlay yangi o‘quvchi (test ham, natija ham yo‘q): onboarding', async () => {
    studentApi.listStudentTests.mockResolvedValue(page([]));
    renderDash();
    expect(await screen.findByText('Boshlaymiz: birinchi testingizni yeching')).toBeInTheDocument();
    expect(screen.getByLabelText('Test kodi')).toBeInTheDocument();
  });

  it('har bo‘lim mustaqil xato beradi (natijalar xato — testlar ko‘rinadi)', async () => {
    resultsApi.getMyResults.mockRejectedValue(apiError(500));
    renderDash();
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
    expect(await screen.findByRole('link', { name: 'Test 1' })).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('axe', async () => {
    resultsApi.getMyResults.mockResolvedValue(page([R(1)]));
    const { container } = renderDash();
    await screen.findByText('Natija test 1');
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('StudentTestDetail', () => {
  const START = {
    attempt: { id: 55, attempt_number: 1, started_at: new Date().toISOString(), expires_at: new Date(Date.now() + 600000).toISOString(), server_time: new Date().toISOString(), remaining_seconds: 600, tab_switches: 0, resumed: false },
    test: { id: 1, title: 'Test 1', test_code: 'BM-000001', duration_minutes: 10 },
    questions: [],
    saved_answers: {},
  };
  const renderDetail = (route = '/student/tests/1') =>
    renderPage(
      <>
        <Routes>
          <Route path="/student/tests/:id" element={<StudentTestDetail />} />
          <Route path="/student/take/:id" element={<div>TAKE SAHIFASI</div>} />
        </Routes>
      </>,
      { user: student, route },
    );

  it('test haqida va qoidalar (vaqt serverda, avto-saqlash, tab qayd, resume, avto-topshirish, natija qoidasi)', async () => {
    studentApi.getStudentTest.mockResolvedValue(T(1, { show_results: 'correct_answers', max_attempts: 2, my_attempts_count: 1 }));
    renderDetail();
    expect(await screen.findByRole('heading', { level: 1, name: 'Test 1' })).toBeInTheDocument();
    const about = screen.getByRole('heading', { name: 'Test haqida' }).closest('section');
    expect(about).toHaveTextContent('Tavsif matni');
    expect(about).toHaveTextContent('30 daqiqa');
    expect(about).toHaveTextContent('10 ta');
    expect(about).toHaveTextContent('1 / 2');
    expect(about).toHaveTextContent('oqituvchi');
    const rules = screen.getByRole('heading', { name: 'Qoidalar' }).closest('section');
    expect(rules).toHaveTextContent('serverda');
    expect(rules).toHaveTextContent('avtomatik saqlanadi');
    expect(rules).toHaveTextContent('qayd etiladi');
    expect(rules).toHaveTextContent('davom ettirasiz');
    expect(rules).toHaveTextContent('avtomatik topshiriladi');
    expect(rules).toHaveTextContent("To'g'ri javoblar urinishlaringiz tugagach yoki test yakunlangach ochiladi");
    await waitFor(() => expect(document.title).toBe('Test 1 | BM Examer'));
  });

  it('"Testni boshlash": start, uzatma va faol belgi saqlanadi, /student/take/:id ga o‘tadi', async () => {
    studentApi.startTest.mockResolvedValue(START);
    const user = userEvent.setup();
    renderDetail();
    await user.click(await screen.findByRole('button', { name: 'Testni boshlash' }));
    expect(await screen.findByText('TAKE SAHIFASI')).toBeInTheDocument();
    expect(studentApi.startTest).toHaveBeenCalledWith('1');
    expect(getActiveAttempt(1)).toMatchObject({ attemptId: 55 });
    expect(peekHandoff(1).data.attempt.id).toBe(55);
  });

  it('double-click: bitta start', async () => {
    const d = deferred();
    studentApi.startTest.mockReturnValue(d.promise);
    const user = userEvent.setup();
    renderDetail();
    await user.dblClick(await screen.findByRole('button', { name: 'Testni boshlash' }));
    expect(studentApi.startTest).toHaveBeenCalledTimes(1);
    d.resolve(START);
    await screen.findByText('TAKE SAHIFASI');
  });

  it('start xatolari: max_attempts_reached va test_not_active aniq ko‘rsatiladi (+ maslahat), ma‘lumot yangilanadi', async () => {
    studentApi.startTest.mockRejectedValueOnce(apiError(403, { detail: 'Urinishlar limiti tugagan.', code: 'max_attempts_reached' }));
    const user = userEvent.setup();
    renderDetail();
    await user.click(await screen.findByRole('button', { name: 'Testni boshlash' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Urinishlar limiti tugagan.');
    expect(alert).toHaveTextContent("o'qituvchidan so'rang");
    await waitFor(() => expect(studentApi.getStudentTest).toHaveBeenCalledTimes(2)); // reload
    expect(screen.getByRole('button', { name: 'Testni boshlash' })).toBeEnabled();

    studentApi.startTest.mockRejectedValueOnce(apiError(400, { detail: 'Test faol emas.', code: 'test_not_active' }));
    await user.click(screen.getByRole('button', { name: 'Testni boshlash' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Test faol emas.'));
    expect(screen.getByRole('alert')).toHaveTextContent('yakunlangan');
  });

  it('limit tugagan bo‘lsa tugma o‘chiq va sabab ko‘rsatiladi', async () => {
    studentApi.getStudentTest.mockResolvedValue(T(1, { max_attempts: 1, my_attempts_count: 1 }));
    renderDetail();
    const btn = await screen.findByRole('button', { name: 'Urinishlar tugagan' });
    expect(btn).toBeDisabled();
    expect(document.getElementById(btn.getAttribute('aria-describedby'))).toHaveTextContent('Urinishlar tugagan');
    expect(studentApi.startTest).not.toHaveBeenCalled();
  });

  it('savolsiz test: tugma o‘chiq', async () => {
    studentApi.getStudentTest.mockResolvedValue(T(1, { questions_count: 0 }));
    renderDetail();
    expect(await screen.findByRole('button', { name: 'Testni boshlash' })).toBeDisabled();
  });

  it('404 (yakunlangan/yo‘q test): "Test topilmadi", qayta urinish yo‘q', async () => {
    studentApi.getStudentTest.mockRejectedValue(apiError(404, { detail: 'Not found.' }));
    renderDetail();
    expect(await screen.findByText('Test topilmadi')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Qayta urinish' })).not.toBeInTheDocument();
  });

  it('xato (5xx): qayta urinish', async () => {
    studentApi.getStudentTest.mockRejectedValueOnce(apiError(500));
    const user = userEvent.setup();
    renderDetail();
    await user.click(await screen.findByRole('button', { name: 'Qayta urinish' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Test 1' })).toBeInTheDocument();
  });

  it('noto‘g‘ri id -> topilmadi, so‘rov ketmaydi', async () => {
    renderDetail('/student/tests/abc');
    expect(await screen.findByText('Test topilmadi')).toBeInTheDocument();
    expect(studentApi.getStudentTest).not.toHaveBeenCalled();
  });

  it('axe', async () => {
    const { container } = renderDetail();
    await screen.findByRole('heading', { level: 1, name: 'Test 1' });
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('StudentResult', () => {
  const SUBMIT = { id: 9, test: 1, test_title: 'Algebra', attempt_number: 1, score: 6, max_score: 9, percentage: 66.667, total_questions: 5, duration_seconds: 212, finished_at: '2026-01-02T10:00:00Z', show_results: 'score_only', answers_locked: false };
  const auth = { user: student, loading: false, isAuthenticated: true };
  // Router state (submit javobi) uchun MemoryRouter'ga boshlang'ich yozuv obyekti beriladi.
  const mountResult = (state) =>
    render(
      <MemoryRouter initialEntries={[{ pathname: '/student/results/9', state }]}>
        <AuthContext.Provider value={auth}>
          <Routes>
            <Route path="/student/results/:attemptId" element={<StudentResult />} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>,
    );

  it('submit javobi darhol ko‘rinadi (router state), server javobi ustun: ball, foiz, vaqt', async () => {
    const d = deferred();
    resultsApi.getAttemptResult.mockReturnValue(d.promise);
    mountResult({ result: SUBMIT });
    expect(screen.getByLabelText('Natija: 66.7%')).toBeInTheDocument();
    expect(screen.getByText('6 / 9 ball')).toBeInTheDocument();
    expect(screen.getByText('3 daq 32 s')).toBeInTheDocument();
    d.resolve({ ...SUBMIT, score: 7, percentage: 77.8 });
    expect(await screen.findByLabelText('Natija: 77.8%')).toBeInTheDocument();
  });

  it('yangilash (state yo‘q): GET /results/attempt/:id dan; locked -> tushuntirish, to‘g‘ri javoblar soni yashirin', async () => {
    studentApi.getStudentTest.mockResolvedValue(T(1, { max_attempts: 0 }));
    resultsApi.getAttemptResult.mockResolvedValue({ ...SUBMIT, show_results: 'score_only', configured_show_results: 'correct_answers', answers_locked: true, reveal_condition: 'attempts_exhausted_or_test_completed' });
    mountResult(undefined);
    // Cheksiz test (limit ma'lum): sababi aniq matn bilan; umumiy "urinishlaringiz tugagach" iborasi chiqmaydi.
    expect(await screen.findByText(/urinishlar soni cheksiz, shuning uchun javoblar faqat o'qituvchi testni yakunlagach ochiladi/)).toBeInTheDocument();
    expect(screen.queryByText("To'g'ri javoblar", { selector: 'dt' })).not.toBeInTheDocument();
    expect(resultsApi.getAttemptResult).toHaveBeenCalledWith('9', expect.anything());
  });

  it('ochiq (unlocked): to‘g‘ri javoblar soni ko‘rinadi', async () => {
    studentApi.getStudentTest.mockResolvedValue(T(1));
    resultsApi.getAttemptResult.mockResolvedValue({ ...SUBMIT, show_results: 'correct_answers', correct_answers: 3, questions: [] });
    mountResult(undefined);
    expect(await screen.findByText('3 / 5')).toBeInTheDocument();
    expect(screen.getByText("To'g'ri javoblar", { selector: 'dt' })).toBeInTheDocument();
  });

  it('havolalar: Testlarga qaytish; limit bo‘lsa "Qayta urinish (qolgan: N)", tugagan bo‘lsa yo‘q', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(SUBMIT);
    studentApi.getStudentTest.mockResolvedValue(T(1, { max_attempts: 3, my_attempts_count: 1 }));
    const { unmount } = mountResult(undefined);
    expect(await screen.findByRole('link', { name: /Qayta urinish \(qolgan: 2\)/ })).toHaveAttribute('href', '/student/tests/1');
    expect(screen.getByRole('link', { name: 'Testlarga qaytish' })).toHaveAttribute('href', '/student/tests');
    unmount();
    studentApi.getStudentTest.mockResolvedValue(T(1, { max_attempts: 1, my_attempts_count: 1 }));
    mountResult(undefined);
    await screen.findByText('Bu testga urinishlar tugagan.');
    expect(screen.queryByRole('link', { name: /Qayta urinish/ })).not.toBeInTheDocument();
  });

  it('test yakunlangan (getStudentTest 404): qayta urinish yo‘q, sahifa xatosiz', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(SUBMIT);
    studentApi.getStudentTest.mockRejectedValue(apiError(404, {}));
    mountResult(undefined);
    await screen.findByLabelText('Natija: 66.7%');
    expect(screen.queryByRole('link', { name: /Qayta urinish/ })).not.toBeInTheDocument();
  });

  it('notice (test yakunlangani) va ignored_answers ko‘rsatiladi', async () => {
    studentApi.getStudentTest.mockResolvedValue(T(1));
    resultsApi.getAttemptResult.mockResolvedValue({ ...SUBMIT, ignored_answers: [1, 2] });
    mountResult({ notice: "Test o'qituvchi tomonidan yakunlandi." });
    expect(await screen.findByText("Test o'qituvchi tomonidan yakunlandi.")).toBeInTheDocument();
    expect(await screen.findByText(/2 ta javob hisobga olinmadi/)).toBeInTheDocument();
  });

  it('xatolar: 404 (boshqa o‘quvchi urinishi), 403 (tugallanmagan), tarmoq (qayta urinish)', async () => {
    resultsApi.getAttemptResult.mockRejectedValue(apiError(404, { detail: 'Not found.' }));
    const a = mountResult(undefined);
    expect(await screen.findByText('Natija topilmadi')).toBeInTheDocument();
    a.unmount();
    resultsApi.getAttemptResult.mockRejectedValue(apiError(403, { detail: 'Urinish hali tugallanmagan.', code: 'attempt_not_completed' }));
    const b = mountResult(undefined);
    expect(await screen.findByText('Natija hali tayyor emas')).toBeInTheDocument();
    b.unmount();
    studentApi.getStudentTest.mockResolvedValue(T(1));
    resultsApi.getAttemptResult.mockReset();
    resultsApi.getAttemptResult.mockRejectedValueOnce({ isAxiosError: true }).mockResolvedValue(SUBMIT);
    mountResult(undefined);
    await userEvent.click(await screen.findByRole('button', { name: 'Qayta urinish' }));
    expect(await screen.findByLabelText('Natija: 66.7%')).toBeInTheDocument();
  });

  it('axe', async () => {
    studentApi.getStudentTest.mockResolvedValue(T(1));
    resultsApi.getAttemptResult.mockResolvedValue({ ...SUBMIT, answers_locked: true, reveal_condition: 'attempts_exhausted_or_test_completed' });
    const { container } = mountResult(undefined);
    await screen.findByLabelText('Natija: 66.7%');
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
