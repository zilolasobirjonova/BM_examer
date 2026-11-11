import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import ExamSession from './ExamSession';
import * as api from '../../../api/studentTests';
import { axeViolations, formatViolations } from '../../../test/axe';
import { mockFullscreen } from '../../../test/fullscreenMock';
import { makeUser } from '../../../test/renderApp';
import { apiError, renderPage } from '../../../test/renderPage';
import { setActiveAttempt } from '../../../utils/attemptStore';
import { buildSession } from '../../../utils/examSession';

// Bosqich 12b: oynadan chiqish -> POST /tab-switch/ -> ogohlantirish modali / server avto-yakunlashi.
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

function startData({ requireFullscreen = true, leaveLimit = 2, tabSwitches = 0 } = {}) {
  const now = Date.now();
  return {
    attempt: {
      id: 77,
      attempt_number: 1,
      started_at: new Date(now).toISOString(),
      expires_at: new Date(now + 1800 * 1000).toISOString(),
      server_time: new Date(now).toISOString(),
      remaining_seconds: 1800,
      tab_switches: tabSwitches,
      leave_limit: leaveLimit,
      resumed: false,
    },
    test: { id: 5, title: 'Algebra', test_code: 'BM-AAA111', duration_minutes: 30, require_fullscreen: requireFullscreen },
    questions: QUESTIONS,
    saved_answers: {},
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
      <Toaster />
      <Routes>
        <Route path="/student/take/:id" element={<ExamSession testId={5} session={buildSession(data)} />} />
        <Route path="/student/results/:attemptId" element={<Probe />} />
      </Routes>
    </>,
    { user: student, route: '/student/take/5' },
  );
}

const RESULT = { id: 77, test: 5, test_title: 'Algebra', score: 2, max_score: 4, percentage: 50, show_results: 'score_only', answers_locked: false, submit_reason: 'leave_limit' };
const WARNING = { tab_switches: 1, limit: 2, remaining: 1, auto_submitted: false };
const ENDED = { detail: 'Urinish avtomatik yakunlandi.', tab_switches: 2, limit: 2, remaining: 0, auto_submitted: true, result: RESULT };

let visibility;
let focus;
let fsm;
let nowSpy;
let clock;
const leave = () =>
  act(() => {
    visibility = 'hidden';
    focus = false;
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('blur'));
  });
const comeBack = () =>
  act(() => {
    visibility = 'visible';
    focus = true;
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
  });
const later = (ms) => {
  clock += ms;
  nowSpy.mockReturnValue(clock);
};

beforeEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
  visibility = 'visible';
  focus = true;
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  vi.spyOn(document, 'hasFocus').mockImplementation(() => focus);
  clock = Date.now();
  nowSpy = vi.spyOn(Date, 'now').mockReturnValue(clock);
  api.saveAnswer.mockResolvedValue({});
  api.registerTabSwitch.mockResolvedValue(WARNING);
  api.submitTest.mockResolvedValue(RESULT);
});
afterEach(() => {
  fsm?.restore();
  fsm = undefined;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('ExamSession: 1-chiqish (limitga yetmagan) — ogohlantirish modali', () => {
  it('bloklovchi alertdialog: nima bo‘ldi + necha marta qoldi; fokus "Davom etish" da; chip "Chiqishlar: 1/2"', async () => {
    renderExam();
    expect(screen.getByText(/Chiqishlar:/).closest('.leave-chip')).toHaveTextContent('0/2');
    leave();
    const dlg = await screen.findByRole('alertdialog');
    expect(dlg).toHaveAccessibleName('Siz imtihon oynasidan chiqdingiz');
    expect(dlg).toHaveAttribute('aria-modal', 'true');
    expect(dlg).toHaveTextContent('Yana 1 marta chiqsangiz, test avtomatik yakunlanadi');
    expect(dlg).toHaveTextContent("vaqt to'xtamagan");
    await waitFor(() => expect(within(dlg).getByRole('button', { name: 'Davom etish' })).toHaveFocus());
    expect(api.registerTabSwitch).toHaveBeenCalledTimes(1);
    expect(api.registerTabSwitch).toHaveBeenCalledWith(5);
    expect(screen.getByText(/Chiqishlar:/).closest('.leave-chip')).toHaveTextContent('1/2');
    // orqa fon inert (ekran o'quvchi/klaviatura savollarga o'ta olmaydi)
    expect(document.querySelector('.take__body')).toHaveAttribute('inert');
  });

  it('"Davom etish" modalni yopadi; test va taymer davom etadi; fokus qaytadi', async () => {
    const user = userEvent.setup();
    renderExam();
    const radio = screen.getByRole('radio', { name: 'A javob' });
    radio.focus();
    leave();
    await screen.findByRole('alertdialog');
    await user.click(screen.getByRole('button', { name: 'Davom etish' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByRole('timer', { name: 'Qolgan vaqt' })).toBeInTheDocument();
    expect(document.querySelector('.take__body')).not.toHaveAttribute('inert');
    expect(radio).toHaveFocus();
    await user.click(screen.getByRole('radio', { name: 'B javob' }));
    expect(api.saveAnswer).toHaveBeenCalled(); // javob saqlash ishlayveradi
  });

  it('modal axe: 0 violation', async () => {
    renderExam();
    leave();
    await screen.findByRole('alertdialog');
    const violations = await axeViolations(document.body);
    expect(formatViolations(violations)).toBe('');
  });

  it('eski server (remaining yo‘q): modal chiqmaydi, faqat banner/sanoq', async () => {
    api.registerTabSwitch.mockResolvedValue({ tab_switches: 1 });
    renderExam(startData({ leaveLimit: null }));
    leave();
    await waitFor(() => expect(api.registerTabSwitch).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Boshqa oynaga o'tish qayd etildi/)).toHaveTextContent('1 marta');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByText(/Chiqishlar:/)).toBeNull();
  });

  it('limit ma’lum bo‘lsa banner sanoqni takrorlamaydi (bitta joyda: chip)', async () => {
    renderExam();
    leave();
    await screen.findByRole('alertdialog');
    expect(screen.getByText(/Boshqa oynaga o'tish qayd etildi/, { selector: '.exam-banner__text', ignore: 'script' })).toHaveTextContent('limitga (2 marta) yetsangiz');
    expect(screen.getByText(/Boshqa oynaga o'tish qayd etildi/, { selector: '.exam-banner__text', ignore: 'script' })).not.toHaveTextContent('1 marta');
  });
});

describe('ExamSession: 2-chiqish — server avto-yakunlaydi', () => {
  it('blokli "Test avtomatik yakunlandi" oynasi, qisqa ball/foiz; "Natijani ko‘rish" natija sahifasiga (submit bilan bir xil yo‘l)', async () => {
    const user = userEvent.setup();
    renderExam();
    leave();
    await screen.findByRole('alertdialog');
    await user.click(screen.getByRole('button', { name: 'Davom etish' }));
    comeBack();
    later(5000);
    api.registerTabSwitch.mockResolvedValue(ENDED);
    leave();
    const dlg = await screen.findByRole('alertdialog', { name: 'Test avtomatik yakunlandi' });
    expect(dlg).toHaveTextContent('2/2');
    expect(dlg).toHaveTextContent('2 / 4 ball');
    expect(dlg).toHaveTextContent('50%');
    expect(screen.getByRole('button', { name: "Natijani ko'rish" })).toHaveFocus();
    expect(screen.getByText(/Chiqishlar:/).closest('.leave-chip')).toHaveTextContent('2/2');
    expect(api.submitTest).not.toHaveBeenCalled(); // ikkinchi submit YO'Q (server yakunlagan)
    expect(await axeViolations(document.body)).toEqual([]);
    await user.click(screen.getByRole('button', { name: "Natijani ko'rish" }));
    expect(await screen.findByTestId('results-page')).toHaveTextContent('/student/results/77');
    const state = JSON.parse(screen.getByTestId('state').textContent);
    expect(state.result).toMatchObject({ id: 77, submit_reason: 'leave_limit', percentage: 50 });
  });

  it('avto-yakunlangach: javob tanlash/autosave/avto-submit/keyingi tab-switch YO‘Q; modal yopilmaydi', async () => {
    const user = userEvent.setup();
    api.registerTabSwitch.mockResolvedValue(ENDED);
    renderExam();
    leave();
    await screen.findByRole('alertdialog', { name: 'Test avtomatik yakunlandi' });
    expect(document.querySelector('.take__body')).toHaveAttribute('inert');
    comeBack();
    later(10000);
    leave();
    await new Promise((r) => setTimeout(r, 30));
    expect(api.registerTabSwitch).toHaveBeenCalledTimes(1);
    expect(api.saveAnswer).not.toHaveBeenCalled();
    expect(api.submitTest).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('alertdialog', { name: 'Test avtomatik yakunlandi' })).toBeInTheDocument();
  });

  it('to‘liq ekrandan chiqiladi (qaytishni talab qilmaydi): fullscreen overlay chiqmaydi', async () => {
    fsm = mockFullscreen({ startActive: true });
    api.registerTabSwitch.mockResolvedValue(ENDED);
    renderExam(startData({ requireFullscreen: true }));
    leave();
    await screen.findByRole('alertdialog', { name: 'Test avtomatik yakunlandi' });
    await waitFor(() => expect(fsm.exit).toHaveBeenCalled());
    expect(screen.queryByRole('alertdialog', { name: /to'liq ekran/i })).toBeNull();
    expect(api.registerTabSwitch).toHaveBeenCalledTimes(1); // o'zimiz chiqargan fullscreen hisoblanmaydi
  });

  it('natija (result) kelmasa ham tugma ishlaydi (server natijasi natija sahifasida yuklanadi)', async () => {
    const user = userEvent.setup();
    api.registerTabSwitch.mockResolvedValue({ ...ENDED, result: undefined });
    renderExam();
    leave();
    const dlg = await screen.findByRole('alertdialog', { name: 'Test avtomatik yakunlandi' });
    expect(dlg).not.toHaveTextContent('ball');
    await user.click(within(dlg).getByRole('button', { name: "Natijani ko'rish" }));
    expect(await screen.findByTestId('results-page')).toBeInTheDocument();
  });
});

describe('ExamSession: bitta chiqish = bitta hisob (debounce)', () => {
  it('blur + visibilitychange + qayta blur 1.5 s ichida = BITTA so‘rov', async () => {
    renderExam();
    leave();
    await screen.findByRole('alertdialog');
    comeBack();
    later(400);
    leave();
    await new Promise((r) => setTimeout(r, 30));
    expect(api.registerTabSwitch).toHaveBeenCalledTimes(1);
  });

  it('to‘liq ekrandan chiqish + blur bir vaqtda (tab almashtirish) = BITTA so‘rov', async () => {
    fsm = mockFullscreen({ startActive: true });
    renderExam(startData({ requireFullscreen: true }));
    leave();
    act(() => fsm.leave());
    await waitFor(() => expect(api.registerTabSwitch).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(api.registerTabSwitch).toHaveBeenCalledTimes(1);
  });

  it('mustaqil ikkinchi chiqish (>1.5 s keyin) alohida hisob: ikki so‘rov, ketma-ket (parallel emas)', async () => {
    let inflight = 0;
    let maxInflight = 0;
    api.registerTabSwitch.mockImplementation(async () => {
      inflight += 1;
      maxInflight = Math.max(maxInflight, inflight);
      await new Promise((r) => setTimeout(r, 10));
      inflight -= 1;
      return WARNING;
    });
    const user = userEvent.setup();
    renderExam();
    leave();
    await screen.findByRole('alertdialog');
    await user.click(screen.getByRole('button', { name: 'Davom etish' }));
    comeBack();
    later(3000);
    leave();
    await waitFor(() => expect(api.registerTabSwitch).toHaveBeenCalledTimes(2));
    expect(maxInflight).toBe(1);
  });
});

describe('ExamSession: sahifa yangilanishi (F5) chiqish hisoblanmaydi', () => {
  it('beforeunload/pagehide dan keyingi blur + to‘liq ekrandan chiqish: so‘rov YO‘Q', async () => {
    fsm = mockFullscreen({ startActive: true });
    renderExam(startData({ requireFullscreen: true }));
    act(() => {
      window.dispatchEvent(new Event('beforeunload'));
    });
    leave();
    act(() => fsm.leave());
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    await new Promise((r) => setTimeout(r, 30));
    expect(api.registerTabSwitch).not.toHaveBeenCalled();
  });

  it('mount paytida to‘liq ekran yo‘q: chiqish yuborilmaydi, "to‘liq ekranga qaytish" oynasi chiqadi', async () => {
    fsm = mockFullscreen({ startActive: false });
    renderExam(startData({ requireFullscreen: true }));
    await screen.findByRole('alertdialog');
    await new Promise((r) => setTimeout(r, 30));
    expect(api.registerTabSwitch).not.toHaveBeenCalled();
  });
});

describe('ExamSession: xatolar', () => {
  it('tarmoq xatosi: shu hodisa qayta uriniladi (eksponensial), keyin muvaffaqiyat; hodisa yo‘qolmaydi', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout'] });
    api.registerTabSwitch.mockRejectedValueOnce({ isAxiosError: true }).mockRejectedValueOnce({ isAxiosError: true }).mockResolvedValue(WARNING);
    renderExam();
    leave();
    await waitFor(() => expect(api.registerTabSwitch).toHaveBeenCalledTimes(1));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(api.registerTabSwitch).toHaveBeenCalledTimes(2);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(api.registerTabSwitch).toHaveBeenCalledTimes(3);
    expect(await screen.findByRole('alertdialog', { name: 'Siz imtihon oynasidan chiqdingiz' })).toBeInTheDocument();
  });

  it('tarmoq xatosi doim: 1 + 3 qayta urinish, keyin TO‘XTAYDI (loop yo‘q); hodisa mahalliy hisobdan olinadi va toast chiqadi', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout'] });
    api.registerTabSwitch.mockRejectedValue({ isAxiosError: true });
    renderExam();
    leave();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000 + 2000 + 4000 + 100);
    });
    expect(api.registerTabSwitch).toHaveBeenCalledTimes(4);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000);
    });
    expect(api.registerTabSwitch).toHaveBeenCalledTimes(4);
    expect(await screen.findByText(/serverga yetmadi/)).toBeInTheDocument();
    expect(screen.getByText(/Chiqishlar:/).closest('.leave-chip')).toHaveTextContent('0/2');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('boshqa (doimiy) xato (400): qayta urinish YO‘Q, toast, mahalliy hisoblanmaydi', async () => {
    api.registerTabSwitch.mockRejectedValue(apiError(400, { detail: "So'rov noto'g'ri.", code: 'bad_request' }));
    renderExam();
    leave();
    await waitFor(() => expect(api.registerTabSwitch).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("So'rov noto'g'ri.")).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 40));
    expect(api.registerTabSwitch).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Chiqishlar:/).closest('.leave-chip')).toHaveTextContent('0/2');
  });

  it('already_submitted -> natija sahifasiga yo‘naltiriladi (qayta urinish yo‘q)', async () => {
    api.registerTabSwitch.mockRejectedValue(apiError(400, { detail: 'Allaqachon topshirilgan.', code: 'already_submitted' }));
    renderExam();
    leave();
    expect(await screen.findByTestId('results-page')).toHaveTextContent('/student/results/77');
    expect(api.registerTabSwitch).toHaveBeenCalledTimes(1);
  });

  it('test_not_active -> natija sahifasi + "test yakunlandi" izohi', async () => {
    api.registerTabSwitch.mockRejectedValue(apiError(409, { detail: 'Test faol emas.', code: 'test_not_active' }));
    renderExam();
    leave();
    expect(await screen.findByTestId('results-page')).toBeInTheDocument();
    expect(screen.getByTestId('state')).toHaveTextContent('Test o');
  });

  it('attempt_taken_over -> mavjud bloklash paneli (10b)', async () => {
    api.registerTabSwitch.mockRejectedValue(apiError(409, { detail: 'Boshqa qurilmada davom etmoqda.', code: 'attempt_taken_over' }));
    renderExam();
    leave();
    expect(await screen.findByRole('alertdialog', { name: 'Test boshqa qurilmada davom etmoqda' })).toBeInTheDocument();
    expect(api.registerTabSwitch).toHaveBeenCalledTimes(1);
  });

  it('no_active_attempt -> xabar (jim emas), qayta urinish yo‘q', async () => {
    api.registerTabSwitch.mockRejectedValue(apiError(400, { detail: 'Faol urinish topilmadi.', code: 'no_active_attempt' }));
    renderExam();
    leave();
    expect(await screen.findByRole('alert')).toHaveTextContent('Faol urinish topilmadi.');
    expect(api.registerTabSwitch).toHaveBeenCalledTimes(1);
  });
});
