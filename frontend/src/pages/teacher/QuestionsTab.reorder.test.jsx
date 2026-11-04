import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import QuestionsTab from './QuestionsTab';
import * as testsApi from '../../api/tests';
import * as questionsApi from '../../api/questions';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/tests', () => ({
  listTestQuestions: vi.fn(),
  reorderTestQuestions: vi.fn(),
  getAnswerKeySummary: vi.fn(() => Promise.resolve({ needs_answers_count: 0, total: 0, pending_question_ids: [] })),
}));
vi.mock('../../api/questions', () => ({
  createQuestion: vi.fn(),
  updateQuestion: vi.fn(),
  deleteQuestion: vi.fn(),
  duplicateQuestion: vi.fn(),
  uploadQuestionImage: vi.fn(),
  deleteQuestionImage: vi.fn(),
  importQuestions: vi.fn(),
  IMPORT_TEMPLATE_URL: '/questions/import/template/',
  exportUrl: (id) => `/questions/export/${id}/`,
}));
vi.mock('../../api/download', () => ({ downloadFile: vi.fn() }));

const teacher = makeUser('teacher', { id: 7 });
const Q = (id) => ({
  id,
  question_type: 'single',
  text: `Savol ${id}`,
  difficulty: 'medium',
  points: 1,
  image: null,
  has_formula: false,
  choices: [
    { id: id * 10 + 1, text: 'A', is_correct: true, order: 0 },
    { id: id * 10 + 2, text: 'B', is_correct: false, order: 1 },
  ],
});
let rows;
const renderTab = (test = { id: 5, test_code: 'BM-AAA111', status: 'draft', questions_count: 3 }) => {
  const onChanged = vi.fn();
  const utils = renderPage(
    <>
      <QuestionsTab test={test} onChanged={onChanged} />
      <Toaster />
    </>,
    { user: teacher },
  );
  return { ...utils, onChanged };
};
const items = () => screen.getAllByTestId('reorder-item').map((li) => li.querySelector('.reorder__text').textContent);

beforeEach(() => {
  vi.clearAllMocks();
  rows = [Q(1), Q(2), Q(3)];
  testsApi.listTestQuestions.mockImplementation(() => Promise.resolve(page(rows)));
});

describe('QuestionsTab: tartiblash', () => {
  it('yuqoriga/pastga tugmalari mahalliy tartibni o‘zgartiradi, canlı e‘lon, chegarada tugma o‘chadi; saqlashda butun permutatsiya yuboriladi', async () => {
    const user = userEvent.setup();
    testsApi.reorderTestQuestions.mockResolvedValue({ order: [2, 1, 3] });
    renderTab();
    await screen.findAllByTestId('question-card');
    await user.click(screen.getByRole('button', { name: "Tartibni o'zgartirish" }));
    await screen.findAllByTestId('reorder-item');
    expect(items()).toEqual(['Savol 1', 'Savol 2', 'Savol 3']);
    expect(screen.getByRole('button', { name: "1-savolni yuqoriga ko'chirish" })).toBeDisabled();
    expect(screen.getByRole('button', { name: "3-savolni pastga ko'chirish" })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Tartibni saqlash' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: "2-savolni yuqoriga ko'chirish" }));
    expect(items()).toEqual(['Savol 2', 'Savol 1', 'Savol 3']);
    expect(document.body).toHaveTextContent("2-o'rindagi savol 1-o'ringa ko'chirildi");
    expect(screen.getByRole('button', { name: 'Tartibni saqlash' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Tartibni saqlash' }));
    await waitFor(() => expect(testsApi.reorderTestQuestions).toHaveBeenCalledWith(5, [2, 1, 3]));
    expect(await screen.findByText('Savollar tartibi saqlandi')).toBeInTheDocument();
    expect(screen.queryByTestId('reorder-item')).toBeNull(); // ro'yxat rejimiga qaytdi
  });

  it('Bekor qilish: o‘zgarish bo‘lmasa darhol; bo‘lsa tasdiq so‘raladi va API chaqirilmaydi', async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findAllByTestId('question-card');
    await user.click(screen.getByRole('button', { name: "Tartibni o'zgartirish" }));
    await screen.findAllByTestId('reorder-item');
    await user.click(screen.getByRole('button', { name: "1-savolni pastga ko'chirish" }));
    await user.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    const dialog = await screen.findByRole('dialog', { name: /bekor qilinsinmi/i });
    await user.click(within(dialog).getByRole('button', { name: 'Tahrirni davom ettirish' }));
    expect(items()).toEqual(['Savol 2', 'Savol 1', 'Savol 3']);
    await user.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Ha, bekor qilish' }));
    await waitFor(() => expect(screen.queryByTestId('reorder-item')).toBeNull());
    expect(testsApi.reorderTestQuestions).not.toHaveBeenCalled();
  });

  it('409 test_not_draft / 400 invalid_order: tushunarli xabar va ro‘yxat serverdan qayta yuklanadi', async () => {
    const user = userEvent.setup();
    testsApi.reorderTestQuestions.mockRejectedValue(apiError(400, { detail: 'Savollar ro‘yxati mos emas.', code: 'invalid_order' }));
    renderTab();
    await screen.findAllByTestId('question-card');
    await user.click(screen.getByRole('button', { name: "Tartibni o'zgartirish" }));
    await screen.findAllByTestId('reorder-item');
    const loadsBefore = testsApi.listTestQuestions.mock.calls.length;
    rows = [Q(3), Q(1)]; // server holati o'zgargan
    await user.click(screen.getByRole('button', { name: "1-savolni pastga ko'chirish" }));
    await user.click(screen.getByRole('button', { name: 'Tartibni saqlash' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Savollar ro‘yxati mos emas.');
    expect(alert).toHaveTextContent('serverdan qayta yuklandi');
    await waitFor(() => expect(items()).toEqual(['Savol 3', 'Savol 1']));
    expect(testsApi.listTestQuestions.mock.calls.length).toBeGreaterThan(loadsBefore);
    expect(screen.getByRole('button', { name: 'Tartibni saqlash' })).toBeDisabled();
  });

  it('draft bo‘lmagan testda tartiblash va nusxalash tugmalari yo‘q, izoh bor', async () => {
    renderTab({ id: 5, test_code: 'BM-AAA111', status: 'active', questions_count: 3 });
    await screen.findAllByTestId('question-card');
    expect(screen.queryByRole('button', { name: "Tartibni o'zgartirish" })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Nusxa:/ })).toBeNull();
    expect(screen.getByRole('note')).toHaveTextContent('Tartiblash va nusxalash ham faqat qoralamada');
  });

  it('bitta savol bo‘lsa "Tartibni o‘zgartirish" ko‘rinmaydi', async () => {
    rows = [Q(1)];
    renderTab({ id: 5, test_code: 'BM-AAA111', status: 'draft', questions_count: 1 });
    await screen.findAllByTestId('question-card');
    expect(screen.queryByRole('button', { name: "Tartibni o'zgartirish" })).toBeNull();
  });

  it('tartiblash oynasi: axe 0 violation', async () => {
    const user = userEvent.setup();
    const { container } = renderTab();
    await screen.findAllByTestId('question-card');
    await user.click(screen.getByRole('button', { name: "Tartibni o'zgartirish" }));
    await screen.findAllByTestId('reorder-item');
    expect(formatViolations(await axeViolations(container))).toBe('');
  });
});

describe('QuestionsTab: savol nusxalash', () => {
  it('"Nusxa" API ni chaqiradi, toast, ro‘yxat yangilanadi va yangi savol kartasiga fokus', async () => {
    const user = userEvent.setup();
    questionsApi.duplicateQuestion.mockImplementation(() => {
      rows = [...rows, Q(9)];
      return Promise.resolve(Q(9));
    });
    renderTab();
    await screen.findAllByTestId('question-card');
    await user.click(screen.getByRole('button', { name: 'Nusxa: 2-savol' }));
    expect(questionsApi.duplicateQuestion).toHaveBeenCalledWith(2);
    expect(await screen.findByText(/Savol nusxalandi/)).toBeInTheDocument();
    await waitFor(() => expect(document.getElementById('qcard-9')).toBe(document.activeElement));
  });

  it('nusxalash xatosi (409 test_not_draft) toast bilan ko‘rsatiladi', async () => {
    const user = userEvent.setup();
    questionsApi.duplicateQuestion.mockRejectedValue(apiError(409, { detail: 'Test qoralama emas.', code: 'test_not_draft' }));
    renderTab();
    await screen.findAllByTestId('question-card');
    await user.click(screen.getByRole('button', { name: 'Nusxa: 1-savol' }));
    expect(await screen.findByText(/Nusxalanmadi: Test qoralama emas\./)).toBeInTheDocument();
  });
});
