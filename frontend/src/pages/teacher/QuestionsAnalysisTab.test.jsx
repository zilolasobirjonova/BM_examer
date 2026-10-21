import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import QuestionsAnalysisTab from './QuestionsAnalysisTab';
import * as resultsApi from '../../api/results';
import * as classesApi from '../../api/classes';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/results', () => ({ getQuestionsStats: vi.fn() }));
vi.mock('../../api/classes', () => ({ listClasses: vi.fn() }));

const teacher = makeUser('teacher', { id: 7 });
const TEST = { id: 5, title: 'Algebra', test_code: 'BM-AAA111', status: 'active' };
const Q = (n, rate, extra = {}) => ({
  question_id: n,
  order: n,
  question_type: 'single',
  text: `Savol matni ${n}`,
  points: 2,
  answered_count: 8,
  skipped_count: 1,
  correct_count: 4,
  wrong_count: 4,
  error_rate: rate,
  avg_points: 1.2,
  wrong_choices: [],
  difficulty_label: rate == null ? null : rate >= 60 ? 'hard' : rate >= 30 ? 'medium' : 'easy',
  ...extra,
});
const QUESTIONS = [
  Q(1, 80, { wrong_choices: [{ choice_id: 11, text: 'Noto‘g‘ri $x^2$', count: 5 }, { choice_id: 12, text: 'Yana', count: 2 }] }),
  Q(2, 40),
  Q(3, 10, { question_type: 'multiple' }),
];
const resp = (questions = QUESTIONS, extra = {}) => ({ test: { id: 5, title: 'Algebra', test_code: 'BM-AAA111' }, attempts: 9, students: 9, questions, ...extra });

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.pathname + loc.search}</p>;
}
const renderTab = (route = '/teacher/tests/5?tab=analysis') =>
  renderPage(
    <>
      <QuestionsAnalysisTab test={TEST} />
      <Where />
    </>,
    { user: teacher, route },
  );
const lastParams = () => resultsApi.getQuestionsStats.mock.calls.at(-1)[1];

beforeEach(() => {
  vi.clearAllMocks();
  resultsApi.getQuestionsStats.mockImplementation(() => Promise.resolve(resp()));
  classesApi.listClasses.mockResolvedValue(page([{ id: 1, name: '9-A' }, { id: 2, name: '9-B' }]));
});

describe('QuestionsAnalysisTab', () => {
  it('kartalar, jadval (qiyinlik matni, xato %, javobsiz, o‘rtacha ball) va noto‘g‘ri variantlar', async () => {
    renderTab();
    const table = await screen.findByRole('table', { name: /Savollar bo'yicha tahlil jadvali/ });
    const card = (name) => screen.getByText(name, { selector: '.stat-card__label' }).closest('.stat-card');
    expect(card('Urinishlar')).toHaveTextContent('9');
    expect(card('Eng qiyin savol')).toHaveTextContent('1-savol · 80%');
    const row1 = within(table).getByRole('row', { name: /Savol matni 1/ });
    expect(within(row1).getByText('Qiyin')).toBeInTheDocument();
    expect(within(row1).getByText('80%')).toBeInTheDocument();
    expect(within(row1).getByText('1.2 / 2')).toBeInTheDocument();
    expect(within(within(table).getByRole('row', { name: /Savol matni 2/ })).getByText("O'rtacha")).toBeInTheDocument();
    expect(within(within(table).getByRole('row', { name: /Savol matni 3/ })).getByText('Oson')).toBeInTheDocument();
    // kengaytiriladigan qator: <details>
    const details = within(row1).getByText(/Ko'rsatish/).closest('details');
    expect(details).not.toHaveAttribute('open');
    await userEvent.setup().click(within(row1).getByText(/Ko'rsatish/));
    expect(details).toHaveAttribute('open');
    expect(within(details).getByText('5 marta')).toBeInTheDocument();
    expect(lastParams()).toEqual({ class: undefined, ordering: '-error_rate' });
  });

  it('grafik: aria-label da qiymatlar; 10 tadan ko‘p bo‘lsa "Hammasini ko‘rsatish"', async () => {
    const many = Array.from({ length: 12 }, (_, i) => Q(i + 1, 90 - i * 5));
    resultsApi.getQuestionsStats.mockImplementation(() => Promise.resolve(resp(many)));
    renderTab();
    const img = await screen.findByRole('img', { name: /1-savol: 90%/ });
    expect(img.getAttribute('aria-label')).not.toMatch(/11-savol/);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Hammasini ko'rsatish \(12\)/ }));
    expect(screen.getByRole('img', { name: /12-savol/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Faqat dastlabki 10/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('tartib: URL ga yoziladi, backend ordering yuboriladi; "-order" mijozda teskari (backend: order)', async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findByRole('table');
    await user.selectOptions(screen.getByLabelText('Tartib'), 'order');
    await waitFor(() => expect(lastParams().ordering).toBe('order'));
    expect(screen.getByTestId('where')).toHaveTextContent('ordering=order');
    await user.selectOptions(screen.getByLabelText('Tartib'), '-order');
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('ordering=-order'));
    expect(lastParams().ordering).toBe('order');
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('Savol matni 3');
    expect(screen.getByRole('columnheader', { name: /№/ })).toHaveAttribute('aria-sort', 'descending');
  });

  it('sinf filtri backend ga class yuboradi', async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findByRole('table');
    await user.selectOptions(screen.getByLabelText("Sinf bo'yicha"), '2');
    await waitFor(() => expect(lastParams().class).toBe('2'));
    expect(screen.getByTestId('where')).toHaveTextContent('class=2');
  });

  it('yaroqsiz URL ordering standartga qaytadi (invalid_ordering so‘ralmaydi)', async () => {
    renderTab('/teacher/tests/5?tab=analysis&ordering=percentage');
    await screen.findByRole('table');
    expect(lastParams().ordering).toBe('-error_rate');
  });

  it('bo‘sh holat: tugallangan urinish yo‘q', async () => {
    resultsApi.getQuestionsStats.mockResolvedValue(resp([], { attempts: 0, students: 0 }));
    renderTab();
    expect(await screen.findByText(/Tahlil uchun hali/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('sinf bo‘yicha bo‘sh: "Filtrni tozalash" class ni tozalaydi', async () => {
    resultsApi.getQuestionsStats.mockResolvedValue(resp([], { attempts: 0, students: 0 }));
    const user = userEvent.setup();
    renderTab('/teacher/tests/5?tab=analysis&class=2');
    await screen.findByText(/Bu sinfda tugallangan urinishlar yo'q/);
    await user.click(screen.getByRole('button', { name: 'Filtrni tozalash' }));
    await waitFor(() => expect(screen.getByTestId('where')).not.toHaveTextContent('class='));
  });

  it('xato: ErrorState + qayta urinish', async () => {
    const user = userEvent.setup();
    resultsApi.getQuestionsStats.mockRejectedValueOnce(apiError(500, '<html>'));
    renderTab();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('invalid_class: "Filtrni tozalash"', async () => {
    const user = userEvent.setup();
    resultsApi.getQuestionsStats.mockRejectedValueOnce(apiError(400, { detail: 'Sinf yaroqsiz.', code: 'invalid_class' }));
    renderTab('/teacher/tests/5?tab=analysis&class=99');
    expect(await screen.findByText('Sinf filtri yaroqsiz')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Filtrni tozalash' }));
    await waitFor(() => expect(screen.getByTestId('where')).not.toHaveTextContent('class=99'));
  });

  it('yuklanish skeleti (status) va a11y (axe)', async () => {
    const { container } = renderTab();
    expect(screen.getByRole('status')).toHaveTextContent('yuklanmoqda');
    await screen.findByRole('table');
    const v = await axeViolations(container);
    expect(formatViolations(v)).toBe('');
  });

  it('jadval sarlavhalarida aria-sort (xato % bosilganda tartib o‘zgaradi)', async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findByRole('table');
    expect(screen.getByRole('columnheader', { name: /Xato %/ })).toHaveAttribute('aria-sort', 'descending');
    await user.click(within(screen.getByRole('columnheader', { name: /Xato %/ })).getByRole('button'));
    await waitFor(() => expect(lastParams().ordering).toBe('error_rate'));
  });
});
