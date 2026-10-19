import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render } from '@testing-library/react';
import StudentTestDetail from './StudentTestDetail';
import TestCard from './TestCard';
import * as studentApi from '../../api/studentTests';
import { AuthContext } from '../../context/auth-context';
import { axeViolations, formatViolations } from '../../test/axe';
import { mockFullscreen } from '../../test/fullscreenMock';
import { makeUser } from '../../test/renderApp';
import { apiError, deferred, renderPage } from '../../test/renderPage';

vi.mock('../../api/studentTests', () => ({
  listStudentTests: vi.fn(),
  getStudentTest: vi.fn(),
  getTestByCode: vi.fn(),
  startTest: vi.fn(),
}));

const student = makeUser('student', { id: 3 });
const T = (extra = {}) => ({
  id: 1,
  title: 'Test 1',
  description: 'Tavsif',
  subject: 1,
  subject_name: 'Matematika',
  created_by_name: 'oqituvchi',
  test_code: 'BM-000001',
  duration_minutes: 30,
  difficulty: 'medium',
  max_attempts: 0,
  show_results: 'score_only',
  questions_count: 10,
  my_attempts_count: 0,
  require_fullscreen: false,
  ...extra,
});
const START = {
  attempt: { id: 55, attempt_number: 1, started_at: new Date().toISOString(), expires_at: new Date(Date.now() + 600000).toISOString(), server_time: new Date().toISOString(), remaining_seconds: 600, tab_switches: 0, resumed: false },
  test: { id: 1, title: 'Test 1', test_code: 'BM-000001', duration_minutes: 10, require_fullscreen: true },
  questions: [],
  saved_answers: {},
};

function renderDetail() {
  return renderPage(
    <Routes>
      <Route path="/student/tests/:id" element={<StudentTestDetail />} />
      <Route path="/student/take/:id" element={<div>TAKE SAHIFASI</div>} />
    </Routes>,
    { user: student, route: '/student/tests/1' },
  );
}

let fsm;
beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  studentApi.getStudentTest.mockResolvedValue(T({ require_fullscreen: true }));
  studentApi.startTest.mockResolvedValue(START);
});
afterEach(() => {
  fsm?.restore();
  fsm = undefined;
});

describe('StudentTestDetail: to‘liq ekran talab qilinadigan test', () => {
  it('qoidalarda va nishonda aniq ko‘rsatiladi', async () => {
    fsm = mockFullscreen();
    renderDetail();
    const rules = (await screen.findByRole('heading', { name: 'Qoidalar' })).closest('section');
    expect(rules).toHaveTextContent("Bu test to'liq ekranda yechiladi");
    expect(rules).toHaveTextContent('qayd etiladi');
    expect(rules).not.toHaveTextContent("qo'llab-quvvatlamaydi");
    expect(screen.getByRole('heading', { name: 'Test haqida' }).closest('section')).toHaveTextContent("To'liq ekran");
  });

  it('qo‘llab-quvvatlanmaydigan qurilmada qoidada "talab qo‘llanmaydi" izohi', async () => {
    fsm = mockFullscreen({ enabled: false });
    renderDetail();
    const rules = (await screen.findByRole('heading', { name: 'Qoidalar' })).closest('section');
    expect(rules).toHaveTextContent("Qurilmangiz to'liq ekranni qo'llab-quvvatlamaydi — talab qo'llanmaydi");
  });

  it('talab yo‘q testda hech narsa ko‘rsatilmaydi va to‘liq ekran so‘ralmaydi', async () => {
    fsm = mockFullscreen();
    studentApi.getStudentTest.mockResolvedValue(T({ require_fullscreen: false }));
    const user = userEvent.setup();
    renderDetail();
    const rules = (await screen.findByRole('heading', { name: 'Qoidalar' })).closest('section');
    expect(rules).not.toHaveTextContent("to'liq ekranda yechiladi");
    await user.click(screen.getByRole('button', { name: 'Testni boshlash' }));
    expect(await screen.findByText('TAKE SAHIFASI')).toBeInTheDocument();
    expect(fsm.request).not.toHaveBeenCalled();
  });

  it('"Testni boshlash": requestFullscreen start so‘rovidan OLDIN (user gesture ichida, await’siz) chaqiriladi', async () => {
    fsm = mockFullscreen();
    const gate = deferred();
    studentApi.startTest.mockReturnValue(gate.promise);
    const user = userEvent.setup();
    renderDetail();
    await user.click(await screen.findByRole('button', { name: 'Testni boshlash' }));
    // start hali javob bermagan, lekin to‘liq ekran allaqachon so‘ralgan
    expect(fsm.request).toHaveBeenCalledTimes(1);
    const order = [fsm.request.mock.invocationCallOrder[0], studentApi.startTest.mock.invocationCallOrder[0]];
    expect(order[0]).toBeLessThan(order[1]);
    gate.resolve(START);
    expect(await screen.findByText('TAKE SAHIFASI')).toBeInTheDocument();
  });

  it('to‘liq ekran rad etilsa ham test boshlanadi (exam sahifasi o‘zi taklif qiladi)', async () => {
    fsm = mockFullscreen({ rejectRequest: true });
    const user = userEvent.setup();
    renderDetail();
    await user.click(await screen.findByRole('button', { name: 'Testni boshlash' }));
    expect(await screen.findByText('TAKE SAHIFASI')).toBeInTheDocument();
    expect(studentApi.startTest).toHaveBeenCalledTimes(1);
  });

  it('qo‘llab-quvvatlanmasa so‘rov yuborilmaydi, test boshlanadi', async () => {
    fsm = mockFullscreen({ enabled: false });
    const user = userEvent.setup();
    renderDetail();
    await user.click(await screen.findByRole('button', { name: 'Testni boshlash' }));
    expect(await screen.findByText('TAKE SAHIFASI')).toBeInTheDocument();
    expect(fsm.request).not.toHaveBeenCalled();
  });

  it('start xato bersa (limit) to‘liq ekrandan chiqiladi va xato ko‘rsatiladi', async () => {
    fsm = mockFullscreen();
    studentApi.startTest.mockRejectedValue(apiError(403, { detail: 'Urinishlar tugagan.', code: 'max_attempts_reached' }));
    const user = userEvent.setup();
    renderDetail();
    await user.click(await screen.findByRole('button', { name: 'Testni boshlash' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Urinishlar tugagan');
    await waitFor(() => expect(fsm.exit).toHaveBeenCalled());
  });

  it('a11y (axe)', async () => {
    fsm = mockFullscreen();
    renderDetail();
    await screen.findByRole('heading', { name: 'Qoidalar' });
    const v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('TestCard: to‘liq ekran', () => {
  const renderCard = (test) =>
    render(
      <MemoryRouter>
        <AuthContext.Provider value={{ user: student }}>
          <TestCard test={test} />
        </AuthContext.Provider>
      </MemoryRouter>,
    );

  it('talab qilinsa nishon va izoh bor', async () => {
    renderCard(T({ require_fullscreen: true }));
    expect(screen.getByText("To'liq ekran")).toBeInTheDocument();
    expect(screen.getByText("Test to'liq ekranda yechiladi.")).toBeInTheDocument();
    const v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
  });
  it('talab qilinmasa yo‘q', () => {
    renderCard(T({ require_fullscreen: false }));
    expect(screen.queryByText("To'liq ekran")).toBeNull();
  });
});
