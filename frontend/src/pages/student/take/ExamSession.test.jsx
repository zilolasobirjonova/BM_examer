import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import ExamSession from './ExamSession';
import * as api from '../../../api/studentTests';
import { apiError, deferred, renderPage } from '../../../test/renderPage';
import { axeViolations, formatViolations } from '../../../test/axe';
import { makeUser } from '../../../test/renderApp';
import { buildSession } from '../../../utils/examSession';
import { getActiveAttempt, setActiveAttempt } from '../../../utils/attemptStore';

vi.mock('../../../api/studentTests', () => ({
  saveAnswer: vi.fn(),
  submitTest: vi.fn(),
  registerTabSwitch: vi.fn(),
}));

const student = makeUser('student', { id: 3, username: 's1' });

const QUESTIONS = [
  { id: 1, question_type: 'single', text: 'Birinchi savol $x^2$', image: null, has_formula: true, points: 2, order: 1, choices: [{ id: 11, text: 'A javob', order: 0 }, { id: 12, text: 'B javob', order: 1 }, { id: 13, text: 'C javob', order: 2 }] },
  { id: 2, question_type: 'multiple', text: 'Ikkinchi savol', image: null, has_formula: false, points: 3, order: 2, choices: [{ id: 21, text: 'Bir', order: 0 }, { id: 22, text: 'Ikki', order: 1 }, { id: 23, text: 'Uch', order: 2 }, { id: 24, text: "To'rt", order: 3 }] },
  { id: 3, question_type: 'true_false', text: 'Uchinchi savol', image: null, has_formula: false, points: 1, order: 3, choices: [{ id: 31, text: 'Rost', order: 0 }, { id: 32, text: "Yolg'on", order: 1 }] },
  { id: 4, question_type: 'single', text: "To'rtinchi savol rasmli", image: 'http://127.0.0.1:8000/media/questions/g.png', has_formula: false, points: 1, order: 4, choices: [{ id: 41, text: 'Ha', order: 0 }, { id: 42, text: "Yo'q", order: 1 }] },
];

function startData({ remaining = 1800, resumed = false, saved = {}, tabSwitches = 0, questions = QUESTIONS } = {}) {
  const now = Date.now();
  return {
    attempt: {
      id: 77,
      attempt_number: 1,
      started_at: new Date(now).toISOString(),
      expires_at: new Date(now + remaining * 1000).toISOString(),
      server_time: new Date(now).toISOString(),
      remaining_seconds: remaining,
      tab_switches: tabSwitches,
      resumed,
    },
    test: { id: 5, title: 'Algebra', test_code: 'BM-AAA111', duration_minutes: 30 },
    questions,
    saved_answers: saved,
  };
}

function Probe() {
  const loc = useLocation();
  return (
    <div data-testid="results-page">
      natija {loc.pathname}
      <span data-testid="state">{JSON.stringify(loc.state)}</span>
    </div>
  );
}

function renderExam(data = startData()) {
  setActiveAttempt(5, { attemptId: data.attempt.id, expiresAtClientMs: Date.now() + 100000 });
  return renderPage(
    <>
      <a href="/student/tests">Testlar havolasi</a>
      <Routes>
        <Route path="/student/take/:id" element={<ExamSession testId={5} session={buildSession(data)} />} />
        <Route path="/student/results/:attemptId" element={<Probe />} />
      </Routes>
    </>,
    { user: student, route: '/student/take/5' },
  );
}

beforeEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
  api.saveAnswer.mockResolvedValue({});
  api.registerTabSwitch.mockResolvedValue({ tab_switches: 1 });
  api.submitTest.mockResolvedValue({ id: 77, test: 5, test_title: 'Algebra', score: 2, max_score: 7, percentage: 28.6, total_questions: 4 });
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('ExamSession: ko‘rinish', () => {
  it('birinchi savol, progress, javobsiz soni va taymer; faqat joriy savol render qilinadi', async () => {
    renderExam();
    expect(screen.getByRole('heading', { level: 1, name: 'Algebra' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Savol 1 / 4' })).toBeInTheDocument();
    expect(screen.getByText('Birinchi savol', { exact: false })).toBeInTheDocument();
    expect(screen.queryByText('Ikkinchi savol')).not.toBeInTheDocument();
    expect(screen.getAllByText('Javobsiz: 4 ta').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('timer', { name: 'Qolgan vaqt' })).toHaveTextContent('30:00');
    expect(screen.getByText('2 ball')).toBeInTheDocument();
    expect(screen.getByText('Bitta javob')).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Test: Algebra | BM Examer'));
  });

  it('variantlar server tartibida (qayta tartiblanmaydi)', () => {
    renderExam();
    const labels = screen.getAllByRole('radio').map((r) => r.closest('label').textContent);
    expect(labels).toEqual(['A javob', 'B javob', 'C javob']);
  });

  it('AppLayout/Sidebar yo‘q (to‘liq ekranli minimal sahifa)', () => {
    renderExam();
    expect(screen.queryByRole('navigation', { name: /asosiy menyu/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Asosiy menyu')).not.toBeInTheDocument();
  });
});

describe('ExamSession: javob berish va avto-saqlash', () => {
  it('single: tanlov darhol saqlanadi, holat "Saqlandi"', async () => {
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('radio', { name: 'B javob' }));
    expect(api.saveAnswer).toHaveBeenCalledWith(5, 1, [12], expect.anything());
    expect(await screen.findByText('Saqlandi')).toBeInTheDocument();
    expect(screen.getAllByText('Javobsiz: 3 ta').length).toBeGreaterThanOrEqual(1);
  });

  it('single: tanlovni o‘zgartirish va "Javobni tozalash" (bo‘sh ro‘yxat yuboriladi)', async () => {
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('radio', { name: 'A javob' }));
    await user.click(screen.getByRole('radio', { name: 'C javob' }));
    await waitFor(() => expect(api.saveAnswer).toHaveBeenLastCalledWith(5, 1, [13], expect.anything()));
    expect(screen.getByRole('radio', { name: 'C javob' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'A javob' })).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Javobni tozalash' }));
    await waitFor(() => expect(api.saveAnswer).toHaveBeenLastCalledWith(5, 1, [], expect.anything()));
    expect(screen.getByRole('radio', { name: 'C javob' })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Javobni tozalash' })).toBeDisabled();
  });

  it('multiple: checkbox guruhi, qisqa debounce bilan bitta so‘rov', async () => {
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('button', { name: 'Keyingi' }));
    expect(screen.getByRole('heading', { name: 'Savol 2 / 4' })).toBeInTheDocument();
    expect(screen.getByText('Bir nechta javob — barcha to\'g\'rilarini tanlang')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: "Barcha to'g'ri javoblarni tanlang" })).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Bir' }));
    await user.click(screen.getByRole('checkbox', { name: 'Uch' }));
    await waitFor(() => expect(api.saveAnswer).toHaveBeenCalledTimes(1));
    expect(api.saveAnswer).toHaveBeenCalledWith(5, 2, [21, 23], expect.anything());
    await user.click(screen.getByRole('checkbox', { name: 'Bir' }));
    await waitFor(() => expect(api.saveAnswer).toHaveBeenLastCalledWith(5, 2, [23], expect.anything()));
  });

  it('true_false: radio guruh, Rost/Yolg‘on', async () => {
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('button', { name: 'Keyingi' }));
    await user.click(screen.getByRole('button', { name: 'Keyingi' }));
    expect(screen.getByText("Rost / Yolg'on")).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: "Yolg'on" }));
    expect(api.saveAnswer).toHaveBeenCalledWith(5, 3, [32], expect.anything());
  });

  it('formula: savol matni KaTeX bilan chiziladi', () => {
    renderExam();
    expect(document.querySelector('.katex')).not.toBeNull();
  });

  it('rasm: alt="Savol rasmi"; yuklanmasa xato holati va qayta yuklash', async () => {
    const user = userEvent.setup();
    renderExam();
    for (let i = 0; i < 3; i += 1) await user.click(screen.getByRole('button', { name: 'Keyingi' }));
    const img = screen.getByAltText('Savol rasmi');
    expect(img).toHaveAttribute('src', 'http://127.0.0.1:8000/media/questions/g.png');
    fireEvent.error(img);
    expect(await screen.findByText('Rasm yuklanmadi.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Qayta yuklash' }));
    expect(screen.getByAltText('Savol rasmi')).toBeInTheDocument();
  });

  it('rasm bosilsa kattalashtirish oynasi ochiladi', async () => {
    const user = userEvent.setup();
    renderExam();
    for (let i = 0; i < 3; i += 1) await user.click(screen.getByRole('button', { name: 'Keyingi' }));
    await user.click(screen.getByRole('button', { name: 'Rasmni kattalashtirish' }));
    expect(screen.getByRole('dialog', { name: 'Savol rasmi' })).toBeInTheDocument();
  });

  it('tarmoq xatosi: "Ulanish muammosi" banneri, javob mahalliy nusxada, qayta ulanganda yuboriladi', async () => {
    const user = userEvent.setup();
    api.saveAnswer.mockRejectedValueOnce({ isAxiosError: true }).mockResolvedValue({});
    renderExam();
    await user.click(screen.getByRole('radio', { name: 'A javob' }));
    const banner = await screen.findByRole('alert');
    expect(banner).toHaveTextContent('Ulanish muammosi');
    expect(banner).toHaveTextContent('hali serverga saqlanmadi');
    expect(JSON.parse(sessionStorage.getItem('bm:attempt:pending:77'))).toEqual({ 1: [11] });
    expect(screen.getByRole('radio', { name: 'A javob' })).toBeChecked(); // optimistik: tanlov yo'qolmaydi
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => expect(screen.queryByText('Ulanish muammosi')).not.toBeInTheDocument());
    expect(api.saveAnswer).toHaveBeenCalledTimes(2);
    expect(sessionStorage.getItem('bm:attempt:pending:77')).toBeNull();
  });
});

describe('ExamSession: navigatsiya, navigator, belgi', () => {
  it('Oldingi/Keyingi, fokus savol sarlavhasiga o‘tadi; chegarada tugma o‘chiq', async () => {
    const user = userEvent.setup();
    renderExam();
    expect(screen.getByRole('button', { name: 'Oldingi' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Keyingi' }));
    expect(screen.getByRole('heading', { name: 'Savol 2 / 4' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Oldingi' }));
    expect(screen.getByRole('heading', { name: 'Savol 1 / 4' })).toHaveFocus();
  });

  it('klaviatura: ArrowRight/ArrowLeft savol almashtiradi; radio ichida strelka savolni almashtirmaydi', async () => {
    const user = userEvent.setup();
    renderExam();
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    expect(screen.getByRole('heading', { name: 'Savol 2 / 4' })).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
    expect(screen.getByRole('heading', { name: 'Savol 1 / 4' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'A javob' }));
    screen.getByRole('radio', { name: 'A javob' }).focus();
    fireEvent.keyDown(screen.getByRole('radio', { name: 'A javob' }), { key: 'ArrowRight' });
    expect(screen.getByRole('heading', { name: 'Savol 1 / 4' })).toBeInTheDocument();
    // Ctrl bilan emas
    fireEvent.keyDown(document.body, { key: 'ArrowRight', ctrlKey: true });
    expect(screen.getByRole('heading', { name: 'Savol 1 / 4' })).toBeInTheDocument();
  });

  it('navigator: holatlar (javob berilgan/javobsiz/joriy), katakka bosib o‘tish', async () => {
    const user = userEvent.setup();
    renderExam();
    const nav = screen.getByRole('list', { name: 'Savollar' });
    expect(within(nav).getByRole('button', { name: 'Savol 1: javobsiz' })).toHaveAttribute('aria-current', 'step');
    await user.click(screen.getByRole('radio', { name: 'A javob' }));
    expect(within(nav).getByRole('button', { name: 'Savol 1: javob berilgan' })).toBeInTheDocument();
    await user.click(within(nav).getByRole('button', { name: 'Savol 3: javobsiz' }));
    expect(screen.getByRole('heading', { name: 'Savol 3 / 4' })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Savol 3: javobsiz' })).toHaveAttribute('aria-current', 'step');
  });

  it('"Keyinroq ko‘raman" belgisi: o‘zgartirish, navigatorda ko‘rinadi, yangilashda tiklanadi', async () => {
    const user = userEvent.setup();
    const { unmount } = renderExam();
    await user.click(screen.getByRole('button', { name: "Keyinroq ko'raman" }));
    expect(screen.getByRole('button', { name: 'Belgi olib tashlash' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Savol 1: javobsiz, keyinroq/ })).toBeInTheDocument();
    expect(screen.getByText('Belgilangan: 1 ta', { exact: false })).toBeInTheDocument();
    unmount();
    renderExam();
    expect(screen.getByRole('button', { name: /Savol 1: javobsiz, keyinroq/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Belgi olib tashlash' }));
    expect(screen.getByRole('button', { name: 'Savol 1: javobsiz' })).toBeInTheDocument();
  });

  it('navigator katta ro‘yxatda bitta Tab to‘xtash joyi (roving tabindex), strelkalar fokusni yuritadi', async () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ ...QUESTIONS[0], id: 100 + i, text: `Savol matni ${i}`, choices: QUESTIONS[0].choices.map((c) => ({ ...c, id: c.id + i * 10 })) }));
    renderExam(startData({ questions: many }));
    const nav = screen.getByRole('list', { name: 'Savollar' });
    const cells = within(nav).getAllByRole('button');
    expect(cells).toHaveLength(30);
    expect(cells.filter((c) => c.tabIndex === 0)).toHaveLength(1);
    cells[0].focus();
    fireEvent.keyDown(cells[0], { key: 'ArrowRight' });
    await waitFor(() => expect(cells[1]).toHaveFocus());
    fireEvent.keyDown(cells[1], { key: 'End' });
    await waitFor(() => expect(cells[29]).toHaveFocus());
    fireEvent.keyDown(cells[29], { key: 'Home' });
    await waitFor(() => expect(cells[0]).toHaveFocus());
    // navigator ichidagi strelka savolni almashtirmaydi
    expect(screen.getByRole('heading', { name: 'Savol 1 / 30' })).toBeInTheDocument();
  });

  it('100 savolli test: faqat joriy savol render qilinadi', () => {
    const many = Array.from({ length: 100 }, (_, i) => ({ ...QUESTIONS[0], id: 100 + i, text: `Savol matni ${i}`, choices: QUESTIONS[0].choices.map((c) => ({ ...c, id: c.id + i * 10 })) }));
    renderExam(startData({ questions: many }));
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getAllByText('Javobsiz: 100 ta').length).toBeGreaterThanOrEqual(1);
  });
});

describe('ExamSession: davom ettirish (resume)', () => {
  it('saved_answers tiklanadi, birinchi javobsiz savol ochiladi, "Davom ettirilmoqda" xabari, qolgan vaqt', () => {
    renderExam(startData({ resumed: true, remaining: 754, saved: { 1: [12], 2: [21, 22] } }));
    expect(screen.getByRole('heading', { name: 'Savol 3 / 4' })).toBeInTheDocument();
    expect(screen.getByText('Davom ettirilmoqda.')).toBeInTheDocument();
    const t = screen.getByRole('timer', { name: 'Qolgan vaqt' }).textContent;
    expect(['12:34', '12:33']).toContain(t);
    expect(screen.getAllByText('Javobsiz: 2 ta').length).toBeGreaterThanOrEqual(1);
    const nav = screen.getByRole('list', { name: 'Savollar' });
    expect(within(nav).getByRole('button', { name: 'Savol 1: javob berilgan' })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Savol 2: javob berilgan' })).toBeInTheDocument();
  });

  it('saved_answers radio holatida ko‘rinadi', async () => {
    const user = userEvent.setup();
    renderExam(startData({ resumed: true, saved: { 1: [12] } }));
    await user.click(screen.getByRole('button', { name: 'Savol 1: javob berilgan' }));
    expect(screen.getByRole('radio', { name: 'B javob' })).toBeChecked();
  });

  it('mahalliy saqlanmagan javob (yangilashdan oldin yetib bormagan) serverga qayta yuboriladi', async () => {
    sessionStorage.setItem('bm:attempt:pending:77', JSON.stringify({ 1: [13] }));
    renderExam(startData({ resumed: true, saved: { 1: [11] } }));
    await waitFor(() => expect(api.saveAnswer).toHaveBeenCalledWith(5, 1, [13], expect.anything()));
    await waitFor(() => expect(sessionStorage.getItem('bm:attempt:pending:77')).toBeNull());
  });
});

describe('ExamSession: yakunlash', () => {
  it('tasdiq oynasi javobsiz sonini ko‘rsatadi; bekor qilsa topshirilmaydi', async () => {
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('radio', { name: 'A javob' }));
    await user.click(screen.getByRole('button', { name: /^Yakunlash/ }));
    const dlg = screen.getByRole('dialog', { name: 'Testni yakunlash' });
    expect(dlg).toHaveTextContent('3 ta savolga javob berilmagan.');
    expect(dlg).toHaveTextContent("o'zgartirib bo'lmaydi");
    await user.click(within(dlg).getByRole('button', { name: 'Testga qaytish' }));
    expect(api.submitTest).not.toHaveBeenCalled();
  });

  it('tasdiqlansa: flush, submit (tana: barcha javoblar), natija sahifasiga o‘tadi, mahalliy izlar tozalanadi', async () => {
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('radio', { name: 'B javob' }));
    await user.click(screen.getByRole('button', { name: /^Yakunlash/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ha, yakunlash' }));
    expect(await screen.findByTestId('results-page')).toHaveTextContent('/student/results/77');
    expect(api.submitTest).toHaveBeenCalledTimes(1);
    expect(api.submitTest).toHaveBeenCalledWith(5, { answers: [{ question_id: 1, selected_choices: [12] }] });
    expect(JSON.parse(screen.getByTestId('state').textContent).result).toMatchObject({ id: 77, score: 2 });
    expect(getActiveAttempt(5)).toBeNull();
  });

  it('double-click himoyasi: tez ketma-ket bosilsa ham bitta submit', async () => {
    const d = deferred();
    api.submitTest.mockReturnValue(d.promise);
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('button', { name: /^Yakunlash/ }));
    const confirm = within(screen.getByRole('dialog')).getByRole('button', { name: 'Ha, yakunlash' });
    await user.dblClick(confirm);
    await waitFor(() => expect(api.submitTest).toHaveBeenCalledTimes(1));
    d.resolve({ id: 77, test: 5, score: 0, max_score: 7, percentage: 0 });
    await screen.findByTestId('results-page');
    expect(api.submitTest).toHaveBeenCalledTimes(1);
  });

  it('topshirish xatosi (tarmoq): modalda xabar, ma‘lumot yo‘qolmaydi, qayta urinish mumkin', async () => {
    api.submitTest.mockRejectedValueOnce({ isAxiosError: true });
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('radio', { name: 'A javob' }));
    await user.click(screen.getByRole('button', { name: /^Yakunlash/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ha, yakunlash' }));
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent("Serverga ulanib bo'lmadi");
    expect(screen.queryByTestId('results-page')).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'A javob' })).toBeChecked();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ha, yakunlash' }));
    expect(await screen.findByTestId('results-page')).toBeInTheDocument();
    expect(api.submitTest).toHaveBeenCalledTimes(2);
  });

  it('already_submitted -> natija sahifasiga (holatsiz), test_not_active -> izoh bilan', async () => {
    api.submitTest.mockRejectedValueOnce(apiError(400, { detail: 'Test allaqachon topshirilgan.', code: 'already_submitted' }));
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('button', { name: /^Yakunlash/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ha, yakunlash' }));
    expect(await screen.findByTestId('results-page')).toBeInTheDocument();
    expect(JSON.parse(screen.getByTestId('state').textContent).result).toBeNull();
  });

  it('test_not_active (o‘qituvchi yakunlagan) -> natija sahifasi va izoh', async () => {
    api.submitTest.mockRejectedValueOnce(apiError(409, { detail: 'Test yakunlangan', code: 'test_not_active' }));
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('button', { name: /^Yakunlash/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ha, yakunlash' }));
    await screen.findByTestId('results-page');
    expect(JSON.parse(screen.getByTestId('state').textContent).notice).toMatch(/yakunlandi/);
  });
});

describe('ExamSession: vaqt tugashi', () => {
  it('vaqt tugasa kiritish bloklanadi va avto-topshiriladi — BIR marta; yarim javoblar tana bilan ketadi', async () => {
    const user = userEvent.setup();
    renderExam(startData({ remaining: 1.2 }));
    await user.click(screen.getByRole('radio', { name: 'C javob' }));
    expect(await screen.findByRole('alertdialog', {}, { timeout: 4000 })).toHaveTextContent('Vaqt tugadi');
    expect(await screen.findByTestId('results-page', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(api.submitTest).toHaveBeenCalledTimes(1);
    expect(api.submitTest).toHaveBeenCalledWith(5, { answers: [{ question_id: 1, selected_choices: [13] }] });
  });

  it('vaqt tugagan (resume, qolgan 0): darhol avto-topshirish, javobsiz ham bo‘lsa tanasiz/bo‘sh answers', async () => {
    renderExam(startData({ remaining: 0 }));
    expect(await screen.findByTestId('results-page', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(api.submitTest).toHaveBeenCalledTimes(1);
    expect(api.submitTest).toHaveBeenCalledWith(5, { answers: [] });
  });

  it('avto-topshirish tarmoq xatosida qayta uriniladi (backoff) va xato ko‘rsatiladi', async () => {
    api.submitTest.mockRejectedValueOnce({ isAxiosError: true }).mockResolvedValue({ id: 77, test: 5, score: 1, max_score: 7, percentage: 14 });
    renderExam(startData({ remaining: 0 }));
    const dlg = await screen.findByRole('alertdialog', {}, { timeout: 4000 });
    expect(await within(dlg).findByText("Serverga ulanib bo'lmadi. Internet aloqasini tekshiring.")).toBeInTheDocument();
    expect(within(dlg).getByRole('button', { name: 'Hozir qayta urinish' })).toBeInTheDocument();
    expect(await screen.findByTestId('results-page', {}, { timeout: 6000 })).toBeInTheDocument();
    expect(api.submitTest).toHaveBeenCalledTimes(2);
  });

  it('"Hozir qayta urinish" tugmasi kutmasdan yuboradi', async () => {
    api.submitTest.mockRejectedValueOnce({ isAxiosError: true }).mockResolvedValue({ id: 77, test: 5, score: 1, max_score: 7, percentage: 14 });
    const user = userEvent.setup();
    renderExam(startData({ remaining: 0 }));
    const dlg = await screen.findByRole('alertdialog', {}, { timeout: 4000 });
    await user.click(await within(dlg).findByRole('button', { name: 'Hozir qayta urinish' }));
    expect(await screen.findByTestId('results-page', {}, { timeout: 4000 })).toBeInTheDocument();
  });

  it('save-answer 400 time_expired (server vaqti tugagan) -> avto-topshirish oqimi', async () => {
    api.saveAnswer.mockRejectedValueOnce(apiError(400, { detail: 'Test vaqti tugagan.', code: 'time_expired' }));
    const d = deferred();
    api.submitTest.mockReturnValue(d.promise);
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('radio', { name: 'A javob' }));
    expect(await screen.findByRole('alertdialog', {}, { timeout: 4000 })).toHaveTextContent('Vaqt tugadi');
    d.resolve({ id: 77, test: 5, score: 0, max_score: 7, percentage: 0 });
    await screen.findByTestId('results-page', {}, { timeout: 4000 });
    expect(api.submitTest).toHaveBeenCalledTimes(1);
  });

  it('save-answer 409 test_not_active -> natija sahifasi (izoh bilan), submit chaqirilmaydi', async () => {
    api.saveAnswer.mockRejectedValueOnce(apiError(409, { detail: 'Test yakunlangan', code: 'test_not_active' }));
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('radio', { name: 'A javob' }));
    await screen.findByTestId('results-page');
    expect(JSON.parse(screen.getByTestId('state').textContent).notice).toMatch(/yakunlandi/);
    expect(api.submitTest).not.toHaveBeenCalled();
  });

  it('save-answer 400 already_submitted -> natija sahifasi', async () => {
    api.saveAnswer.mockRejectedValueOnce(apiError(400, { detail: 'Urinish allaqachon topshirilgan.', code: 'already_submitted' }));
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('radio', { name: 'A javob' }));
    await screen.findByTestId('results-page');
    expect(api.submitTest).not.toHaveBeenCalled();
  });

  it('taymer chegaralarida yashirin polite hudud yangilanadi (har soniyada emas)', () => {
    renderExam(startData({ remaining: 250 }));
    const timer = screen.getByRole('timer', { name: 'Qolgan vaqt' }).closest('.exam-timer');
    expect(timer.className).toContain('exam-timer--warning');
    expect(within(timer).getByRole('status')).toHaveTextContent('5 daqiqadan kam qoldi');
    expect(timer.querySelector('[role=timer]')).not.toHaveAttribute('aria-live');
  });

  it('1 daqiqadan kam: "danger" holati ikonka+matn bilan', () => {
    renderExam(startData({ remaining: 45 }));
    const timer = screen.getByRole('timer', { name: 'Qolgan vaqt' }).closest('.exam-timer');
    expect(timer.className).toContain('exam-timer--danger');
    expect(timer).toHaveTextContent('1 daqiqadan kam qoldi!');
  });
});

describe('ExamSession: tab almashtirish', () => {
  let visibility;
  let focus;
  beforeEach(() => {
    visibility = 'visible';
    focus = true;
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
    vi.spyOn(document, 'hasFocus').mockImplementation(() => focus);
  });
  const leave = () => {
    act(() => {
      visibility = 'hidden';
      focus = false;
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('blur'));
    });
  };

  it('boshida ogohlantirish banneri; chiqishda serverga BITTA so‘rov va sanoq ko‘rsatiladi', async () => {
    renderExam();
    expect(screen.getByText(/boshqa oynaga yoki ilovaga o'tish qayd etiladi/i)).toBeInTheDocument();
    leave();
    await waitFor(() => expect(api.registerTabSwitch).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Boshqa oynaga o'tish qayd etildi/)).toHaveTextContent('1 marta');
  });

  it('tarmoq xatosi jim yutiladi (xato oynasi yo‘q), sanoq mahalliy ko‘rinadi', async () => {
    api.registerTabSwitch.mockRejectedValue({ isAxiosError: true });
    renderExam();
    leave();
    await waitFor(() => expect(api.registerTabSwitch).toHaveBeenCalled());
    expect(screen.getByText(/Boshqa oynaga o'tish qayd etildi/)).toBeInTheDocument();
    expect(screen.queryByText('Ulanish muammosi')).not.toBeInTheDocument();
  });

  it('topshirilgandan keyin sanalmaydi', async () => {
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('button', { name: /^Yakunlash/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ha, yakunlash' }));
    await screen.findByTestId('results-page');
    leave();
    expect(api.registerTabSwitch).not.toHaveBeenCalled();
  });

  it('ichki Modal (rasm kattalashtirish) ochilishi blur sifatida sanalmaydi (sahifa fokusda)', async () => {
    const user = userEvent.setup();
    renderExam();
    for (let i = 0; i < 3; i += 1) await user.click(screen.getByRole('button', { name: 'Keyingi' }));
    await user.click(screen.getByRole('button', { name: 'Rasmni kattalashtirish' }));
    act(() => {
      window.dispatchEvent(new Event('blur')); // fokus modal ichiga ko'chganda ba'zi brauzerlar blur beradi, lekin hasFocus true
    });
    expect(api.registerTabSwitch).not.toHaveBeenCalled();
  });
});

describe('ExamSession: chiqishdan himoya', () => {
  it('beforeunload faol urinishda to‘siladi', () => {
    renderExam();
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
  });

  it('ichki havola bosilsa "Testdan chiqmoqchimisiz?" tasdig‘i; "Testda qolish" davom ettiradi', async () => {
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('link', { name: 'Testlar havolasi' }));
    const dlg = await screen.findByRole('dialog', { name: 'Testdan chiqmoqchimisiz?' });
    expect(dlg).toHaveTextContent('vaqt ketaveradi');
    await user.click(within(dlg).getByRole('button', { name: 'Testda qolish' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Savol 1 / 4' })).toBeInTheDocument();
  });

  it('topshirilgandan keyin beforeunload to‘silmaydi', async () => {
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('button', { name: /^Yakunlash/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ha, yakunlash' }));
    await screen.findByTestId('results-page');
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
  });
});

describe('ExamSession: a11y', () => {
  it('axe: asosiy ko‘rinish, tasdiq oynasi', async () => {
    const user = userEvent.setup();
    const { container } = renderExam();
    let v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
    await user.click(screen.getByRole('button', { name: /^Yakunlash/ }));
    v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });

  it('axe: vaqt tugadi oynasi', async () => {
    api.submitTest.mockReturnValue(new Promise(() => {}));
    renderExam(startData({ remaining: 0 }));
    await screen.findByRole('alertdialog', {}, { timeout: 4000 });
    const v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });

  it('axe: ulanish muammosi banneri bilan', async () => {
    const user = userEvent.setup();
    api.saveAnswer.mockRejectedValue({ isAxiosError: true });
    renderExam();
    await user.click(screen.getByRole('radio', { name: 'A javob' }));
    await screen.findByText('Ulanish muammosi');
    const v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
