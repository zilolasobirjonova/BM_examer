import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import QuestionsTab from './QuestionsTab';
import * as testsApi from '../../api/tests';
import * as questionsApi from '../../api/questions';
import { page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/tests', () => ({
  listTestQuestions: vi.fn(),
  getAnswerKeySummary: vi.fn(),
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
  importQuestionsWord: vi.fn(),
  IMPORT_TEMPLATE_URL: '/questions/import/template/',
  IMPORT_WORD_TEMPLATE_URL: '/questions/import-word/template/',
  exportUrl: (id) => `/questions/export/${id}/`,
}));
vi.mock('../../api/download', () => ({ downloadFile: vi.fn() }));

const teacher = makeUser('teacher', { id: 7 });
const TEST = { id: 5, test_code: 'BM-AAA111', status: 'draft', questions_count: 2 };
const choices = (id) => [1, 2].map((n, i) => ({ id: id * 10 + n, text: `v${n}`, order: i, is_correct: false }));
const Q = (id, extra = {}) => ({
  id,
  question_type: 'single',
  text: `Savol ${id}`,
  difficulty: 'medium',
  points: 1,
  image: null,
  has_formula: false,
  needs_answer: true,
  choices: choices(id),
  accepted_answers: [],
  ...extra,
});
const ROWS = [Q(1), Q(2, { question_type: 'short_answer', choices: [] })];
const KEY = { test_id: 5, status: 'draft', total: 2, needs_answers_count: 2, questions: ROWS };
const docx = () => new File(['x'], 'savol.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });

const renderTab = (test = TEST, route = '/') =>
  renderPage(
    <>
      <QuestionsTab test={test} onChanged={vi.fn()} />
      <Toaster />
    </>,
    { user: teacher, route },
  );

beforeEach(() => {
  vi.clearAllMocks();
  testsApi.listTestQuestions.mockImplementation(() => Promise.resolve(page(ROWS)));
  testsApi.getAnswerKeySummary.mockResolvedValue({ needs_answers_count: 2, total: 2, pending_question_ids: [1, 2] });
  testsApi.getAnswerKey.mockImplementation(() => Promise.resolve(JSON.parse(JSON.stringify(KEY))));
});

describe('QuestionsTab: javoblar kaliti', () => {
  it('javobsiz savollar: banner (butun test bo‘yicha son), kartada "Javobsiz" nishoni, tugma oynani ochadi', async () => {
    const user = userEvent.setup();
    renderTab();
    const banner = await screen.findByTestId('pending-banner');
    expect(banner).toHaveTextContent('2 ta savolga to\'g\'ri javob belgilanmagan');
    const cards = await screen.findAllByTestId('question-card');
    expect(within(cards[0]).getByText('Javobsiz')).toBeInTheDocument();
    await user.click(within(banner).getByRole('button', { name: 'Javoblarni belgilash' }));
    expect(await screen.findByRole('dialog', { name: 'Javoblar kaliti' })).toBeInTheDocument();
    expect(testsApi.getAnswerKey).toHaveBeenCalledWith(5, expect.anything());
  });

  it('pending yo‘q: banner yo‘q, lekin "Javoblar kaliti" tugmasi bor', async () => {
    testsApi.getAnswerKeySummary.mockResolvedValue({ needs_answers_count: 0, total: 2, pending_question_ids: [] });
    renderTab();
    await screen.findAllByTestId('question-card');
    await waitFor(() => expect(testsApi.getAnswerKeySummary).toHaveBeenCalled());
    expect(screen.queryByTestId('pending-banner')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Javoblar kaliti' })).toBeInTheDocument();
  });

  it('faol testda (o‘zgartirib bo‘lmaydi): banner ham tugma ham yo‘q, summary so‘ralmaydi', async () => {
    renderTab({ ...TEST, status: 'active' });
    await screen.findAllByTestId('question-card');
    expect(testsApi.getAnswerKeySummary).not.toHaveBeenCalled();
    expect(screen.queryByTestId('pending-banner')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Javoblar kaliti' })).not.toBeInTheDocument();
  });

  it('javobsiz Word import tugagach javoblar kaliti AVTOMATIK ochiladi; saqlangach banner yangilanadi', async () => {
    const user = userEvent.setup();
    testsApi.getAnswerKeySummary.mockResolvedValue({ needs_answers_count: 0, total: 2, pending_question_ids: [] });
    questionsApi.importQuestionsWord.mockResolvedValue({
      created: 2,
      question_ids: [1, 2],
      questions: [{ id: 1, order: 1, type: 'single' }, { id: 2, order: 2, type: 'short_answer' }],
      needs_answers_count: 2,
    });
    testsApi.saveAnswerKey.mockResolvedValue({ needs_answers_count: 0, updated: [1] });
    renderTab();
    await screen.findAllByTestId('question-card');
    await user.click(screen.getByRole('button', { name: "Excel / Word'dan import" }));
    await user.click(screen.getByRole('radio', { name: 'Word (.docx)' }));
    await user.upload(screen.getByLabelText('Word fayl'), docx());
    await user.click(screen.getByRole('button', { name: /Yuklash$/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Javoblar kaliti' });
    expect(dialog).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: "Excel / Word'dan import" })).not.toBeInTheDocument();
    // bitta javobni belgilab saqlaymiz
    await user.click(await within(dialog).findByRole('button', { name: /^1-savol: B variant/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(testsApi.saveAnswerKey).toHaveBeenCalledWith(5, [{ question_id: 1, choice_ids: [12] }]));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Javoblar kaliti' })).not.toBeInTheDocument());
  });

  it('javoblari bor import: kalit oynasi ochilmaydi', async () => {
    const user = userEvent.setup();
    testsApi.getAnswerKeySummary.mockResolvedValue({ needs_answers_count: 0, total: 2, pending_question_ids: [] });
    questionsApi.importQuestionsWord.mockResolvedValue({ created: 2, question_ids: [1, 2], needs_answers_count: 0 });
    renderTab();
    await screen.findAllByTestId('question-card');
    await user.click(screen.getByRole('button', { name: "Excel / Word'dan import" }));
    await user.click(screen.getByRole('radio', { name: 'Word (.docx)' }));
    await user.upload(screen.getByLabelText('Word fayl'), docx());
    await user.click(screen.getByRole('button', { name: /Yuklash$/ }));
    await waitFor(() => expect(questionsApi.importQuestionsWord).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole('dialog', { name: "Excel / Word'dan import" })).not.toBeInTheDocument());
    expect(screen.queryByRole('dialog', { name: 'Javoblar kaliti' })).not.toBeInTheDocument();
  });

  it('import yo‘riqnomasida "javobsiz ham yuklash mumkin" tushuntirishi bor (Word rejimi)', async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findAllByTestId('question-card');
    await user.click(screen.getByRole('button', { name: "Excel / Word'dan import" }));
    await user.click(screen.getByRole('radio', { name: 'Word (.docx)' }));
    expect(screen.getByText(/Javoblarsiz ham yuklash mumkin/)).toBeInTheDocument();
  });

  it('a11y: banner bilan tab axe buzilishlarisiz', async () => {
    renderTab();
    await screen.findByTestId('pending-banner');
    await screen.findAllByTestId('question-card');
    expect(formatViolations(await axeViolations(document.body))).toBe('');
  });
});
