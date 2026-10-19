import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import ExamSession from './ExamSession';
import * as QuestionViewModule from './QuestionView';
import ErrorBoundary from '../../../components/common/ErrorBoundary';
import * as api from '../../../api/studentTests';
import { makeUser } from '../../../test/renderApp';
import { renderPage } from '../../../test/renderPage';
import { getActiveAttempt, loadPending, setActiveAttempt } from '../../../utils/attemptStore';
import { buildSession } from '../../../utils/examSession';

vi.mock('../../../api/studentTests', () => ({
  saveAnswer: vi.fn(),
  submitTest: vi.fn(),
  registerTabSwitch: vi.fn(),
}));
// Savol ko'rinishini "portlatish" mumkin bo'lgan oddiy almashtirgich: tanlovdan keyingi render xato tashlaydi.
vi.mock('./QuestionView', async () => {
  const { forwardRef } = await import('react');
  const state = { crash: false };
  const QuestionView = forwardRef(function QuestionView({ question, selected, onChange }, ref) {
    if (state.crash) throw new Error('savol ko‘rinishi buzildi');
    return (
      <div>
        <h2 ref={ref} tabIndex={-1}>
          Savol {question.id}
        </h2>
        <button
          type="button"
          onClick={() => {
            state.crash = true;
            onChange([question.choices[1].id]);
          }}
        >
          B ni tanlash
        </button>
        <span data-testid="selected">{selected.join(',')}</span>
      </div>
    );
  });
  return { default: QuestionView, __state: state };
});

const student = makeUser('student', { id: 3, username: 's1' });
const QUESTIONS = [
  { id: 1, question_type: 'single', text: 'Birinchi', image: null, has_formula: false, points: 2, order: 1, choices: [{ id: 11, text: 'A', order: 0 }, { id: 12, text: 'B', order: 1 }] },
];

function startData({ resumed = false, saved = {} } = {}) {
  const now = Date.now();
  return {
    attempt: {
      id: 77,
      attempt_number: 1,
      started_at: new Date(now).toISOString(),
      expires_at: new Date(now + 1800_000).toISOString(),
      server_time: new Date(now).toISOString(),
      remaining_seconds: 1800,
      tab_switches: 0,
      resumed,
    },
    test: { id: 5, title: 'Algebra', test_code: 'BM-AAA111', duration_minutes: 30 },
    questions: QUESTIONS,
    saved_answers: saved,
  };
}

const exam = (data) => (
  <ErrorBoundary variant="exam">
    <Routes>
      <Route path="/student/take/:id" element={<ExamSession testId={5} session={buildSession(data)} />} />
    </Routes>
  </ErrorBoundary>
);

beforeEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
  QuestionViewModule.__state.crash = false;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  api.registerTabSwitch.mockResolvedValue({ tab_switches: 1 });
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('imtihon sahifasi render xatosi: javoblar YO‘QOLMAYDI', () => {
  it('chegara fallback ko‘rsatadi; tanlangan javob mahalliy nusxada va faol urinish belgisi saqlanadi; yangilangach resume tiklaydi', async () => {
    // Server hozir javob bermaydi (tarmoq): javob faqat mahalliy nusxada.
    api.saveAnswer.mockRejectedValue({ isAxiosError: true });
    setActiveAttempt(5, { attemptId: 77, expiresAtClientMs: Date.now() + 100000 });
    const user = userEvent.setup();
    const first = renderPage(exam(startData()), { user: student, route: '/student/take/5' });
    await user.click(screen.getByRole('button', { name: 'B ni tanlash' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Javoblaringiz saqlangan');
    expect(screen.getByRole('button', { name: 'Sahifani yangilash' })).toBeInTheDocument();
    // javob va urinish belgisi o‘chmagan
    expect(loadPending(77)).toEqual({ 1: [12] });
    expect(getActiveAttempt(5)).toMatchObject({ attemptId: 77 });
    first.unmount();

    // "Sahifani yangilash" = yangi mount (server javobi: resume, javoblar serverda yo‘q): mahalliy nusxa qayta yuboriladi.
    QuestionViewModule.__state.crash = false;
    api.saveAnswer.mockResolvedValue({});
    renderPage(exam(startData({ resumed: true, saved: {} })), { user: student, route: '/student/take/5' });
    await waitFor(() => expect(api.saveAnswer).toHaveBeenCalledWith(5, 1, [12], expect.anything()));
    expect(screen.getByTestId('selected')).toHaveTextContent('12');
    await waitFor(() => expect(loadPending(77)).toEqual({}));
  });
});
