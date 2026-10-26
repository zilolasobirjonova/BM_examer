import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import ExamSession from './ExamSession';
import * as api from '../../../api/studentTests';
import { axeViolations, formatViolations } from '../../../test/axe';
import { mockFullscreen } from '../../../test/fullscreenMock';
import { makeUser } from '../../../test/renderApp';
import { deferred, renderPage } from '../../../test/renderPage';
import { setActiveAttempt } from '../../../utils/attemptStore';
import { buildSession } from '../../../utils/examSession';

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

function startData({ remaining = 1800, requireFullscreen = true } = {}) {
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
      resumed: false,
    },
    test: { id: 5, title: 'Algebra', test_code: 'BM-AAA111', duration_minutes: 30, require_fullscreen: requireFullscreen },
    questions: QUESTIONS,
    saved_answers: {},
  };
}

function renderExam(data = startData()) {
  setActiveAttempt(5, { attemptId: data.attempt.id, expiresAtClientMs: Date.now() + 100000 });
  return renderPage(
    <Routes>
      <Route path="/student/take/:id" element={<ExamSession testId={5} session={buildSession(data)} />} />
      <Route path="/student/results/:attemptId" element={<p data-testid="results-page">natija</p>} />
    </Routes>,
    { user: student, route: '/student/take/5' },
  );
}

let fsm;
let visibility;
let focus;
const blurAway = () =>
  act(() => {
    visibility = 'hidden';
    focus = false;
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('blur'));
  });

beforeEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
  visibility = 'visible';
  focus = true;
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  vi.spyOn(document, 'hasFocus').mockImplementation(() => focus);
  api.saveAnswer.mockResolvedValue({});
  api.registerTabSwitch.mockResolvedValue({ tab_switches: 1 });
  api.submitTest.mockResolvedValue({ id: 77, test: 5, score: 0, max_score: 4, percentage: 0 });
});
afterEach(() => {
  fsm?.restore();
  fsm = undefined;
  vi.restoreAllMocks();
});

describe('ExamSession: to‘liq ekran talab qilinadi (require_fullscreen=true)', () => {
  it('to‘liq ekranda: overlay yo‘q, ogohlantirish matni to‘liq ekranni ham eslatadi', () => {
    fsm = mockFullscreen({ startActive: true });
    renderExam();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByText(/hamda to'liq ekrandan chiqish qayd etiladi/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "To'liq ekran" })).toBeNull(); // ixtiyoriy almashgich faqat talab yo‘q bo‘lganda
  });

  it('to‘liq ekranda emas (masalan sahifa yangilangan): bloklovchi overlay; orqa fon inert; taymer ko‘rinib turadi; tugma fokusda', async () => {
    fsm = mockFullscreen();
    renderExam();
    const dlg = screen.getByRole('alertdialog');
    expect(dlg).toHaveAccessibleName("Davom etish uchun to'liq ekranga o'ting");
    expect(dlg).toHaveAttribute('aria-modal', 'true');
    expect(dlg).toHaveTextContent("Vaqt to'xtamaydi");
    expect(screen.getByRole('button', { name: "To'liq ekranga o'tish" })).toHaveFocus();
    expect(document.querySelector('.take__bar')).toHaveAttribute('inert');
    expect(document.querySelector('.take__main').closest('[inert]')).not.toBeNull(); // savollar bloki ham inert ichida
    expect(dlg).not.toHaveAttribute('inert');
    expect(document.querySelector('.take__bar [role="timer"]')).not.toBeNull(); // taymer DOM’da, ishlashda davom etadi
    expect(api.registerTabSwitch).not.toHaveBeenCalled(); // hali chiqish emas
  });

  it('tugma bosilishi ICHIDA sinxron requestFullscreen chaqiriladi (user gesture); kirgach overlay ketadi, hisob oshmaydi', async () => {
    fsm = mockFullscreen();
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('button', { name: "To'liq ekranga o'tish" }));
    expect(fsm.request).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(document.querySelector('.take__bar')).not.toHaveAttribute('inert');
    expect(api.registerTabSwitch).not.toHaveBeenCalled();
  });

  it('brauzer ruxsat bermasa: xabar (role=alert), overlay qoladi', async () => {
    fsm = mockFullscreen({ rejectRequest: true });
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('button', { name: "To'liq ekranga o'tish" }));
    expect(await screen.findByText(/ruxsat bermadi/)).toBeInTheDocument();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('chiqish (Esc): overlay "To‘liq ekrandan chiqdingiz", serverga BITTA tab-switch, sanoq bannerda', async () => {
    fsm = mockFullscreen({ startActive: true });
    renderExam();
    act(() => fsm.leave());
    const dlg = await screen.findByRole('alertdialog');
    expect(dlg).toHaveAccessibleName("To'liq ekrandan chiqdingiz");
    expect(dlg).toHaveTextContent('qayd etildi');
    expect(dlg).toHaveTextContent('jami 1 marta');
    await waitFor(() => expect(api.registerTabSwitch).toHaveBeenCalledTimes(1));
    expect(api.registerTabSwitch).toHaveBeenCalledWith(5);
  });

  it('chiqish + blur/visibility birga (tab almashtirish to‘liq ekrandan ham chiqargan) = BITTA so‘rov', async () => {
    fsm = mockFullscreen({ startActive: true });
    renderExam();
    blurAway();
    act(() => fsm.leave());
    await waitFor(() => expect(api.registerTabSwitch).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 50));
    expect(api.registerTabSwitch).toHaveBeenCalledTimes(1);
  });

  it('qaytish overlayni olib tashlaydi va yangi chiqish (throttle’dan keyin) yana sanaladi', async () => {
    fsm = mockFullscreen({ startActive: true });
    const now = vi.spyOn(Date, 'now');
    const base = Date.now();
    now.mockReturnValue(base);
    const user = userEvent.setup();
    renderExam();
    act(() => fsm.leave());
    await screen.findByRole('alertdialog');
    await user.click(screen.getByRole('button', { name: "To'liq ekranga o'tish" }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    now.mockReturnValue(base + 5000);
    act(() => fsm.leave());
    await waitFor(() => expect(api.registerTabSwitch).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('jami 2 marta');
  });

  it('overlay ostida ham vaqt tugasa avto-topshirish ishlaydi (overlay "Vaqt tugadi" ga almashadi)', async () => {
    fsm = mockFullscreen({ startActive: true });
    const d = deferred();
    api.submitTest.mockReturnValue(d.promise);
    renderExam(startData({ remaining: 1.2 }));
    act(() => fsm.leave());
    expect(await screen.findByRole('alertdialog', { name: "To'liq ekrandan chiqdingiz" })).toBeInTheDocument();
    const expired = await screen.findByRole('alertdialog', { name: /Vaqt tugadi/ }, { timeout: 4000 });
    expect(expired).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog', { name: "To'liq ekrandan chiqdingiz" })).toBeNull();
    expect(api.submitTest).toHaveBeenCalledTimes(1);
    await act(async () => d.resolve({ id: 77, test: 5, score: 0, max_score: 4, percentage: 0 }));
    await screen.findByTestId('results-page', {}, { timeout: 4000 });
  });

  it('topshirgach to‘liq ekrandan chiqiladi va bu chiqish HISOBLANMAYDI', async () => {
    fsm = mockFullscreen({ startActive: true });
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('button', { name: /^Yakunlash/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ha, yakunlash' }));
    await screen.findByTestId('results-page');
    await waitFor(() => expect(fsm.exit).toHaveBeenCalled());
    expect(api.registerTabSwitch).not.toHaveBeenCalled();
  });

  it('a11y (axe): overlay ochiq holatda', async () => {
    fsm = mockFullscreen();
    renderExam();
    await screen.findByRole('alertdialog');
    const v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('ExamSession: brauzer to‘liq ekranni qo‘llab-quvvatlamaydi (iOS)', () => {
  it('bloklamaydi; ma’lumot qatori; chiqish hodisalari e’tiborga olinmaydi', () => {
    fsm = mockFullscreen({ enabled: false });
    renderExam();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByText(/Bu qurilmada to'liq ekran qo'llab-quvvatlanmaydi — talab qo'llanmaydi/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "To'liq ekran" })).toBeNull();
    act(() => document.dispatchEvent(new Event('fullscreenchange')));
    expect(api.registerTabSwitch).not.toHaveBeenCalled();
  });
});

describe('ExamSession: to‘liq ekran talab qilinmaydi (require_fullscreen=false) — hozirgi xatti-harakat', () => {
  it('overlay ham, ma’lumot qatori ham yo‘q; to‘liq ekrandan chiqish sanalmaydi; ixtiyoriy almashgich bor', async () => {
    fsm = mockFullscreen({ startActive: true });
    const user = userEvent.setup();
    renderExam(startData({ requireFullscreen: false }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByText(/qo'llab-quvvatlamaydi/)).toBeNull();
    expect(screen.getByText(/boshqa oynaga yoki ilovaga o'tish qayd etiladi/i)).not.toHaveTextContent('to\'liq ekran');
    act(() => fsm.leave());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(api.registerTabSwitch).not.toHaveBeenCalled();
    // ixtiyoriy almashgich
    const toggle = screen.getByRole('button', { name: "To'liq ekran" });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);
    expect(fsm.request).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole('button', { name: "To'liq ekran" })).toHaveAttribute('aria-pressed', 'true'));
    await user.click(screen.getByRole('button', { name: "To'liq ekran" }));
    expect(fsm.exit).toHaveBeenCalled();
    expect(api.registerTabSwitch).not.toHaveBeenCalled();
  });

  it('brauzer qo‘llab-quvvatlamasa almashgich ham chiqmaydi', () => {
    fsm = mockFullscreen({ enabled: false });
    renderExam(startData({ requireFullscreen: false }));
    expect(screen.queryByRole('button', { name: "To'liq ekran" })).toBeNull();
  });
});

describe('ExamSession: to‘liq ekran qo‘llab-quvvatlanmaydi / rad etiladi — o‘quvchi TO‘SILMAYDI (Bosqich 14b)', () => {
  it.each([
    ['document.fullscreenEnabled=false (iPhone Safari)', { enabled: false }],
    ['requestFullscreen funksiyasi yo‘q', { withoutRequest: true }],
  ])('%s: bloklovchi dialog yo‘q, savollar ochiq, tushuntirish bor, chiqishlar baribir hisoblanadi', async (_name, opts) => {
    fsm = mockFullscreen(opts);
    renderExam();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByText(/Bu qurilmada to'liq ekran qo'llab-quvvatlanmaydi/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'A javob' })).toBeEnabled();
    expect(screen.getByRole('main')).not.toHaveAttribute('inert');
    expect(document.querySelector('.take__bar')).not.toHaveAttribute('inert');
    // oynadan chiqish baribir hisoblanadi
    blurAway();
    await waitFor(() => expect(api.registerTabSwitch).toHaveBeenCalledTimes(1));
  });

  it('brauzer RAD ETSA: xato + "To‘liq ekransiz davom etish"; bosilsa dialog ketadi, test davom etadi, chiqishlar hisoblanadi', async () => {
    fsm = mockFullscreen({ rejectRequest: true });
    const user = userEvent.setup();
    renderExam();
    // birinchi rad etishgacha "davom etish" tugmasi ko'rinmaydi (to'liq ekran talabi saqlanadi)
    expect(screen.queryByRole('button', { name: /to‘liq ekransiz|to'liq ekransiz/i })).toBeNull();
    await user.click(screen.getByRole('button', { name: "To'liq ekranga o'tish" }));
    expect(await screen.findByText(/ruxsat bermadi/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: "To'liq ekransiz davom etish" }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.querySelector('.take__bar')).not.toHaveAttribute('inert');
    expect(screen.getByText(/To'liq ekransiz davom etmoqdasiz/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'A javob' })).toBeEnabled();
    blurAway();
    await waitFor(() => expect(api.registerTabSwitch).toHaveBeenCalledTimes(1));
  });

  it('brauzer so‘rovga JAVOB BERMASA (promise osilib qoladi): ~2.5 s dan keyin "rad etildi" va davom etish taklif qilinadi', async () => {
    fsm = mockFullscreen({ hangRequest: true });
    const user = userEvent.setup();
    renderExam();
    await user.click(screen.getByRole('button', { name: "To'liq ekranga o'tish" }));
    expect(screen.queryByText(/ruxsat bermadi/)).toBeNull();
    expect(await screen.findByText(/ruxsat bermadi/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "To'liq ekransiz davom etish" })).toBeInTheDocument();
  });

  it('a11y (axe): rad etilgandan keyingi dialog (davom etish tugmasi bilan)', async () => {
    fsm = mockFullscreen({ rejectRequest: true });
    renderExam();
    await userEvent.click(screen.getByRole('button', { name: "To'liq ekranga o'tish" }));
    await screen.findByRole('button', { name: "To'liq ekransiz davom etish" });
    const v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('ExamSession: telefon (<=899px) — pastki panel va savollar paneli (drawer)', () => {
  const originalMatchMedia = window.matchMedia;
  beforeEach(() => {
    window.matchMedia = (query) => ({ matches: /max-width:\s*899px/.test(query), media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  });
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('Oldingi / "Savollar (N)" / Keyingi pastki panelda; yon panel (aside) yo‘q', () => {
    fsm = mockFullscreen({ enabled: false });
    renderExam(startData({ requireFullscreen: false }));
    const dock = document.querySelector('.take__dock');
    expect(dock).not.toBeNull();
    expect(within(dock).getByRole('button', { name: /^Oldingi/ })).toBeDisabled();
    expect(within(dock).getByRole('button', { name: /^Keyingi/ })).toBeEnabled();
    expect(within(dock).getByRole('button', { name: 'Savollar (2)' })).toHaveAttribute('aria-expanded', 'false');
    expect(document.querySelector('.take__aside')).toBeNull();
  });

  it('"Savollar" paneli ochiladi/yopiladi; katak tanlansa savolga o‘tadi va panel yopiladi; Esc yopadi', async () => {
    fsm = mockFullscreen({ enabled: false });
    const user = userEvent.setup();
    renderExam(startData({ requireFullscreen: false }));
    const toggle = screen.getByRole('button', { name: 'Savollar (2)' });
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const sheet = document.getElementById('qnav-sheet');
    expect(sheet).not.toBeNull();
    await user.click(within(sheet).getByRole('button', { name: /Savol 2:/ }));
    expect(document.getElementById('qnav-sheet')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Savol 2 / 2' })).toBeInTheDocument();
    await user.click(toggle);
    expect(document.getElementById('qnav-sheet')).not.toBeNull();
    await user.keyboard('{Escape}');
    expect(document.getElementById('qnav-sheet')).toBeNull();
    expect(toggle).toHaveFocus();
  });

  it('"Yakunlash" tasdiq oynasi tor ekranda deyarli to‘liq ekranli (mobileFull sinflari)', async () => {
    fsm = mockFullscreen({ enabled: false });
    renderExam(startData({ requireFullscreen: false }));
    await userEvent.click(screen.getByRole('button', { name: /^Yakunlash/ }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('modal--mobile-full');
    expect(dialog.parentElement).toHaveClass('modal-backdrop--tight');
  });

  it('a11y (axe): panel ochiq', async () => {
    fsm = mockFullscreen({ enabled: false });
    renderExam(startData({ requireFullscreen: false }));
    await userEvent.click(screen.getByRole('button', { name: 'Savollar (2)' }));
    const v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
  });
});
