import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AttemptDetail from './AttemptDetail';
import * as resultsApi from '../../api/results';
import { apiError, deferred, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/results', () => ({ getAttemptResult: vi.fn() }));

const teacher = makeUser('teacher', { id: 7 });
const ATTEMPT = {
  id: 9,
  test: 5,
  test_title: 'Algebra',
  test_code: 'BM-AAA111',
  attempt_number: 2,
  is_completed: true,
  started_at: '2026-04-02T10:00:00Z',
  finished_at: '2026-04-02T10:20:00Z',
  duration_seconds: 1200,
  score: 4,
  max_score: 8,
  percentage: 50,
  total_questions: 3,
  correct_answers: 1,
  tab_switches: 2,
  student: { id: 3, username: 'aziz', full_name: 'Азиз Каримов' },
  questions: [
    {
      question_id: 1,
      text: 'Tenglama $x^2=4$ ildizi?',
      question_type: 'single',
      points: 4,
      points_earned: 4,
      is_correct: true,
      selected_choices: [11],
      correct_choices: [{ id: 11, text: '2' }],
      has_formula: true,
      image: null,
      choices: [
        { id: 11, text: '2', is_correct: true, selected: true },
        { id: 12, text: '3', is_correct: false, selected: false },
      ],
    },
    {
      question_id: 2,
      text: 'Ko‘p javobli savol',
      question_type: 'multiple',
      points: 2,
      points_earned: 0,
      is_correct: false,
      selected_choices: [21, 23],
      correct_choices: [{ id: 21, text: 'A' }, { id: 22, text: 'B' }],
      image: 'http://x/media/q2.png',
      choices: [
        { id: 21, text: 'A', is_correct: true, selected: true },
        { id: 22, text: 'B', is_correct: true, selected: false },
        { id: 23, text: 'C', is_correct: false, selected: true },
      ],
    },
    {
      question_id: 3,
      text: 'Javobsiz savol',
      question_type: 'true_false',
      points: 2,
      points_earned: 0,
      is_correct: false,
      selected_choices: [],
      correct_choices: [{ id: 31, text: 'Rost' }],
      image: null,
      choices: [
        { id: 31, text: 'Rost', is_correct: true, selected: false },
        { id: 32, text: "Yolg'on", is_correct: false, selected: false },
      ],
    },
  ],
};

const renderDetail = (route = '/teacher/tests/5/attempts/9') =>
  renderPage(<AttemptDetail />, { path: '/teacher/tests/:id/attempts/:attemptId', route, user: teacher });
const cards = () => screen.getAllByTestId('attempt-question');

beforeEach(() => {
  vi.clearAllMocks();
  resultsApi.getAttemptResult.mockResolvedValue(ATTEMPT);
});

describe('AttemptDetail', () => {
  it('sarlavha, orqaga havola (natijalar tabi), faktlar', async () => {
    renderDetail();
    expect(await screen.findByRole('heading', { level: 1, name: 'Азиз Каримов — 2-urinish' })).toBeInTheDocument();
    expect(resultsApi.getAttemptResult.mock.calls[0][0]).toBe('9');
    expect(screen.getByRole('link', { name: /Natijalar/ })).toHaveAttribute('href', '/teacher/tests/5?tab=results');
    expect(screen.getByText(/@aziz/)).toBeInTheDocument();
    const fact = (name) => screen.getByText(name, { selector: 'dt' }).closest('div');
    expect(fact('Ball')).toHaveTextContent('4 / 8');
    expect(fact('Natija')).toHaveTextContent('50%');
    expect(fact("To'g'ri javoblar")).toHaveTextContent('1 / 3');
    expect(fact('Davomiyligi')).toHaveTextContent('20:00');
    expect(fact('Tab almashtirish')).toHaveTextContent('2 marta');
    await waitFor(() => expect(document.title).toContain('Азиз Каримов'));
  });

  it('har savol: to‘g‘ri/noto‘g‘ri badge, olingan/max ball, formula (KaTeX), rasm', async () => {
    renderDetail();
    await screen.findAllByTestId('attempt-question');
    const [q1, q2, q3] = cards();
    expect(within(q1).getByText("To'g'ri", { selector: '.ui-badge' })).toBeInTheDocument();
    expect(within(q1).getByText('4 / 4 ball')).toBeInTheDocument();
    expect(q1.querySelector('.katex')).not.toBeNull();
    expect(within(q2).getByText("Noto'g'ri", { selector: '.ui-badge' })).toBeInTheDocument();
    expect(within(q2).getByText('0 / 2 ball')).toBeInTheDocument();
    expect(within(q2).getByAltText('Savolga ilova qilingan rasm')).toHaveAttribute('src', 'http://x/media/q2.png');
    expect(within(q3).getByText("Noto'g'ri", { selector: '.ui-badge' })).toBeInTheDocument();
  });

  it('variantlar: tanlangan / to‘g‘ri / noto‘g‘ri tanlangan — rang bilan birga MATN', async () => {
    renderDetail();
    await screen.findAllByTestId('attempt-question');
    const [q1, q2, q3] = cards();
    const choice = (card, text) => Array.from(card.querySelectorAll('.achoice')).find((li) => li.querySelector('.qchoice__text').textContent.trim() === text);
    // 1: to'g'ri tanlangan
    expect(choice(q1, '2')).toHaveTextContent('Tanlangan');
    expect(choice(q1, '2')).toHaveTextContent("To'g'ri javob");
    expect(choice(q1, '2')).toHaveClass('is-selected', 'is-correct');
    expect(choice(q1, '3')).not.toHaveTextContent('Tanlangan');
    // 2: A to'g'ri+tanlangan, B to'g'ri tanlanmagan, C noto'g'ri tanlangan
    expect(choice(q2, 'A')).toHaveTextContent('Tanlangan');
    expect(choice(q2, 'B')).toHaveTextContent("To'g'ri javob");
    expect(choice(q2, 'B')).not.toHaveTextContent('Tanlangan');
    expect(choice(q2, 'C')).toHaveTextContent('Tanlangan (noto‘g‘ri)');
    expect(choice(q2, 'C')).not.toHaveClass('is-correct');
    // 3: javob berilmagan
    expect(within(q3).getByText("O'quvchi bu savolga javob bermagan.")).toBeInTheDocument();
    expect(choice(q3, 'Rost')).toHaveTextContent("To'g'ri javob");
  });

  it('"Faqat xatolar" filtri: faqat noto‘g‘rilar, asl raqamlar saqlanadi; xato yo‘q bo‘lsa xabar', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findAllByTestId('attempt-question');
    const sw = screen.getByRole('switch', { name: /Faqat xatolar \(2\)/ });
    await user.click(sw);
    expect(cards()).toHaveLength(2);
    expect(within(cards()[0]).getByText('2.')).toBeInTheDocument();
    expect(within(cards()[1]).getByText('3.')).toBeInTheDocument();
    expect(screen.getByText('2 ta xato savol ko\'rsatilmoqda')).toBeInTheDocument();
    await user.click(sw);
    expect(cards()).toHaveLength(3);
  });

  it('hamma javob to‘g‘ri bo‘lsa filtr bo‘sh xabar beradi', async () => {
    const user = userEvent.setup();
    resultsApi.getAttemptResult.mockResolvedValue({ ...ATTEMPT, questions: [ATTEMPT.questions[0]] });
    renderDetail();
    await screen.findAllByTestId('attempt-question');
    await user.click(screen.getByRole('switch'));
    expect(screen.queryAllByTestId('attempt-question')).toHaveLength(0);
    expect(screen.getByText(/Xato javoblar yo'q/)).toBeInTheDocument();
  });

  it('yuklanish holati', async () => {
    const d = deferred();
    resultsApi.getAttemptResult.mockReturnValueOnce(d.promise);
    renderDetail();
    expect(screen.getByRole('status')).toHaveTextContent('Urinish yuklanmoqda');
    d.resolve(ATTEMPT);
    expect(await screen.findByRole('heading', { level: 1, name: /Азиз/ })).toBeInTheDocument();
  });

  it('404: "Urinish topilmadi", qayta urinish tugmasi yo‘q', async () => {
    resultsApi.getAttemptResult.mockRejectedValue(apiError(404, { detail: 'x' }));
    renderDetail();
    expect(await screen.findByRole('alert')).toHaveTextContent('Urinish topilmadi');
    expect(screen.queryByRole('button', { name: /qayta urinish/i })).toBeNull();
  });

  it('urinish boshqa testga tegishli bo‘lsa (URL aralash) topilmadi', async () => {
    resultsApi.getAttemptResult.mockResolvedValue({ ...ATTEMPT, test: 99 });
    renderDetail();
    expect(await screen.findByRole('alert')).toHaveTextContent('Urinish topilmadi');
  });

  it('500: xato + qayta urinish', async () => {
    const user = userEvent.setup();
    resultsApi.getAttemptResult.mockRejectedValueOnce(apiError(500, '<html>'));
    renderDetail();
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
    await user.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByRole('heading', { level: 1, name: /Азиз/ })).toBeInTheDocument();
  });

  it('axe', async () => {
    const { container } = renderDetail();
    await screen.findAllByTestId('attempt-question');
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('AttemptDetail: qurilma almashtirish (Bosqich 10b)', () => {
  it('device_switches > 0 bo‘lsa belgi va signal izohi; 0 bo‘lsa "0"', async () => {
    resultsApi.getAttemptResult.mockResolvedValue({ ...ATTEMPT, device_switches: 3 });
    const { unmount } = renderPage(<AttemptDetail />, { route: '/teacher/tests/5/attempts/9', path: '/teacher/tests/:id/attempts/:attemptId', user: teacher });
    const term = await screen.findByText('Qurilma almashtirish', { selector: 'dt' });
    expect(term.nextElementSibling).toHaveTextContent('3 marta');
    expect(term.nextElementSibling).toHaveTextContent(/signal, qat'iy dalil emas/);
    unmount();
    resultsApi.getAttemptResult.mockResolvedValue({ ...ATTEMPT, device_switches: 0 });
    renderPage(<AttemptDetail />, { route: '/teacher/tests/5/attempts/9', path: '/teacher/tests/:id/attempts/:attemptId', user: teacher });
    const term0 = await screen.findByText('Qurilma almashtirish', { selector: 'dt' });
    expect(term0.nextElementSibling).toHaveTextContent('0');
    expect(term0.nextElementSibling).not.toHaveTextContent('signal');
  });
});
