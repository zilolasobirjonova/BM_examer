import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import AnswerKeyModal from './AnswerKeyModal';
import * as testsApi from '../../api/tests';
import { apiError, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/tests', () => ({ getAnswerKey: vi.fn(), saveAnswerKey: vi.fn() }));

const teacher = makeUser('teacher', { id: 7 });
const choices = (id, n = 4, correct = -1) =>
  Array.from({ length: n }, (_, i) => ({ id: id * 10 + i + 1, text: `variant ${i + 1}`, order: i, is_correct: i === correct }));
const KEY = {
  test_id: 5,
  status: 'draft',
  total: 4,
  needs_answers_count: 4,
  questions: [
    { id: 1, question_type: 'single', text: 'Hisoblang $\\frac{1}{2}+\\frac{1}{3}$', image: null, choices: choices(1), accepted_answers: [], needs_answer: true },
    { id: 2, question_type: 'multiple', text: 'Tub sonlar', image: null, choices: choices(2), accepted_answers: [], needs_answer: true },
    {
      id: 3,
      question_type: 'true_false',
      text: 'Yer yumaloq',
      image: null,
      choices: [{ id: 31, text: 'Rost', order: 0, is_correct: false }, { id: 32, text: "Yolg'on", order: 1, is_correct: false }],
      accepted_answers: [],
      needs_answer: true,
    },
    { id: 4, question_type: 'short_answer', text: '$x^2=9$ yeching', image: 'http://x/q.png', choices: [], accepted_answers: [], needs_answer: true },
  ],
};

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
const rows = async () => await screen.findAllByTestId('ak-row');

beforeEach(() => {
  vi.clearAllMocks();
  testsApi.getAnswerKey.mockImplementation(() => Promise.resolve(JSON.parse(JSON.stringify(KEY))));
});

describe('AnswerKeyModal', () => {
  it('titul: progress 0/4, har savol uchun qator, KaTeX, A-D nishonlar, qisqa javob maydoni', async () => {
    renderModal();
    const r = await rows();
    expect(r).toHaveLength(4);
    expect(screen.getByTestId('ak-progress')).toHaveTextContent('0/4 javob belgilandi');
    expect(r[0].querySelector('.katex')).not.toBeNull();
    expect(within(r[0]).getAllByRole('button', { pressed: false }).filter((b) => /variant/.test(b.getAttribute('aria-label') || ''))).toHaveLength(4);
    // variant matni qatorning o'zida (savolni bosmasdan) ko'rinadi va tugma nomida harf + matn bor
    expect(within(r[0]).getByRole('button', { name: '1-savol: B variant: variant 2' })).toHaveTextContent('variant 2');
    expect(within(r[0]).getByRole('button', { name: '1-savol: B variant: variant 2' })).toHaveTextContent('B');
    expect(within(r[2]).getByRole('button', { name: /Rost/ })).toBeInTheDocument();
    expect(within(r[3]).getByRole('textbox')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('belgilash: bitta javobli almashadi, ko‘p javobli bir nechta; progress yangilanadi; saqlash bitta so‘rovda', async () => {
    const user = userEvent.setup();
    testsApi.saveAnswerKey.mockResolvedValue({ needs_answers_count: 1, updated: [1, 2, 3] });
    renderModal();
    const r = await rows();
    await user.click(within(r[0]).getByRole('button', { name: /^1-savol: A variant/ }));
    await user.click(within(r[0]).getByRole('button', { name: /^1-savol: C variant/ }));
    expect(within(r[0]).getByRole('button', { name: /^1-savol: A variant/ })).toHaveAttribute('aria-pressed', 'false');
    expect(within(r[0]).getByRole('button', { name: /^1-savol: C variant/ })).toHaveAttribute('aria-pressed', 'true');
    await user.click(within(r[1]).getByRole('button', { name: /^2-savol: A variant/ }));
    await user.click(within(r[1]).getByRole('button', { name: /^2-savol: B variant/ }));
    await user.click(within(r[2]).getByRole('button', { name: /Yolg'on/ }));
    expect(screen.getByTestId('ak-progress')).toHaveTextContent('3/4 javob belgilandi');
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(testsApi.saveAnswerKey).toHaveBeenCalledTimes(1));
    expect(testsApi.saveAnswerKey).toHaveBeenCalledWith(5, [
      { question_id: 1, choice_ids: [13] },
      { question_id: 2, choice_ids: [21, 22] },
      { question_id: 3, choice_ids: [32] },
    ]);
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(expect.objectContaining({ needs_answers_count: 1 })));
    expect(await screen.findByText(/Hali 1 ta savol javobsiz/)).toBeInTheDocument();
  });

  it('qisqa javob: asosiy + qo‘shimcha qabul qilinadigan javob yuboriladi', async () => {
    const user = userEvent.setup();
    testsApi.saveAnswerKey.mockResolvedValue({ needs_answers_count: 3, updated: [4] });
    renderModal();
    const r = await rows();
    await user.type(within(r[3]).getByRole('textbox'), '3');
    await user.click(within(r[3]).getByRole('button', { name: /Yana qabul qilinadigan javob/ }));
    const boxes = within(r[3]).getAllByRole('textbox');
    expect(boxes).toHaveLength(2);
    await user.type(boxes[1], '-3');
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(testsApi.saveAnswerKey).toHaveBeenCalledWith(5, [{ question_id: 4, accepted_answers: ['3', '-3'] }]));
  });

  it('klaviatura: A-D harfi belgilaydi va bitta javobli savolda keyingi qatorga o‘tadi; Pastga strelkasi qatorga o‘tadi', async () => {
    const user = userEvent.setup();
    renderModal();
    const r = await rows();
    const firstBubble = within(r[0]).getByRole('button', { name: /^1-savol: A variant/ });
    firstBubble.focus();
    await user.keyboard('c');
    expect(within(r[0]).getByRole('button', { name: /^1-savol: C variant/ })).toHaveAttribute('aria-pressed', 'true');
    expect(r[1].contains(document.activeElement)).toBe(true);
    await user.keyboard('a');
    expect(within(r[1]).getByRole('button', { name: /^2-savol: A variant/ })).toHaveAttribute('aria-pressed', 'true');
    expect(r[1].contains(document.activeElement)).toBe(true); // ko‘p javobli: joyida qoladi
    await user.keyboard('b');
    expect(within(r[1]).getByRole('button', { name: /^2-savol: B variant/ })).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('{ArrowDown}');
    expect(r[2].contains(document.activeElement)).toBe(true);
  });

  it('matn bosilsa to‘liq ochiladi (rasm + variantlar)', async () => {
    const user = userEvent.setup();
    renderModal();
    const r = await rows();
    const toggle = within(r[3]).getByRole('button', { expanded: false });
    await user.click(toggle);
    expect(within(r[3]).getByAltText('Savolga ilova qilingan rasm')).toBeInTheDocument();
    await user.click(within(r[0]).getByRole('button', { expanded: false }));
    expect(within(r[0]).getByText('variant 4')).toBeInTheDocument();
  });

  it('keyin to‘ldiraman: o‘zgarish yo‘q bo‘lsa darhol yopiladi; o‘zgarish bo‘lsa tasdiq so‘raydi', async () => {
    const user = userEvent.setup();
    renderModal();
    const r = await rows();
    await user.click(screen.getByRole('button', { name: "Keyin to'ldiraman" }));
    expect(onClose).toHaveBeenCalledWith(null);

    onClose.mockClear();
    await user.click(within(r[0]).getByRole('button', { name: /^1-savol: A variant/ }));
    await user.click(screen.getByRole('button', { name: "Keyin to'ldiraman" }));
    expect(onClose).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('button', { name: 'Ha, saqlamasdan yopish' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(null));
  });

  it('allaqachon belgilangan javoblar oldindan to‘ldiriladi; saqlash o‘zgarishsiz o‘chiq', async () => {
    testsApi.getAnswerKey.mockResolvedValue({
      ...KEY,
      needs_answers_count: 3,
      questions: [{ ...KEY.questions[0], choices: choices(1, 4, 1), needs_answer: false }, ...KEY.questions.slice(1)],
    });
    renderModal();
    const r = await rows();
    expect(within(r[0]).getByRole('button', { name: /^1-savol: B variant/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('ak-progress')).toHaveTextContent('1/4 javob belgilandi');
    expect(screen.getByRole('button', { name: 'Saqlash' })).toBeDisabled();
  });

  it('server xatosi (answer_key_errors): qatorda ko‘rsatiladi, oyna ochiq qoladi', async () => {
    const user = userEvent.setup();
    testsApi.saveAnswerKey.mockRejectedValue(
      apiError(400, { detail: 'Javoblar saqlanmadi: xatolar bor.', code: 'answer_key_errors', errors: [{ question_id: 1, errors: ['Variantlar shu savolga tegishli emas.'] }] }),
    );
    renderModal();
    const r = await rows();
    await user.click(within(r[0]).getByRole('button', { name: /^1-savol: A variant/ }));
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    expect(await within(r[0]).findByRole('alert')).toHaveTextContent('Variantlar shu savolga tegishli emas.');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Saqlash' })).toBeEnabled();
  });

  it('yuklash xatosi: qayta urinish', async () => {
    testsApi.getAnswerKey.mockRejectedValueOnce(apiError(500, {}));
    renderModal();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Qayta urinish/ }));
    expect(await rows()).toHaveLength(4);
  });

  it('a11y: axe buzilishlarisiz', async () => {
    renderModal();
    await rows();
    const violations = await axeViolations(document.body);
    expect(formatViolations(violations)).toBe('');
  });
});
