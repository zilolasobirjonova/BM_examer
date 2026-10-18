import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import AnswerReview from './AnswerReview';
import AnswersLockedNotice from './AnswersLockedNotice';
import AttemptNav from './AttemptNav';
import RankBadge from './RankBadge';
import { AnswersStateBadge, ResultBadge } from './ResultBadge';
import ProgressChart from '../charts/ProgressChart';
import { axeViolations, formatViolations } from '../../test/axe';
import { neighbours, progressPoints } from '../../utils/studentResults';

const wrap = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('ResultBadge / AnswersStateBadge', () => {
  it('to‘g‘ri/noto‘g‘ri — matn bilan', () => {
    const { rerender } = render(<ResultBadge correct />);
    expect(screen.getByText(/To'g'ri/)).toBeInTheDocument();
    rerender(<ResultBadge correct={false} />);
    expect(screen.getByText(/Noto'g'ri/)).toBeInTheDocument();
  });
  it('javoblar holati matni', () => {
    const { rerender } = render(<AnswersStateBadge state="locked" />);
    expect(screen.getByText('Qulflangan')).toBeInTheDocument();
    rerender(<AnswersStateBadge state="open" />);
    expect(screen.getByText('Ochiq')).toBeInTheDocument();
    rerender(<AnswersStateBadge state="score_only" />);
    expect(screen.getByText('Faqat ball')).toBeInTheDocument();
  });
});

describe('RankBadge', () => {
  it('top-3: medal matni ekran o‘quvchiga, raqam ko‘rinadi; 4+: oddiy', () => {
    const { container, rerender } = render(<RankBadge rank={1} />);
    expect(container).toHaveTextContent("1-o'rin, oltin medal");
    expect(container.querySelector('svg')).toBeInTheDocument();
    rerender(<RankBadge rank={3} />);
    expect(container).toHaveTextContent("3-o'rin, bronza medal");
    rerender(<RankBadge rank={7} />);
    expect(container).toHaveTextContent("7-o'rin");
    expect(container).not.toHaveTextContent('medal');
    expect(container.querySelector('svg')).toBeNull();
  });
});

describe('AnswersLockedNotice', () => {
  it('cheklangan: ishlatilgan/qolgan urinish va qayta urinish havolasi', () => {
    wrap(<AnswersLockedNotice revealCondition="attempts_exhausted_or_test_completed" test={{ max_attempts: 3, my_attempts_count: 1 }} testId={5} />);
    const box = screen.getByTestId('answers-locked');
    expect(box).toHaveTextContent("urinishlaringiz tugagach yoki o'qituvchi testni yakunlagach ochiladi");
    expect(box).toHaveTextContent('1 / 3 ishlatilgan');
    expect(box).toHaveTextContent('yana 2 ta urinishdan keyin');
    expect(within(box).getByRole('link', { name: /Qayta urinish \(qolgan: 2\)/ })).toHaveAttribute('href', '/student/tests/5');
  });
  it('cheksiz: faqat o‘qituvchi yakunlagach', () => {
    wrap(<AnswersLockedNotice revealCondition="attempts_exhausted_or_test_completed" test={{ max_attempts: 0, my_attempts_count: 2 }} testId={5} />);
    expect(screen.getByTestId('answers-locked')).toHaveTextContent('urinishlar soni cheksiz');
    expect(screen.getByTestId('answers-locked')).not.toHaveTextContent('urinishlaringiz tugagach');
    expect(screen.getByRole('link', { name: 'Qayta urinish' })).toBeInTheDocument();
  });
  it('test ma‘lumoti yo‘q: taxmin qilinmaydi', () => {
    wrap(<AnswersLockedNotice revealCondition="attempts_exhausted_or_test_completed" test={null} testId={5} />);
    const box = screen.getByTestId('answers-locked');
    expect(box).not.toHaveTextContent('ishlatilgan');
    expect(box).not.toHaveTextContent('cheksiz');
    expect(box).toHaveTextContent('hozircha yopiq');
  });
  it('noma‘lum sabab kodi: umumiy matn; urinish tugagan bo‘lsa qayta urinish havolasi yo‘q', () => {
    wrap(<AnswersLockedNotice revealCondition="x" test={{ max_attempts: 2, my_attempts_count: 2 }} testId={5} />);
    expect(screen.queryByRole('link', { name: /Qayta urinish/ })).toBeNull();
  });
  it('axe', async () => {
    const { container } = wrap(<AnswersLockedNotice revealCondition="attempts_exhausted_or_test_completed" test={{ max_attempts: 3, my_attempts_count: 1 }} testId={5} />);
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('AttemptNav', () => {
  const list = [1, 2, 3].map((n) => ({ id: n * 10, attempt_number: n }));
  it('o‘rtadagi urinish: ikkala havola + o‘rin', async () => {
    const { container } = wrap(<AttemptNav nav={neighbours(list, 20)} />);
    expect(screen.getByRole('navigation', { name: /Urinishlar orasida/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Oldingi urinish: 1-urinish' })).toHaveAttribute('href', '/student/results/10');
    expect(screen.getByRole('link', { name: 'Keyingi urinish: 3-urinish' })).toHaveAttribute('href', '/student/results/30');
    expect(container).toHaveTextContent('2 / 3 urinish');
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
  it('birinchi: oldingi — o‘chirilgan matn (havola emas)', () => {
    wrap(<AttemptNav nav={neighbours(list, 10)} />);
    expect(screen.queryByRole('link', { name: /Oldingi/ })).toBeNull();
    expect(screen.getByText('Oldingi urinish').closest('span[aria-disabled="true"]')).toBeInTheDocument();
  });
  it('1 ta urinish yoki noma‘lum — hech narsa chizilmaydi', () => {
    const { container, rerender } = wrap(<AttemptNav nav={neighbours([list[0]], 10)} />);
    expect(container).toBeEmptyDOMElement();
    rerender(
      <MemoryRouter>
        <AttemptNav nav={null} />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

const detailedQ = (id, correct, extra = {}) => ({
  question_id: id,
  text: `Savol matni ${id}`,
  question_type: 'single',
  points: 2,
  points_earned: correct ? 2 : 0,
  is_correct: correct,
  selected_choices: correct ? [id * 10 + 1] : [id * 10 + 2],
  correct_choices: [{ id: id * 10 + 1, text: `To'g'ri variant ${id}` }],
  has_formula: false,
  image: null,
  choices: [
    { id: id * 10 + 1, text: `To'g'ri variant ${id}`, is_correct: true, selected: correct },
    { id: id * 10 + 2, text: `Xato variant ${id}`, is_correct: false, selected: !correct },
  ],
  ...extra,
});
const cutDetail = (q) => {
  const { choices, has_formula, image, ...rest } = q; // eslint-disable-line no-unused-vars
  return rest;
};

describe('AnswerReview', () => {
  it('detailed: belgi + matn; tanlangan noto‘g‘ri va to‘g‘ri javob alohida belgilanadi', async () => {
    const { container } = render(<AnswerReview level="detailed" questions={[detailedQ(1, true), detailedQ(2, false)]} />);
    const cards = screen.getAllByTestId('review-question');
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent('1-savol');
    expect(cards[0]).toHaveTextContent("To'g'ri");
    expect(cards[0]).toHaveTextContent('2 / 2 ball');
    expect(within(cards[0]).getByText('Tanlagansiz')).toBeInTheDocument();
    expect(cards[1]).toHaveTextContent("Noto'g'ri");
    expect(cards[1]).toHaveTextContent('0 / 2 ball');
    expect(cards[1]).toHaveTextContent("Tanlagansiz (noto'g'ri)");
    expect(cards[1]).toHaveTextContent("To'g'ri javob");
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });

  it('"Faqat xatolar" filtri va aria-live e‘loni', async () => {
    const user = userEvent.setup();
    render(<AnswerReview level="detailed" questions={[detailedQ(1, true), detailedQ(2, false), detailedQ(3, false)]} />);
    const sw = screen.getByRole('switch', { name: 'Faqat xatolar (2)' });
    expect(screen.getByRole('status')).toHaveTextContent('3 ta savol');
    await user.click(sw);
    expect(screen.getAllByTestId('review-question')).toHaveLength(2);
    expect(screen.getByRole('status')).toHaveTextContent('2 ta xato savol');
    // raqamlash asl tartibni saqlaydi
    expect(screen.getAllByTestId('review-question')[0]).toHaveTextContent('2-savol');
  });

  it('xato yo‘q + filtr: tushuntirish', async () => {
    const user = userEvent.setup();
    render(<AnswerReview level="detailed" questions={[detailedQ(1, true)]} />);
    await user.click(screen.getByRole('switch'));
    expect(screen.getByRole('note')).toHaveTextContent("Xato javoblar yo'q");
  });

  it('javobsiz savol: "javob bermagansiz"', () => {
    render(<AnswerReview level="detailed" questions={[detailedQ(1, false, { selected_choices: [], choices: [{ id: 11, text: 'A', is_correct: true, selected: false }, { id: 12, text: 'B', is_correct: false, selected: false }] })]} />);
    expect(screen.getByText('Bu savolga javob bermagansiz.')).toBeInTheDocument();
  });

  it('correct_answers darajasi: faqat to‘g‘ri variant matnlari + noto‘g‘ri tanlov soni (matni yo‘q)', async () => {
    const q = cutDetail(detailedQ(1, false));
    const { container } = render(<AnswerReview level="correct_answers" questions={[q, cutDetail(detailedQ(2, true))]} />);
    const cards = screen.getAllByTestId('review-question');
    expect(cards[0]).toHaveTextContent("To'g'ri variant 1");
    expect(cards[0]).not.toHaveTextContent('Xato variant');
    expect(cards[0]).toHaveTextContent("Siz 1 ta noto'g'ri variant tanlagansiz");
    expect(cards[1]).toHaveTextContent('Tanlagansiz');
    expect(container).toHaveTextContent("O'qituvchi faqat to'g'ri javoblarni ko'rsatishni tanlagan");
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });

  it('rasm alt matni bilan', () => {
    render(<AnswerReview level="detailed" questions={[detailedQ(1, true, { image: 'http://x/img.png' })]} />);
    expect(screen.getByRole('img', { name: 'Savolga ilova qilingan rasm' })).toHaveAttribute('src', 'http://x/img.png');
  });

  it('formula KaTeX orqali chiziladi', () => {
    const { container } = render(<AnswerReview level="detailed" questions={[detailedQ(1, true, { text: 'Hisoblang: $x^2$' })]} />);
    expect(container.querySelector('.katex')).toBeInTheDocument();
  });
});

describe('ProgressChart', () => {
  const mk = (n) =>
    progressPoints(Array.from({ length: n }, (_, i) => ({ id: i + 1, test: 1, test_title: 'Algebra', attempt_number: i + 1, percentage: 10 * (i + 1), finished_at: `2026-02-${String(i + 1).padStart(2, '0')}T09:30:00Z` }))).points;

  it('role=img aria-label barcha nuqtalar qiymatlari bilan', async () => {
    const { container } = render(<ProgressChart points={mk(3)} description="Izoh" />);
    const img = screen.getByRole('img');
    const label = img.getAttribute('aria-label');
    expect(label).toContain('3 ta urinish');
    expect(label).toContain('10%');
    expect(label).toContain('30%');
    expect(label).toContain('1-urinish');
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });

  it('"Jadval ko‘rinishi": sana, test, urinish, natija', async () => {
    const user = userEvent.setup();
    render(<ProgressChart points={mk(3)} />);
    await user.click(screen.getByRole('button', { name: /jadval ko'rinishi/i }));
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    expect(within(table).getByRole('row', { name: /Algebra 2-urinish 20%/ })).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('2 tadan kam nuqta: tushuntirish, grafik va jadval tugmasi yo‘q', () => {
    const { rerender } = render(<ProgressChart points={mk(1)} />);
    expect(screen.getByText('Grafik uchun kamida 2 ta urinish kerak')).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    rerender(<ProgressChart points={[]} />);
    expect(screen.getByText('Grafik uchun kamida 2 ta urinish kerak')).toBeInTheDocument();
  });

  it('50 nuqta: barcha qiymatlar jadvalda', async () => {
    const user = userEvent.setup();
    render(<ProgressChart points={mk(50)} />);
    await user.click(screen.getByRole('button', { name: /jadval ko'rinishi/i }));
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(51);
  });
});
