import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import QuestionsTab from './QuestionsTab';
import * as testsApi from '../../api/tests';
import * as questionsApi from '../../api/questions';
import { apiError, deferred, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/tests', () => ({
  listTestQuestions: vi.fn(),
  getAnswerKeySummary: vi.fn(() => Promise.resolve({ needs_answers_count: 0, total: 0, pending_question_ids: [] })),
  getAnswerKey: vi.fn(),
  saveAnswerKey: vi.fn(),
}));
vi.mock('../../api/questions', () => ({
  createQuestion: vi.fn(),
  updateQuestion: vi.fn(),
  deleteQuestion: vi.fn(),
  uploadQuestionImage: vi.fn(),
  deleteQuestionImage: vi.fn(),
  importQuestions: vi.fn(),
  IMPORT_TEMPLATE_URL: '/questions/import/template/',
  exportUrl: (id) => `/questions/export/${id}/`,
}));
vi.mock('../../api/download', () => ({ downloadFile: vi.fn() }));

const teacher = makeUser('teacher', { id: 7 });
const TEST = { id: 5, test_code: 'BM-AAA111', status: 'draft', questions_count: 2 };
const Q = (id, extra = {}) => ({
  id,
  question_type: 'single',
  text: `Savol ${id}`,
  difficulty: 'medium',
  points: 2,
  image: null,
  has_formula: false,
  choices: [
    { id: id * 10 + 1, text: 'Birinchi', is_correct: true, order: 0 },
    { id: id * 10 + 2, text: 'Ikkinchi', is_correct: false, order: 1 },
  ],
  ...extra,
});
const ROWS = [
  Q(1, { text: 'Tenglama $x^2=4$', image: 'http://x/media/q.png', difficulty: 'hard', points: 5 }),
  Q(2, { question_type: 'multiple', difficulty: 'easy' }),
];
const lastParams = () => testsApi.listTestQuestions.mock.calls.at(-1)[1];

let onChanged;
const renderTab = (test = TEST) => {
  onChanged = vi.fn();
  return renderPage(
    <>
      <QuestionsTab test={test} onChanged={onChanged} />
      <Toaster />
    </>,
    { user: teacher },
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  testsApi.listTestQuestions.mockImplementation(() => Promise.resolve(page(ROWS)));
});

describe('QuestionsTab: ro‘yxat', () => {
  it('yuklanish -> savollar: matn (KaTeX), badge’lar, ball, rasm, to‘g‘ri javob belgisi + matni', async () => {
    const d = deferred();
    testsApi.listTestQuestions.mockReturnValueOnce(d.promise);
    renderTab();
    expect(screen.getByRole('status')).toHaveTextContent('Savollar yuklanmoqda');
    d.resolve(page(ROWS));
    const cards = await screen.findAllByTestId('question-card');
    expect(cards).toHaveLength(2);
    const first = cards[0];
    expect(first.querySelector('.katex')).not.toBeNull();
    expect(within(first).getByText('Bitta javob')).toBeInTheDocument();
    expect(within(first).getByText('Qiyin')).toBeInTheDocument();
    expect(within(first).getByText('5 ball')).toBeInTheDocument();
    expect(within(first).getByAltText('Savolga ilova qilingan rasm')).toHaveAttribute('src', 'http://x/media/q.png');
    // to'g'ri variant faqat rang bilan emas: matn tegi
    expect(within(first).getAllByText("To'g'ri javob")).toHaveLength(1);
    expect(within(cards[1]).getByText("Ko'p javobli")).toBeInTheDocument();
    expect(within(first).getAllByRole('listitem').length).toBe(2);
    expect(testsApi.listTestQuestions.mock.calls[0][0]).toBe(5);
  });

  it('raqamlash sahifa bo‘yicha davom etadi', async () => {
    testsApi.listTestQuestions.mockResolvedValue(page([Q(21), Q(22)], { count: 45 }));
    const user = userEvent.setup();
    renderTab();
    await screen.findByText('Savol 21');
    await user.click(screen.getByRole('button', { name: 'Sahifa 2' }));
    await waitFor(() => expect(lastParams().page).toBe(2));
    const cards = await screen.findAllByTestId('question-card');
    expect(within(cards[0]).getByText('21.')).toBeInTheDocument();
  });

  it('bo‘sh (draft): yo‘l-yo‘riq; filtr bilan bo‘sh: "Hech narsa topilmadi"', async () => {
    testsApi.listTestQuestions.mockResolvedValueOnce(page([]));
    const user = userEvent.setup();
    renderTab();
    expect(await screen.findByText("Bu testda hali savollar yo'q")).toBeInTheDocument();
    expect(screen.getByText(/Savol qo'shish" tugmasi bilan/)).toBeInTheDocument();
    testsApi.listTestQuestions.mockResolvedValueOnce(page([]));
    await user.selectOptions(screen.getByLabelText('Tur bo\'yicha'), "Ko'p javobli");
    expect(await screen.findByText('Hech narsa topilmadi')).toBeInTheDocument();
  });

  it('xato: ErrorState va "Qayta urinish"', async () => {
    const user = userEvent.setup();
    testsApi.listTestQuestions.mockRejectedValueOnce(apiError(500, '<html>'));
    renderTab();
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
    await user.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByText('Savol 2')).toBeInTheDocument();
  });

  it('qidiruv va filtrlar so‘rovga o‘tadi, sahifa 1 ga qaytadi', async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findByText('Savol 2');
    expect(testsApi.listTestQuestions.mock.calls[0][1]).toEqual({ page: 1, page_size: 20, search: '', question_type: '', difficulty: '' });
    await user.type(screen.getByRole('searchbox', { name: 'Savollarni qidirish' }), 'tenglama');
    await waitFor(() => expect(lastParams().search).toBe('tenglama'));
    await user.selectOptions(screen.getByLabelText("Tur bo'yicha"), "Rost / Yolg'on");
    await waitFor(() => expect(lastParams().question_type).toBe('true_false'));
    await user.selectOptions(screen.getByLabelText("Qiyinlik bo'yicha"), 'Oson');
    await waitFor(() => expect(lastParams().difficulty).toBe('easy'));
    expect(lastParams().page).toBe(1);
  });

  it('100+ savol: barcha kartalar chiziladi (sahifa hajmi 100)', async () => {
    const many = Array.from({ length: 100 }, (_, i) => Q(i + 1, { text: `Savol $a_${i}$` }));
    testsApi.listTestQuestions.mockResolvedValue(page(many, { count: 140 }));
    const user = userEvent.setup();
    renderTab();
    await screen.findAllByTestId('question-card');
    await user.selectOptions(screen.getByLabelText('Sahifada'), '100 ta');
    await waitFor(() => expect(lastParams().page_size).toBe(100));
    await waitFor(() => expect(screen.getAllByTestId('question-card')).toHaveLength(100));
    expect(screen.getByRole('navigation', { name: 'Savollar sahifalash' })).toHaveTextContent('1–100 / 140');
  });
});

describe('QuestionsTab: draft va draft emas', () => {
  it('draft: qo‘shish, import, tahrirlash va o‘chirish tugmalari bor; eksport ham', async () => {
    renderTab();
    await screen.findByText('Savol 2');
    expect(screen.getByRole('button', { name: "Savol qo'shish" })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Excel / Word'dan import" })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tahrirlash: 1-savol' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "O'chirish: 2-savol" })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Eksport/ })).toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it.each(['active', 'completed'])('%s: o‘zgartirish tugmalari yo‘q, sabab aytilgan, eksport bor', async (status) => {
    renderTab({ ...TEST, status });
    await screen.findByText('Savol 2');
    expect(screen.getByRole('note')).toHaveTextContent("Savollarni faqat qoralama holatidagi testda o'zgartirish mumkin.");
    expect(screen.queryByRole('button', { name: "Savol qo'shish" })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "Excel / Word'dan import" })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Tahrirlash:/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^O'chirish:/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Eksport/ })).toBeInTheDocument();
  });

  it('draft bo‘lmagan bo‘sh testda ham eksport va izoh bor (qo‘shish tavsiyasi yo‘q)', async () => {
    testsApi.listTestQuestions.mockResolvedValueOnce(page([]));
    renderTab({ ...TEST, status: 'active' });
    expect(await screen.findByText("Bu testda hali savollar yo'q")).toBeInTheDocument();
    expect(screen.queryByText(/Savol qo'shish" tugmasi bilan/)).not.toBeInTheDocument();
  });
});

describe('QuestionsTab: amallar', () => {
  it('o‘chirish: tasdiq -> deleteQuestion -> toast, ro‘yxat va sarlavha yangilanadi', async () => {
    const user = userEvent.setup();
    questionsApi.deleteQuestion.mockResolvedValue();
    renderTab();
    await screen.findByText('Savol 2');
    await user.click(screen.getByRole('button', { name: "O'chirish: 2-savol" }));
    const dialog = await screen.findByRole('dialog', { name: "Savolni o'chirish" });
    await user.click(within(dialog).getByRole('button', { name: "Ha, o'chirish" }));
    await waitFor(() => expect(questionsApi.deleteQuestion).toHaveBeenCalledWith(2));
    expect(await screen.findByText("Savol o'chirildi")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(testsApi.listTestQuestions.mock.calls.length).toBeGreaterThan(1));
    expect(onChanged).toHaveBeenCalled();
  });

  it('o‘chirish bekor qilinsa hech narsa yuborilmaydi', async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findByText('Savol 2');
    await user.click(screen.getByRole('button', { name: "O'chirish: 1-savol" }));
    await user.click(await screen.findByRole('button', { name: 'Bekor qilish' }));
    expect(questionsApi.deleteQuestion).not.toHaveBeenCalled();
  });

  it('409 test_not_draft: dialog ichida xabar + maslahat; dialog ochiq', async () => {
    const user = userEvent.setup();
    questionsApi.deleteQuestion.mockRejectedValue(apiError(409, { detail: "Savollarni faqat draft holatdagi testda o'zgartirish mumkin.", code: 'test_not_draft' }));
    renderTab();
    await screen.findByText('Savol 2');
    await user.click(screen.getByRole('button', { name: "O'chirish: 1-savol" }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: "Ha, o'chirish" }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/qoralama holatida bo'lishi kerak/);
  });

  it('oxirgi sahifadagi yagona savol o‘chirilsa oldingi sahifaga o‘tadi', async () => {
    const user = userEvent.setup();
    testsApi.listTestQuestions.mockImplementation((id, params) =>
      Promise.resolve(params.page === 2 ? page([Q(21)], { count: 21 }) : page(Array.from({ length: 20 }, (_, i) => Q(i + 1)), { count: 21 })),
    );
    questionsApi.deleteQuestion.mockResolvedValue();
    renderTab();
    await screen.findByText('Savol 20');
    await user.click(screen.getByRole('button', { name: 'Sahifa 2' }));
    await screen.findByText('Savol 21');
    await user.click(screen.getByRole('button', { name: "O'chirish: 21-savol" }));
    await user.click(await screen.findByRole('button', { name: "Ha, o'chirish" }));
    await waitFor(() => expect(lastParams().page).toBe(1));
  });

  it('"Savol qo‘shish" muharrirni ochadi; "Tahrirlash" mavjud savol bilan', async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findByText('Savol 2');
    await user.click(screen.getByRole('button', { name: "Savol qo'shish" }));
    expect(await screen.findByRole('dialog', { name: "Savol qo'shish" })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Tahrirlash: 2-savol' }));
    const dialog = await screen.findByRole('dialog', { name: 'Savolni tahrirlash' });
    expect(within(dialog).getByRole('textbox', { name: /^Savol matni/ })).toHaveValue('Savol 2');
  });

  it('muharrirda saqlash: toast, ro‘yxat yangilanadi, sarlavha yangilanishi chaqiriladi, oyna yopiladi', async () => {
    const user = userEvent.setup();
    questionsApi.updateQuestion.mockResolvedValue(Q(2));
    renderTab();
    await screen.findByText('Savol 2');
    await user.click(screen.getByRole('button', { name: 'Tahrirlash: 2-savol' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    expect(await screen.findByText('Savol saqlandi')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onChanged).toHaveBeenCalled();
  });

  it('import muvaffaqiyati: toast (soni) va ro‘yxat yangilanadi', async () => {
    const user = userEvent.setup();
    questionsApi.importQuestions.mockResolvedValue({ created: 3, question_ids: [1, 2, 3] });
    renderTab();
    await screen.findByText('Savol 2');
    await user.click(screen.getByRole('button', { name: "Excel / Word'dan import" }));
    const dialog = await screen.findByRole('dialog', { name: "Excel / Word'dan import" });
    await user.upload(within(dialog).getByLabelText('Excel fayl'), new File(['x'], 's.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    await user.click(within(dialog).getByRole('button', { name: /Yuklash$/ }));
    expect(await screen.findByText('3 ta savol import qilindi')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onChanged).toHaveBeenCalled();
  });
});

describe('QuestionsTab: a11y (axe)', () => {
  it('ro‘yxat (draft) va draft emas', async () => {
    const { container, unmount } = renderTab();
    await screen.findByText('Savol 2');
    let v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
    unmount();
    const r = renderTab({ ...TEST, status: 'active' });
    await screen.findByText('Savol 2');
    v = await axeViolations(r.container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
