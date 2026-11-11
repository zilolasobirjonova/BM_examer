import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import AnswerKeyModal from './AnswerKeyModal';
import * as testsApi from '../../api/tests';
import { renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/tests', () => ({ getAnswerKey: vi.fn(), saveAnswerKey: vi.fn() }));

const teacher = makeUser('teacher', { id: 7 });
const mk = (id, points) => ({
  id,
  question_type: 'single',
  text: `Savol ${id}`,
  image: null,
  points,
  choices: [1, 2].map((n) => ({ id: id * 10 + n, text: `v${n}`, order: n, is_correct: false })),
  accepted_answers: [],
  needs_answer: true,
});
// 25 ta savol, hammasi 1 ball (jami 25)
const KEY = { test_id: 5, status: 'draft', total: 25, needs_answers_count: 25, questions: Array.from({ length: 25 }, (_, i) => mk(i + 1, 1)) };
let onClose;
const renderModal = () => {
  onClose = vi.fn();
  return renderPage(
    <>
      <AnswerKeyModal testId={5} onClose={onClose} />
      <Toaster />
    </>,
    { user: teacher },
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  testsApi.getAnswerKey.mockImplementation(() => Promise.resolve(JSON.parse(JSON.stringify(KEY))));
});

describe('AnswerKeyModal: ball taqsimoti', () => {
  it('panel oldindan 1-10:1.2, 11-20:1.8, 21-oxirigacha:2 bilan; jami boshida 25', async () => {
    renderModal();
    await screen.findAllByTestId('ak-row');
    expect(screen.getByRole('heading', { name: 'Ball taqsimoti' })).toBeInTheDocument();
    const dist = document.querySelector('.ak-dist');
    const vals = within(dist)
      .getAllByRole('spinbutton')
      .map((i) => i.value);
    expect(vals).toEqual(['1', '10', '1.2', '11', '20', '1.8', '21', '', '2']);
    expect(screen.getByTestId('ak-total')).toHaveTextContent('Jami: 25 ball');
  });

  it("Qo'llash: ballar o'zgaradi (jami 40); saqlash faqat o'zgargan ballarni yuboradi", async () => {
    const user = userEvent.setup();
    testsApi.saveAnswerKey.mockResolvedValue({ needs_answers_count: 24, updated: [1] });
    renderModal();
    const r = await screen.findAllByTestId('ak-row');
    await user.click(screen.getByRole('button', { name: "Qo'llash" }));
    expect(screen.getByTestId('ak-total')).toHaveTextContent('Jami: 40 ball');
    expect(within(r[0]).getByRole('spinbutton', { name: '1-savol balli' })).toHaveValue(1.2);
    expect(within(r[24]).getByRole('spinbutton', { name: '25-savol balli' })).toHaveValue(2);
    await user.click(within(r[0]).getByRole('button', { name: /1-savol: A variant/ }));
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    const payload = testsApi.saveAnswerKey.mock.calls[0][1];
    expect(payload).toHaveLength(25);
    expect(payload[0]).toEqual({ question_id: 1, choice_ids: [11], points: 1.2 });
    expect(payload[10]).toEqual({ question_id: 11, points: 1.8 });
    expect(payload[24]).toEqual({ question_id: 25, points: 2 });
  });

  it("alohida savol balli o'zgartiriladi; notogri ball saqlashni to'xtatadi", async () => {
    const user = userEvent.setup();
    testsApi.saveAnswerKey.mockResolvedValue({ needs_answers_count: 25, updated: [2] });
    renderModal();
    const r = await screen.findAllByTestId('ak-row');
    const input = within(r[1]).getByRole('spinbutton', { name: '2-savol balli' });
    expect(input).toHaveAttribute('step', '0.1');
    await user.clear(input);
    await user.type(input, '0.05');
    expect(within(r[1]).getByRole('alert')).toHaveTextContent('0.1 dan 100 gacha');
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    expect(testsApi.saveAnswerKey).not.toHaveBeenCalled();
    await user.clear(input);
    await user.type(input, '0.9');
    expect(screen.getByTestId('ak-total')).toHaveTextContent('Jami: 24.9 ball');
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    expect(testsApi.saveAnswerKey.mock.calls[0][1]).toEqual([{ question_id: 2, points: 0.9 }]);
  });

  it("notogri oraliq xabar beradi va ballarni o'zgartirmaydi", async () => {
    const user = userEvent.setup();
    renderModal();
    await screen.findAllByTestId('ak-row');
    const from = document.querySelector('.ak-dist').querySelectorAll('input')[0];
    await user.clear(from);
    await user.type(from, '0');
    await user.click(screen.getByRole('button', { name: "Qo'llash" }));
    expect(screen.getByRole('alert')).toHaveTextContent('Oraliq noto');
    expect(screen.getByTestId('ak-total')).toHaveTextContent('Jami: 25 ball');
  });

  it('a11y: axe buzilishlarisiz', async () => {
    renderModal();
    await screen.findAllByTestId('ak-row');
    expect(formatViolations(await axeViolations(document.body))).toBe('');
  });

  it('panel yig‘iladi (aria-expanded); Jami yopiq holatda ham ko‘rinadi; qiymatlar saqlanadi', async () => {
    const user = userEvent.setup();
    renderModal();
    await screen.findAllByTestId('ak-row');
    const toggle = screen.getByRole('button', { name: 'Ball taqsimoti' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true'); // jsdom (keng ekran): ochiq
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(document.getElementById(toggle.getAttribute('aria-controls'))).not.toBeVisible();
    expect(screen.getByTestId('ak-total')).toBeVisible();
    expect(screen.getByTestId('ak-total')).toHaveTextContent('Jami: 25 ball');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(within(document.querySelector('.ak-dist')).getAllByRole('spinbutton')[2].value).toBe('1.2');
  });

  it('telefonda (<=560px) panel default yopiq', async () => {
    const orig = window.matchMedia;
    window.matchMedia = (query) => ({ matches: query.includes('560px'), media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    try {
      renderModal();
      await screen.findAllByTestId('ak-row');
      expect(screen.getByRole('button', { name: 'Ball taqsimoti' })).toHaveAttribute('aria-expanded', 'false');
      expect(screen.getByTestId('ak-total')).toHaveTextContent('Jami: 25 ball');
    } finally {
      window.matchMedia = orig;
    }
  });
});
