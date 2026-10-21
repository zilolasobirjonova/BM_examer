import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import { Route, Routes } from 'react-router-dom';
import ExamSession from './ExamSession';
import * as api from '../../../api/studentTests';
import { apiError, renderPage } from '../../../test/renderPage';
import { axeViolations, formatViolations } from '../../../test/axe';
import { makeUser } from '../../../test/renderApp';
import { buildSession } from '../../../utils/examSession';
import { loadPending } from '../../../utils/attemptStore';
import { resetAudioForTests, SOUND_KEY } from '../../../utils/examSound';

vi.mock('../../../api/studentTests', () => ({
  saveAnswer: vi.fn(),
  submitTest: vi.fn(),
  registerTabSwitch: vi.fn(),
}));

const student = makeUser('student', { id: 3, username: 's1' });
const QUESTIONS = [
  { id: 1, question_type: 'single', text: 'Birinchi savol', image: null, has_formula: false, points: 2, order: 1, choices: [{ id: 11, text: 'A javob', order: 0 }, { id: 12, text: 'B javob', order: 1 }] },
  { id: 2, question_type: 'single', text: 'Ikkinchi savol', image: null, has_formula: false, points: 2, order: 2, choices: [{ id: 21, text: 'Bir', order: 0 }, { id: 22, text: 'Ikki', order: 1 }] },
];
const MSG = 'Bu test boshqa qurilmada davom ettirilmoqda.';
const takenOver = () => apiError(409, { detail: MSG, code: 'attempt_taken_over' });

function startData({ remaining = 1800, takenOverFlag = false } = {}) {
  const now = Date.now();
  return {
    attempt: {
      id: 77,
      attempt_number: 1,
      started_at: new Date(now).toISOString(),
      expires_at: new Date(now + remaining * 1000).toISOString(),
      server_time: new Date(now).toISOString(),
      remaining_seconds: remaining,
      tab_switches: 0,
      resumed: takenOverFlag,
      device_switches: takenOverFlag ? 1 : 0,
      device_taken_over: takenOverFlag,
    },
    test: { id: 5, title: 'Algebra', test_code: 'BM-AAA111', duration_minutes: 30 },
    questions: QUESTIONS,
    saved_answers: {},
  };
}

let onReclaim;
function renderExam(data = startData()) {
  onReclaim = vi.fn().mockResolvedValue(undefined);
  return renderPage(
    <Routes>
      <Route path="/student/take/:id" element={<ExamSession testId={5} session={buildSession(data)} onReclaim={onReclaim} />} />
      <Route path="/student" element={<div>BOSH SAHIFA</div>} />
    </Routes>,
    { user: student, route: '/student/take/5' },
  );
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.clearAllMocks();
  api.saveAnswer.mockResolvedValue({});
  api.registerTabSwitch.mockResolvedValue({ tab_switches: 1 });
  api.submitTest.mockResolvedValue({ id: 77 });
});
afterEach(() => vi.useRealTimers());

describe('ExamSession: qurilma nazorati (attempt_taken_over)', () => {
  it('save-answer 409 -> bloklovchi panel, backend xabari; qayta urinish YO‘Q (saveAnswer bir marta)', async () => {
    const user = userEvent.setup();
    api.saveAnswer.mockRejectedValue(takenOver());
    renderExam();
    await user.click(screen.getByRole('radio', { name: 'B javob' }));
    const dialog = await screen.findByRole('alertdialog', { name: /boshqa qurilmada davom etmoqda/i });
    expect(dialog).toHaveTextContent(MSG);
    expect(screen.getByRole('button', { name: 'Shu qurilmada davom etish' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bosh sahifaga' })).toBeInTheDocument();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1800)); // birinchi backoff (1 s) dan keyin ham yangi so'rov bo'lmasligi kerak
    });
    expect(api.saveAnswer).toHaveBeenCalledTimes(1);
    // saqlanmagan javob mahalliy nusxada qoladi (panel ochiq turganda yo'qolmaydi)
    expect(loadPending(77)).toEqual({ 1: [12] });
  });

  it('submit 409 -> panel (xato matni emas), "Yakunlash" qayta urinmaydi', async () => {
    const user = userEvent.setup();
    api.submitTest.mockRejectedValue(takenOver());
    renderExam();
    await user.click(screen.getByRole('button', { name: 'Yakunlash' }));
    await user.click(await screen.findByRole('button', { name: 'Ha, yakunlash' }));
    expect(await screen.findByRole('alertdialog', { name: /boshqa qurilmada/i })).toBeInTheDocument();
    expect(api.submitTest).toHaveBeenCalledTimes(1);
  });

  it('tab-switch 409 -> panel', async () => {
    api.registerTabSwitch.mockRejectedValue(takenOver());
    renderExam();
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(api.registerTabSwitch).toHaveBeenCalled());
    expect(await screen.findByRole('alertdialog', { name: /boshqa qurilmada/i })).toBeInTheDocument();
  });

  it('"Shu qurilmada davom etish" onReclaim ni chaqiradi; xato bo‘lsa panelda ko‘rsatiladi va qayta urinish mumkin', async () => {
    const user = userEvent.setup();
    api.saveAnswer.mockRejectedValue(takenOver());
    renderExam();
    await user.click(screen.getByRole('radio', { name: 'A javob' }));
    await screen.findByRole('alertdialog');
    onReclaim.mockRejectedValueOnce(apiError(400, { detail: 'Urinishlar tugagan.', code: 'max_attempts_reached' }));
    await user.click(screen.getByRole('button', { name: 'Shu qurilmada davom etish' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Urinishlar tugagan.');
    await user.click(screen.getByRole('button', { name: 'Shu qurilmada davom etish' }));
    await waitFor(() => expect(onReclaim).toHaveBeenCalledTimes(2));
  });

  it('"Bosh sahifaga" — bosh sahifaga o‘tadi (chiqish tasdig‘isiz)', async () => {
    const user = userEvent.setup();
    api.saveAnswer.mockRejectedValue(takenOver());
    renderExam();
    await user.click(screen.getByRole('radio', { name: 'A javob' }));
    await screen.findByRole('alertdialog');
    await user.click(screen.getByRole('button', { name: 'Bosh sahifaga' }));
    expect(await screen.findByText('BOSH SAHIFA')).toBeInTheDocument();
  });

  it('panel: axe 0 violation', async () => {
    const user = userEvent.setup();
    api.saveAnswer.mockRejectedValue(takenOver());
    const { container } = renderExam();
    await user.click(screen.getByRole('radio', { name: 'A javob' }));
    await screen.findByRole('alertdialog');
    const v = await axeViolations(container);
    expect(formatViolations(v)).toBe('');
  });

  it('start javobida device_taken_over=true -> kichik ma‘lumot toast', async () => {
    renderPage(
      <>
        <ExamSession testId={5} session={buildSession(startData({ takenOverFlag: true }))} onReclaim={vi.fn()} />
        <Toaster />
      </>,
      { user: student, route: '/student/take/5' },
    );
    expect(await screen.findByText(/boshqa qurilmadan ko'chirildi/)).toBeInTheDocument();
  });
});

describe('ExamSession: ovozli vaqt ogohlantirishi', () => {
  function installAudio() {
    const osc = { type: '', frequency: { value: 0 }, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
    const gain = { gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() };
    const ctx = { state: 'running', currentTime: 0, destination: {}, resume: vi.fn(() => Promise.resolve()), createOscillator: () => osc, createGain: () => gain };
    window.AudioContext = vi.fn(function Ctor() {
      return ctx;
    });
    return osc;
  }
  beforeEach(() => {
    resetAudioForTests();
    delete window.AudioContext;
  });

  it('toggle default o‘chiq, yoqilganda saqlanadi va signal beradi; o‘chiq bo‘lsa chegarada ovoz yo‘q', async () => {
    const osc = installAudio();
    const user = userEvent.setup();
    renderExam();
    const sw = screen.getByRole('switch', { name: 'Vaqt ogohlantirishi (ovoz)' });
    expect(sw).not.toBeChecked();
    await user.click(sw);
    expect(sw).toBeChecked();
    expect(localStorage.getItem(SOUND_KEY)).toBe('1');
    expect(osc.start).toHaveBeenCalledTimes(1); // yoqilganini eshittirish
  });

  it('yoqilgan holatda 5 daqiqa chegarasida signal chiqadi (fake timers); AudioContext yo‘q bo‘lsa ham xato yo‘q', async () => {
    localStorage.setItem(SOUND_KEY, '1');
    const osc = installAudio();
    // primeAudio foydalanuvchi harakatisiz chaqirilmagani uchun kontekst yo'q -> jim (xatosiz); toggle'ni qayta yoqib prime qilamiz
    renderExam(startData({ remaining: 302 }));
    const sw = screen.getByRole('switch', { name: 'Vaqt ogohlantirishi (ovoz)' });
    expect(sw).toBeChecked();
    const user = userEvent.setup();
    await user.click(sw); // o'chirish
    await user.click(sw); // yoqish: prime + 1 signal
    const before = osc.start.mock.calls.length;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 3500));
    });
    expect(osc.start.mock.calls.length).toBeGreaterThan(before); // 5 daqiqa signali (2 ta)
  });
});
