import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import QuestionsTab from './QuestionsTab';
import * as banksApi from '../../api/banks';
import * as testsApi from '../../api/tests';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/banks', () => ({ listBanks: vi.fn(), listBankQuestions: vi.fn(), addBankToTest: vi.fn() }));
vi.mock('../../api/tests', () => ({
  listTestQuestions: vi.fn(),
  getAnswerKeySummary: vi.fn().mockResolvedValue({ needs_answers_count: 0 }),
}));
vi.mock('../../api/questions', () => ({
  createQuestion: vi.fn(),
  updateQuestion: vi.fn(),
  deleteQuestion: vi.fn(),
  uploadQuestionImage: vi.fn(),
  deleteQuestionImage: vi.fn(),
  importQuestions: vi.fn(),
  IMPORT_TEMPLATE_URL: '/t',
  exportUrl: (id) => `/e/${id}`,
}));
vi.mock('../../api/download', () => ({ downloadFile: vi.fn() }));

const teacher = makeUser('teacher', { id: 7 });
const TEST = { id: 5, title: 'Algebra', test_code: 'BM-AAA111', status: 'draft', questions_count: 0 };
const BANKS = page([
  { id: 3, name: 'Algebra bank', subject_name: 'Matematika', questions_count: 25 },
  { id: 4, name: 'Fizika bank', subject_name: 'Fizika', questions_count: 0 },
]);
const BQ = (id) => ({ id, question_type: 'single', text: `Bank savol ${id}`, points: 2, difficulty: 'easy', choices: [] });
const lastQ = () => banksApi.listBankQuestions.mock.calls.at(-1);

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
const open = async (user) => {
  await user.click(screen.getByRole('button', { name: "Bankdan qo'shish" }));
  return screen.findByRole('dialog', { name: "Bankdan savol qo'shish" });
};

beforeEach(() => {
  vi.clearAllMocks();
  testsApi.listTestQuestions.mockResolvedValue(page([]));
  banksApi.listBanks.mockResolvedValue(BANKS);
  banksApi.listBankQuestions.mockImplementation(() => Promise.resolve(page([BQ(1), BQ(2), BQ(3)], { count: 25 })));
});

describe('Bankdan qo‘shish (test tafsilotidagi Savollar tabi)', () => {
  it('tugma faqat draft testda bor', async () => {
    const { unmount } = renderTab();
    expect(await screen.findByRole('button', { name: "Bankdan qo'shish" })).toBeInTheDocument();
    unmount();
    renderTab({ ...TEST, status: 'active' });
    await screen.findByText(/qoralama holatidagi testda/);
    expect(screen.queryByRole('button', { name: "Bankdan qo'shish" })).toBeNull();
  });

  it('bank tanlash -> savollar (sahifalangan) -> tanlab qo‘shish', async () => {
    const user = userEvent.setup();
    banksApi.addBankToTest.mockResolvedValue({ added: 2, question_ids: [9, 10] });
    renderTab();
    await screen.findByRole('button', { name: "Bankdan qo'shish" });
    const dialog = await open(user);
    expect(within(dialog).getByRole('button', { name: "Qo'shish" })).toBeDisabled();
    await within(dialog).findByRole('option', { name: /Algebra bank/ });
    expect(within(dialog).queryByText('Bank savol 1')).toBeNull();
    await user.selectOptions(within(dialog).getByLabelText('Savol banki'), 'Algebra bank — Matematika (25 ta savol)');
    expect(await within(dialog).findByText('Bank savol 1')).toBeInTheDocument();
    expect(lastQ()[0]).toBe('3');
    expect(lastQ()[1]).toEqual({ page: 1, page_size: 10, search: '' });
    await user.click(within(dialog).getByRole('checkbox', { name: /Bank savol 1/ }));
    await user.click(within(dialog).getByRole('checkbox', { name: /Bank savol 3/ }));
    expect(within(dialog).getByText('Tanlangan: 2 ta')).toBeInTheDocument();
    // sahifa almashganda tanlov saqlanadi
    await user.click(within(dialog).getByRole('button', { name: 'Sahifa 2' }));
    await waitFor(() => expect(lastQ()[1].page).toBe(2));
    expect(within(dialog).getByText('Tanlangan: 2 ta')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: "Qo'shish (2)" }));
    await waitFor(() => expect(banksApi.addBankToTest).toHaveBeenCalledWith('3', { testId: 5, questionIds: [1, 3] }));
    expect(await screen.findByText("2 ta savol bankdan qo'shildi")).toBeInTheDocument();
    expect(onChanged).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('qidiruv bank savollarini filtrlaydi va 1-sahifaga qaytaradi; "sahifadagi hammasi"', async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findByRole('button', { name: "Bankdan qo'shish" });
    const dialog = await open(user);
    await within(dialog).findByRole('option', { name: /Algebra bank/ });
    await user.selectOptions(within(dialog).getByLabelText('Savol banki'), 'Algebra bank — Matematika (25 ta savol)');
    await within(dialog).findByText('Bank savol 1');
    await user.click(within(dialog).getByRole('checkbox', { name: 'Shu sahifadagi hammasini tanlash' }));
    expect(within(dialog).getByText('Tanlangan: 3 ta')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('searchbox', { name: 'Bank savollarini qidirish' }), 'teng');
    await waitFor(() => expect(lastQ()[1].search).toBe('teng'));
    expect(lastQ()[1].page).toBe(1);
  });

  it('bank o‘zgarsa tanlov tozalanadi', async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findByRole('button', { name: "Bankdan qo'shish" });
    const dialog = await open(user);
    await within(dialog).findByRole('option', { name: /Fizika bank/ });
    await user.selectOptions(within(dialog).getByLabelText('Savol banki'), 'Algebra bank — Matematika (25 ta savol)');
    await user.click(await within(dialog).findByRole('checkbox', { name: /Bank savol 1/ }));
    await user.selectOptions(within(dialog).getByLabelText('Savol banki'), 'Fizika bank — Fizika (0 ta savol)');
    await within(dialog).findByText('Bank savol 1');
    expect(within(dialog).getByRole('button', { name: "Qo'shish" })).toBeDisabled();
  });

  it('bank savollari yo‘q -> xabar; banklar yo‘q -> tushuntirish va havola', async () => {
    const user = userEvent.setup();
    banksApi.listBankQuestions.mockResolvedValue(page([]));
    const first = renderTab();
    await screen.findByRole('button', { name: "Bankdan qo'shish" });
    let dialog = await open(user);
    await within(dialog).findByRole('option', { name: /Fizika bank/ });
    await user.selectOptions(within(dialog).getByLabelText('Savol banki'), 'Fizika bank — Fizika (0 ta savol)');
    expect(await within(dialog).findByText("Bu bankda savollar yo'q.")).toBeInTheDocument();
    first.unmount();
    banksApi.listBanks.mockResolvedValue(page([]));
    renderTab();
    await screen.findByRole('button', { name: "Bankdan qo'shish" });
    dialog = await open(user);
    expect(await within(dialog).findByText(/Savol banklaringiz yo'q/)).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Savol banklari' })).toHaveAttribute('href', '/teacher/banks');
  });

  it('409 test_not_draft (boshqa tabda faollashtirilgan) modal ichida; banklar xatosi -> qayta urinish', async () => {
    const user = userEvent.setup();
    banksApi.addBankToTest.mockRejectedValue(apiError(409, { detail: 'Savollarni faqat draft holatdagi testda o\'zgartirish mumkin.', code: 'test_not_draft' }));
    renderTab();
    await screen.findByRole('button', { name: "Bankdan qo'shish" });
    const dialog = await open(user);
    await within(dialog).findByRole('option', { name: /Algebra bank/ });
    await user.selectOptions(within(dialog).getByLabelText('Savol banki'), 'Algebra bank — Matematika (25 ta savol)');
    await user.click(await within(dialog).findByRole('checkbox', { name: /Bank savol 2/ }));
    await user.click(within(dialog).getByRole('button', { name: "Qo'shish (1)" }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/draft holatdagi testda/);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('banklar yuklanmasa xato + qayta urinish', async () => {
    const user = userEvent.setup();
    banksApi.listBanks.mockRejectedValueOnce(apiError(500, '<html>'));
    renderTab();
    await screen.findByRole('button', { name: "Bankdan qo'shish" });
    const dialog = await open(user);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Serverda xatolik');
    await user.click(within(dialog).getByRole('button', { name: /qayta urinish/i }));
    expect(await within(dialog).findByRole('option', { name: /Algebra bank/ })).toBeInTheDocument();
  });

  it('axe', async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findByRole('button', { name: "Bankdan qo'shish" });
    const dialog = await open(user);
    await within(dialog).findByRole('option', { name: /Algebra bank/ });
    await user.selectOptions(within(dialog).getByLabelText('Savol banki'), 'Algebra bank — Matematika (25 ta savol)');
    await within(dialog).findByText('Bank savol 1');
    const v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
