import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import TakeTest from './TakeTest';
import * as api from '../../../api/studentTests';
import { apiError, renderPage } from '../../../test/renderPage';
import { axeViolations, formatViolations } from '../../../test/axe';
import { makeUser } from '../../../test/renderApp';
import { getActiveAttempt, putHandoff, setActiveAttempt } from '../../../utils/attemptStore';
import { buildSession } from '../../../utils/examSession';

vi.mock('../../../api/studentTests', () => ({
  startTest: vi.fn(),
  saveAnswer: vi.fn(),
  submitTest: vi.fn(),
  registerTabSwitch: vi.fn(),
}));

const student = makeUser('student', { id: 3 });

function data({ id = 77, resumed = false, remaining = 1800 } = {}) {
  const now = Date.now();
  return {
    attempt: {
      id,
      attempt_number: 1,
      started_at: new Date(now).toISOString(),
      expires_at: new Date(now + remaining * 1000).toISOString(),
      server_time: new Date(now).toISOString(),
      remaining_seconds: remaining,
      tab_switches: 0,
      resumed,
    },
    test: { id: 5, title: 'Algebra', test_code: 'BM-AAA111', duration_minutes: 30 },
    questions: [{ id: 1, question_type: 'single', text: 'Savol matni', image: null, has_formula: false, points: 1, order: 1, choices: [{ id: 11, text: 'A', order: 0 }, { id: 12, text: 'B', order: 1 }] }],
    saved_answers: {},
  };
}

function renderTake(route = '/student/take/5') {
  return renderPage(
    <Routes>
      <Route path="/student/take/:id" element={<TakeTest />} />
      <Route path="/student/tests/:id" element={<div>TEST TAFSILOTI</div>} />
      <Route path="/student/tests" element={<div>TESTLAR ROYXATI</div>} />
      <Route path="/student/results/:attemptId" element={<div>NATIJA SAHIFASI</div>} />
    </Routes>,
    { user: student, route },
  );
}

beforeEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
  api.saveAnswer.mockResolvedValue({});
});

describe('TakeTest: yuklash', () => {
  it('"Boshlash" bosilmagan bo‘lsa (belgisiz kirish, masalan orqaga tugmasi) yangi urinish BOSHLANMAYDI — tafsilotga qaytaradi', async () => {
    renderTake();
    expect(await screen.findByText('TEST TAFSILOTI')).toBeInTheDocument();
    expect(api.startTest).not.toHaveBeenCalled();
  });

  it('xotira uzatmasi (Boshlash) bo‘lsa start qayta chaqirilmaydi', async () => {
    const d = data();
    putHandoff(5, buildSession(d));
    setActiveAttempt(5, { attemptId: 77, expiresAtClientMs: Date.now() + 1000000 });
    renderTake();
    expect(await screen.findByRole('heading', { name: 'Savol 1 / 1' })).toBeInTheDocument();
    expect(api.startTest).not.toHaveBeenCalled();
  });

  it('sahifa yangilanganda (uzatma yo‘q, faol belgi bor): start (resume) chaqiriladi va holat tiklanadi', async () => {
    setActiveAttempt(5, { attemptId: 77, expiresAtClientMs: Date.now() + 1000000 });
    api.startTest.mockResolvedValue({ ...data({ resumed: true, remaining: 700 }), saved_answers: { 1: [12] } });
    renderTake();
    expect(await screen.findByText('Davom ettirilmoqda.')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'B' })).toBeChecked();
    expect(api.startTest).toHaveBeenCalledTimes(1);
    expect(api.startTest).toHaveBeenCalledWith(5, expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(getActiveAttempt(5)).toMatchObject({ attemptId: 77 });
  });

  it('eski urinish yopilib yangisi ochilgan bo‘lsa foydalanuvchiga aytiladi', async () => {
    setActiveAttempt(5, { attemptId: 70, expiresAtClientMs: Date.now() + 1000 });
    api.startTest.mockResolvedValue(data({ id: 78, resumed: false }));
    renderTake();
    expect(await screen.findByText(/Oldingi urinishingiz vaqti tugagani uchun yopildi/)).toBeInTheDocument();
    expect(getActiveAttempt(5)).toMatchObject({ attemptId: 78 });
  });

  it('noto‘g‘ri id -> ro‘yxatga', async () => {
    renderTake('/student/take/abc');
    expect(await screen.findByText("TESTLAR ROYXATI")).toBeInTheDocument();
  });

  it('yuklanayotganda holat e‘lon qilinadi', async () => {
    setActiveAttempt(5, { attemptId: 77, expiresAtClientMs: Date.now() + 1000000 });
    api.startTest.mockReturnValue(new Promise(() => {}));
    renderTake();
    expect((await screen.findAllByText('Test yuklanmoqda…')).length).toBeGreaterThan(0);
  });
});

describe('TakeTest: xatolar', () => {
  beforeEach(() => setActiveAttempt(5, { attemptId: 77, expiresAtClientMs: Date.now() + 1000000 }));

  it('max_attempts_reached: aniq xabar, qayta urinish tugmasisiz, belgi tozalanadi', async () => {
    api.startTest.mockRejectedValue(apiError(403, { detail: 'Urinishlar limiti tugagan.', code: 'max_attempts_reached' }));
    renderTake();
    expect(await screen.findByText('Urinishlar tugagan')).toBeInTheDocument();
    expect(screen.getByText(/Urinishlar limiti tugagan\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Qayta urinish' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Testlar ro'yxatiga qaytish/ })).toHaveAttribute('href', '/student/tests');
    expect(getActiveAttempt(5)).toBeNull();
  });

  it('test_not_active', async () => {
    api.startTest.mockRejectedValue(apiError(400, { detail: 'Test faol emas.', code: 'test_not_active' }));
    renderTake();
    expect(await screen.findByText('Test faol emas', { selector: '.state-box__title' })).toBeInTheDocument();
  });

  it('404', async () => {
    api.startTest.mockRejectedValue(apiError(404, { detail: 'Topilmadi.' }));
    renderTake();
    expect(await screen.findByText('Test topilmadi')).toBeInTheDocument();
    expect(screen.getByText(/yakunlagan bo'lishi mumkin/)).toBeInTheDocument();
  });

  it('tarmoq xatosi: "Qayta urinish" ishlaydi, faol belgi saqlanadi', async () => {
    api.startTest.mockRejectedValueOnce({ isAxiosError: true }).mockResolvedValue(data({ resumed: true }));
    const user = userEvent.setup();
    renderTake();
    expect(await screen.findByText(/Serverga ulanib bo'lmadi/)).toBeInTheDocument();
    expect(getActiveAttempt(5)).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    expect(await screen.findByRole('heading', { name: 'Savol 1 / 1' })).toBeInTheDocument();
    expect(api.startTest).toHaveBeenCalledTimes(2);
  });
});

describe('TakeTest: eskirgan urinish', () => {
  it('vaqti ancha oldin tugagan urinish: avtomatik yangi urinish boshlanmaydi; "Natijani ko‘rish" urinishni yopadi', async () => {
    setActiveAttempt(5, { attemptId: 70, expiresAtClientMs: Date.now() - 10 * 60 * 1000 });
    api.submitTest.mockResolvedValue({});
    const user = userEvent.setup();
    renderTake();
    expect(await screen.findByText('Oldingi urinish vaqti tugagan')).toBeInTheDocument();
    expect(api.startTest).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: "Natijani ko'rish" }));
    expect(await screen.findByText('NATIJA SAHIFASI')).toBeInTheDocument();
    expect(api.submitTest).toHaveBeenCalledWith(5, {});
    expect(getActiveAttempt(5)).toBeNull();
  });

  it('yopish xatosi ko‘rsatiladi va qayta urinish mumkin', async () => {
    setActiveAttempt(5, { attemptId: 70, expiresAtClientMs: Date.now() - 10 * 60 * 1000 });
    api.submitTest.mockRejectedValueOnce({ isAxiosError: true }).mockResolvedValue({});
    const user = userEvent.setup();
    renderTake();
    await user.click(await screen.findByRole('button', { name: "Natijani ko'rish" }));
    expect(await screen.findByText(/Serverga ulanib bo'lmadi/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: "Natijani ko'rish" }));
    await waitFor(() => expect(screen.getByText('NATIJA SAHIFASI')).toBeInTheDocument());
  });

  it('axe: xato ekrani', async () => {
    setActiveAttempt(5, { attemptId: 77, expiresAtClientMs: Date.now() + 1000000 });
    api.startTest.mockRejectedValue(apiError(403, { detail: 'Urinishlar limiti tugagan.', code: 'max_attempts_reached' }));
    renderTake();
    await screen.findByText('Urinishlar tugagan');
    const v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('TakeTest: boshqa qurilmadan qaytarib olish (Bosqich 10b)', () => {
  it('attempt_taken_over -> "Shu qurilmada davom etish" start ni qayta chaqiradi; javoblar serverdan tiklanadi, mahalliy nusxa tashlanadi', async () => {
    const d = data();
    putHandoff(5, buildSession(d));
    setActiveAttempt(5, { attemptId: 77, expiresAtClientMs: Date.now() + 1000000 });
    api.saveAnswer.mockRejectedValue(apiError(409, { detail: 'Boshqa qurilmada.', code: 'attempt_taken_over' }));
    const user = userEvent.setup();
    renderTake();
    await user.click(await screen.findByRole('radio', { name: 'A' }));
    await screen.findByRole('alertdialog');
    expect(api.saveAnswer).toHaveBeenCalledTimes(1);
    api.startTest.mockResolvedValue({ ...data({ resumed: true }), attempt: { ...data({ resumed: true }).attempt, device_taken_over: true, device_switches: 2 }, saved_answers: { 1: [12] } });
    await user.click(screen.getByRole('button', { name: 'Shu qurilmada davom etish' }));
    await waitFor(() => expect(api.startTest).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByRole('radio', { name: 'B' })).toBeChecked(); // server holati ustun
    expect(screen.getByRole('radio', { name: 'A' })).not.toBeChecked();
  });
});
