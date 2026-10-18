import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthContext } from '../../context/auth-context';
import StudentResult from './StudentResult';
import * as resultsApi from '../../api/results';
import * as studentApi from '../../api/studentTests';
import { apiError, deferred, page } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/results', () => ({ getMyResults: vi.fn(), getAttemptResult: vi.fn() }));
vi.mock('../../api/studentTests', () => ({ getStudentTest: vi.fn() }));

const student = makeUser('student', { id: 3 });
const SECRET_1 = "Maxfiy-to'g'ri-javob-AAA";
const SECRET_2 = "Maxfiy-to'g'ri-javob-BBB";

const base = (id, extra = {}) => ({
  id,
  test: 1,
  test_title: 'Algebra',
  test_code: 'BM-AAA111',
  attempt_number: id,
  is_completed: true,
  started_at: '2026-03-01T09:00:00Z',
  finished_at: '2026-03-01T09:20:00Z',
  duration_seconds: 1200,
  score: 2,
  max_score: 4,
  percentage: 50,
  total_questions: 2,
  show_results: 'detailed',
  configured_show_results: 'detailed',
  answers_locked: false,
  ...extra,
});
const lockedResult = (id = 1) => base(id, { show_results: 'score_only', answers_locked: true, reveal_condition: 'attempts_exhausted_or_test_completed' });
const detailedResult = (id = 2) =>
  base(id, {
    correct_answers: 1,
    questions: [
      {
        question_id: 11,
        text: 'Birinchi savol',
        question_type: 'single',
        points: 2,
        points_earned: 2,
        is_correct: true,
        selected_choices: [111],
        correct_choices: [{ id: 111, text: SECRET_1 }],
        has_formula: false,
        image: null,
        choices: [
          { id: 111, text: SECRET_1, is_correct: true, selected: true },
          { id: 112, text: 'Xato A', is_correct: false, selected: false },
        ],
      },
      {
        question_id: 12,
        text: 'Ikkinchi savol',
        question_type: 'single',
        points: 2,
        points_earned: 0,
        is_correct: false,
        selected_choices: [122],
        correct_choices: [{ id: 121, text: SECRET_2 }],
        has_formula: false,
        image: null,
        choices: [
          { id: 121, text: SECRET_2, is_correct: true, selected: false },
          { id: 122, text: 'Xato B', is_correct: false, selected: true },
        ],
      },
    ],
  });
const correctOnlyResult = () => {
  const d = detailedResult(2);
  return {
    ...d,
    show_results: 'correct_answers',
    configured_show_results: 'correct_answers',
    questions: d.questions.map(({ choices, has_formula, image, ...q }) => q), // eslint-disable-line no-unused-vars
  };
};

function Nav() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate('/student/results/2')}>
      go2
    </button>
  );
}

const auth = { user: student, loading: false, isAuthenticated: true, login: vi.fn(), register: vi.fn(), logout: vi.fn(), refreshUser: vi.fn(), setUser: vi.fn() };
function renderResult(route = '/student/results/1', { state } = {}) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: route, state }]}>
      <AuthContext.Provider value={auth}>
        <Routes>
          <Route path="/student/results/:attemptId" element={<StudentResult />} />
        </Routes>
        <Nav />
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

const SIBLINGS = page([1, 2, 3].map((n) => ({ id: n, test: 1, attempt_number: n })));

beforeEach(() => {
  vi.clearAllMocks();
  resultsApi.getMyResults.mockResolvedValue(page([{ id: 1, test: 1, attempt_number: 1 }]));
  studentApi.getStudentTest.mockResolvedValue({ id: 1, title: 'Algebra', max_attempts: 2, my_attempts_count: 1, show_results: 'detailed', status: 'active' });
});

describe('StudentResult: javoblar qulfi', () => {
  it('locked: tushuntirish, qolgan urinish, qayta urinish; HECH QANDAY to‘g‘ri javob matni yo‘q', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(lockedResult(1));
    const { container } = renderResult('/student/results/1');
    const box = await screen.findByTestId('answers-locked');
    expect(box).toHaveTextContent("To'g'ri javoblar hozircha yopiq");
    expect(box).toHaveTextContent("urinishlaringiz tugagach yoki o'qituvchi testni yakunlagach ochiladi");
    await waitFor(() => expect(box).toHaveTextContent('yana 1 ta urinishdan keyin'));
    expect(within(box).getByRole('link', { name: /Qayta urinish \(qolgan: 1\)/ })).toHaveAttribute('href', '/student/tests/1');
    expect(screen.queryByText('Savollar tahlili')).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(container.textContent).not.toContain(SECRET_1);
    expect(container.textContent).not.toContain(SECRET_2);
    expect(container).not.toHaveTextContent("To'g'ri javoblar 1 /"); // correct_answers soni ko'rsatilmaydi
    // hero hamon ball/foiz ko'rsatadi
    expect(screen.getByLabelText('Natija: 50%')).toBeInTheDocument();
    expect(screen.getByText('2 / 4 ball')).toBeInTheDocument();
  });

  it('locked: kutilmagan qo‘shimcha maydonlar (questions) kelsa ham ko‘rsatilmaydi', async () => {
    resultsApi.getAttemptResult.mockResolvedValue({ ...lockedResult(1), questions: detailedResult().questions, correct_answers: 1 });
    const { container } = renderResult('/student/results/1');
    await screen.findByTestId('answers-locked');
    expect(container.textContent).not.toContain(SECRET_1);
    expect(screen.queryAllByTestId('review-question')).toHaveLength(0);
  });

  it('locked + cheksiz test: faqat o‘qituvchi yakunlagach', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(lockedResult(1));
    studentApi.getStudentTest.mockResolvedValue({ id: 1, max_attempts: 0, my_attempts_count: 3 });
    renderResult('/student/results/1');
    const box = await screen.findByTestId('answers-locked');
    await waitFor(() => expect(box).toHaveTextContent('urinishlar soni cheksiz'));
    expect(within(box).getByRole('link', { name: 'Qayta urinish' })).toBeInTheDocument();
  });

  it('locked + test ma‘lumoti kelmasa: taxmin qilinmaydi', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(lockedResult(1));
    studentApi.getStudentTest.mockRejectedValue(apiError(404, {}));
    renderResult('/student/results/1');
    const box = await screen.findByTestId('answers-locked');
    await waitFor(() => expect(studentApi.getStudentTest).toHaveBeenCalled());
    expect(box).not.toHaveTextContent('ishlatilgan');
    expect(box).not.toHaveTextContent('cheksiz');
  });

  it('axe: locked', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(lockedResult(1));
    const { container } = renderResult('/student/results/1');
    await screen.findByTestId('answers-locked');
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('StudentResult: boshqa holatlar', () => {
  it('score_only (locked emas): tushuntirish, tahlil yo‘q, qayta urinish mumkin', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(base(1, { show_results: 'score_only', configured_show_results: 'score_only' }));
    studentApi.getStudentTest.mockResolvedValue({ id: 1, max_attempts: 3, my_attempts_count: 1 });
    renderResult('/student/results/1');
    expect(await screen.findByText(/to'g'ri javoblarni ko'rsatmaslikni tanlagan/)).toBeInTheDocument();
    expect(screen.queryByTestId('answers-locked')).toBeNull();
    expect(screen.queryByText('Savollar tahlili')).toBeNull();
    expect(await screen.findByRole('link', { name: /Qayta urinish \(qolgan: 2\)/ })).toBeInTheDocument();
  });

  it('score_only + faol test: limit tugagan -> "urinishlar tugagan", qayta urinish havolasi yo‘q', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(base(1, { show_results: 'score_only', configured_show_results: 'score_only' }));
    studentApi.getStudentTest.mockResolvedValue({ id: 1, max_attempts: 1, my_attempts_count: 1 });
    renderResult('/student/results/1');
    expect(await screen.findByText('Bu testga urinishlar tugagan.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Qayta urinish/ })).toBeNull();
  });

  it('detailed: savol kartalari, belgilar, to‘g‘ri/jami va ball', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(detailedResult(2));
    const { container } = renderResult('/student/results/2');
    const cards = await screen.findAllByTestId('review-question');
    expect(cards).toHaveLength(2);
    expect(screen.queryByTestId('answers-locked')).toBeNull();
    expect(cards[0]).toHaveTextContent(SECRET_1);
    expect(cards[0]).toHaveTextContent("To'g'ri");
    expect(cards[1]).toHaveTextContent("Tanlagansiz (noto'g'ri)");
    expect(cards[1]).toHaveTextContent(SECRET_2);
    expect(screen.getByText('1 / 2')).toBeInTheDocument(); // to'g'ri javoblar
    // test limit ma'lumoti kerak emas (ochiq natija): so'rov yo'q
    expect(studentApi.getStudentTest).not.toHaveBeenCalled();
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });

  it('correct_answers darajasi: variantlar ro‘yxati yo‘q, to‘g‘ri javob matni bor', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(correctOnlyResult());
    renderResult('/student/results/2');
    const cards = await screen.findAllByTestId('review-question');
    expect(cards[1]).toHaveTextContent(SECRET_2);
    expect(cards[1]).not.toHaveTextContent('Xato B');
    expect(cards[1]).toHaveTextContent("Siz 1 ta noto'g'ri variant tanlagansiz");
  });

  it('"Faqat xatolar" filtri', async () => {
    const user = userEvent.setup();
    resultsApi.getAttemptResult.mockResolvedValue(detailedResult(2));
    renderResult('/student/results/2');
    await screen.findAllByTestId('review-question');
    await user.click(screen.getByRole('switch', { name: 'Faqat xatolar (1)' }));
    const cards = screen.getAllByTestId('review-question');
    expect(cards).toHaveLength(1);
    expect(cards[0]).toHaveTextContent('2-savol');
  });

  it('oldingi/keyingi urinish havolalari', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(detailedResult(2));
    resultsApi.getMyResults.mockResolvedValue(SIBLINGS);
    renderResult('/student/results/2');
    const prev = await screen.findByRole('link', { name: 'Oldingi urinish: 1-urinish' });
    expect(prev).toHaveAttribute('href', '/student/results/1');
    expect(screen.getByRole('link', { name: 'Keyingi urinish: 3-urinish' })).toHaveAttribute('href', '/student/results/3');
    expect(resultsApi.getMyResults.mock.calls[0][0]).toMatchObject({ test: 1, page_size: 200, ordering: 'finished_at' });
  });

  it('urinishga o‘tganda eski urinish ma‘lumoti ko‘rsatilmaydi (yuklanish paytida skeleton), so‘ng yangisi', async () => {
    const user = userEvent.setup();
    const d = deferred();
    resultsApi.getAttemptResult.mockImplementation((id) => (String(id) === '2' ? d.promise : Promise.resolve(lockedResult(1))));
    renderResult('/student/results/1');
    await screen.findByTestId('answers-locked');
    await user.click(screen.getByRole('button', { name: 'go2' }));
    await waitFor(() => expect(screen.queryByTestId('answers-locked')).toBeNull());
    expect(screen.getByText('Natija yuklanmoqda…')).toBeInTheDocument();
    d.resolve(detailedResult(2));
    expect((await screen.findAllByTestId('review-question')).length).toBe(2);
    await waitFor(() => expect(document.title).toBe('Natija: Algebra | BM Examer'));
  });

  it('sahifa yangilanganda ma‘lumot serverdan: submit state bo‘lsa ham qulfdagi javoblar server javobiga ko‘ra yopiq', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(lockedResult(1));
    const stale = { ...detailedResult(1), questions: detailedResult().questions }; // eski/ochiq state
    const { container } = renderResult('/student/results/1', { state: { result: stale, notice: 'Vaqt tugadi' } });
    await screen.findByTestId('answers-locked');
    expect(container.textContent).not.toContain(SECRET_1);
    expect(screen.getByText('Vaqt tugadi')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Test yakunlandi' })).toBeInTheDocument();
  });

  it('havolalar: Reytingni ko‘rish, Barcha natijalarim, orqaga', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(detailedResult(2));
    renderResult('/student/results/2');
    await screen.findAllByTestId('review-question');
    expect(screen.getByRole('link', { name: "Reytingni ko'rish" })).toHaveAttribute('href', '/student/tests/1/leaderboard');
    expect(screen.getByRole('link', { name: 'Barcha natijalarim' })).toHaveAttribute('href', '/student/results');
    expect(screen.getByRole('link', { name: /Natijalarim/ })).toHaveAttribute('href', '/student/results');
    expect(screen.getByRole('heading', { level: 1, name: 'Algebra' })).toBeInTheDocument();
  });

  it('tab almashtirish: o‘quvchiga ko‘rsatilmaydi, ko‘rsatma bor', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(detailedResult(2));
    renderResult('/student/results/2');
    await screen.findAllByTestId('review-question');
    expect(screen.queryByText('Tab almashtirish')).toBeNull();
    expect(screen.getByText(/faqat o'qituvchiga ko'rinadi/)).toBeInTheDocument();
  });
});

describe('StudentResult: xatolar', () => {
  it('403 attempt_not_completed: aniq xabar, qayta urinish tugmasi yo‘q', async () => {
    resultsApi.getAttemptResult.mockRejectedValue(apiError(403, { detail: 'Urinish hali tugallanmagan.', code: 'attempt_not_completed' }));
    renderResult('/student/results/5');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Natija hali tayyor emas');
    expect(alert).toHaveTextContent('hali tugallanmagan');
    expect(within(alert).queryByRole('button')).toBeNull();
  });

  it('404 (boshqa o‘quvchining urinishi): "Natija topilmadi"', async () => {
    resultsApi.getAttemptResult.mockRejectedValue(apiError(404, { detail: 'Not found.' }));
    renderResult('/student/results/99');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Natija topilmadi');
    expect(alert).toHaveTextContent('sizga tegishli emas');
  });

  it('yaroqsiz id: so‘rov yuborilmaydi', async () => {
    resultsApi.getAttemptResult.mockClear();
    renderResult('/student/results/abc');
    expect(await screen.findByRole('alert')).toHaveTextContent('Natija topilmadi');
    expect(resultsApi.getAttemptResult).not.toHaveBeenCalled();
  });

  it('500: qayta urinish ishlaydi', async () => {
    const user = userEvent.setup();
    resultsApi.getAttemptResult.mockRejectedValueOnce(apiError(500, {})).mockResolvedValue(detailedResult(2));
    renderResult('/student/results/2');
    await user.click(await screen.findByRole('button', { name: 'Qayta urinish' }));
    expect((await screen.findAllByTestId('review-question')).length).toBe(2);
  });

  it('submit state bor, lekin server xatosi: ball ko‘rinadi, tahlil o‘rniga xato', async () => {
    resultsApi.getAttemptResult.mockRejectedValue(apiError(500, {}));
    renderResult('/student/results/2', { state: { result: base(2) } });
    expect(await screen.findByText("Javoblar holatini yuklab bo'lmadi")).toBeInTheDocument();
    expect(screen.getByLabelText('Natija: 50%')).toBeInTheDocument();
    expect(screen.queryByTestId('answers-locked')).toBeNull();
  });

  it('yuklanish: status', async () => {
    resultsApi.getAttemptResult.mockReturnValue(new Promise(() => {}));
    renderResult('/student/results/2');
    expect(await screen.findByText('Natija yuklanmoqda…')).toBeInTheDocument();
  });
});
