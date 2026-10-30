import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import TeacherBankDetail from './TeacherBankDetail';
import * as banksApi from '../../api/banks';
import * as testsApi from '../../api/tests';
import * as questionsApi from '../../api/questions';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/banks', () => ({
  getBank: vi.fn(),
  updateBank: vi.fn(),
  deleteBank: vi.fn(),
  listBankQuestions: vi.fn(),
  createBankQuestion: vi.fn(),
  addBankToTest: vi.fn(),
  reorderBankQuestions: vi.fn(),
}));
vi.mock('../../api/tests', () => ({ listTests: vi.fn() }));
vi.mock('../../api/subjects', () => ({ listSubjects: vi.fn().mockResolvedValue({ count: 0, results: [] }), createSubject: vi.fn() }));
vi.mock('../../api/questions', () => ({
  createQuestion: vi.fn(),
  updateQuestion: vi.fn(),
  deleteQuestion: vi.fn(),
  uploadQuestionImage: vi.fn(),
  deleteQuestionImage: vi.fn(),
  importQuestions: vi.fn(),
  importBankQuestions: vi.fn(),
  duplicateQuestion: vi.fn(),
  IMPORT_TEMPLATE_URL: '/questions/import/template/',
}));
vi.mock('../../api/download', () => ({ downloadFile: vi.fn() }));

const teacher = makeUser('teacher', { id: 7 });
const BANK = { id: 3, name: 'Algebra bank', subject: 1, subject_name: 'Matematika', questions_count: 2, created_at: '2026-04-01T10:00:00Z' };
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
const ROWS = [Q(1, { text: 'Tenglama $x^2=4$' }), Q(2, { question_type: 'multiple' }), Q(3)];
const DRAFTS = page([
  { id: 11, title: 'Qoralama A', test_code: 'BM-DRAFT1', status: 'draft', questions_count: 4 },
  { id: 12, title: 'Qoralama B', test_code: 'BM-DRAFT2', status: 'draft', questions_count: 0 },
]);
const lastQ = () => banksApi.listBankQuestions.mock.calls.at(-1)[1];

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.pathname + loc.search}</p>;
}
const renderDetail = () =>
  renderPage(
    <>
      <Routes>
        <Route path="/teacher/banks/:id" element={<TeacherBankDetail />} />
        <Route path="/teacher/banks" element={<Where />} />
      </Routes>
      <Toaster />
    </>,
    { route: '/teacher/banks/3', user: teacher },
  );
const cards = () => screen.getAllByTestId('question-card');

beforeEach(() => {
  vi.clearAllMocks();
  banksApi.getBank.mockResolvedValue(BANK);
  banksApi.listBankQuestions.mockImplementation(() => Promise.resolve(page(ROWS)));
  testsApi.listTests.mockResolvedValue(DRAFTS);
});

describe('TeacherBankDetail: ro‘yxat', () => {
  it('bank sarlavhasi (fan, savollar soni) va savol kartalari (formula, to‘g‘ri belgi)', async () => {
    renderDetail();
    expect(await screen.findByRole('heading', { level: 1, name: 'Algebra bank' })).toBeInTheDocument();
    expect(screen.getByText('2 ta savol')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Savol banki/ })).toHaveAttribute('href', '/teacher/banks');
    await screen.findAllByTestId('question-card');
    expect(cards()).toHaveLength(3);
    expect(cards()[0].querySelector('.katex')).not.toBeNull();
    expect(within(cards()[0]).getByText("To'g'ri javob")).toBeInTheDocument();
    // draft cheklovi yo'q: tahrirlash/o'chirish doim bor
    expect(within(cards()[0]).getByRole('button', { name: 'Tahrirlash: 1-savol' })).toBeInTheDocument();
    expect(banksApi.listBankQuestions.mock.calls[0][0]).toBe('3');
    await waitFor(() => expect(document.title).toBe('Algebra bank — savol banki | BM Examer'));
  });

  it('qidiruv va filtrlar parametrlarda', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findAllByTestId('question-card');
    await user.selectOptions(screen.getByLabelText("Tur bo'yicha"), "Ko'p javobli");
    await waitFor(() => expect(lastQ().question_type).toBe('multiple'));
    await user.selectOptions(screen.getByLabelText("Qiyinlik bo'yicha"), 'Qiyin');
    await waitFor(() => expect(lastQ().difficulty).toBe('hard'));
    await user.type(screen.getByRole('searchbox', { name: 'Bank savollarini qidirish' }), 'teng');
    await waitFor(() => expect(lastQ().search).toBe('teng'));
    expect(lastQ().page).toBe(1);
  });

  it('bo‘sh bank: yo‘l-yo‘riq', async () => {
    banksApi.listBankQuestions.mockResolvedValue(page([]));
    renderDetail();
    expect(await screen.findByText("Bu bankda hali savollar yo'q")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Testga qo'shish/ })).toBeNull();
  });

  it('bank topilmadi (404): xabar, qayta urinish yo‘q; 500: qayta urinish', async () => {
    const user = userEvent.setup();
    banksApi.getBank.mockRejectedValueOnce(apiError(404, { detail: 'x' }));
    const first = renderDetail();
    expect(await screen.findByRole('alert')).toHaveTextContent('Bank topilmadi');
    expect(screen.queryByRole('button', { name: /qayta urinish/i })).toBeNull();
    first.unmount();
    banksApi.getBank.mockRejectedValueOnce(apiError(500, '<html>'));
    renderDetail();
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
    await user.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Algebra bank' })).toBeInTheDocument();
  });
});

describe('TeacherBankDetail: savol CRUD', () => {
  it('Savol qo‘shish: bankka POST (createBankQuestion), formula bilan', async () => {
    const user = userEvent.setup();
    banksApi.createBankQuestion.mockResolvedValue(Q(50));
    renderDetail();
    await screen.findAllByTestId('question-card');
    await user.click(screen.getByRole('button', { name: "Savol qo'shish" }));
    const dialog = await screen.findByRole('dialog', { name: "Savol qo'shish" });
    await user.type(within(dialog).getByRole('textbox', { name: /^Savol matni/ }), 'Hisoblang $x^2$');
    await user.type(within(dialog).getByLabelText('A varianti'), 'Birinchi');
    await user.type(within(dialog).getByLabelText('B varianti'), 'Ikkinchi');
    await user.type(within(dialog).getByLabelText('C varianti'), 'Uchinchi');
    await user.type(within(dialog).getByLabelText('D varianti'), 'Tortinchi');
    await user.click(within(dialog).getAllByRole('radio', { name: /varianti to'g'ri/ })[0]);
    await user.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(banksApi.createBankQuestion).toHaveBeenCalledTimes(1));
    expect(banksApi.createBankQuestion.mock.calls[0][0]).toBe(3);
    expect(banksApi.createBankQuestion.mock.calls[0][1]).toMatchObject({ text: "Hisoblang $x^2$", has_formula: true });
    expect(questionsApi.createQuestion).not.toHaveBeenCalled();
    expect(await screen.findByText("Savol bankka qo'shildi")).toBeInTheDocument();
  });

  it('Tahrirlash: PATCH /questions/{id}/', async () => {
    const user = userEvent.setup();
    questionsApi.updateQuestion.mockResolvedValue(Q(2));
    renderDetail();
    await screen.findAllByTestId('question-card');
    await user.click(within(cards()[1]).getByRole('button', { name: 'Tahrirlash: 2-savol' }));
    const dialog = await screen.findByRole('dialog', { name: 'Savolni tahrirlash' });
    const text = within(dialog).getByRole('textbox', { name: /^Savol matni/ });
    await user.clear(text);
    await user.type(text, 'Yangi matn');
    await user.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(questionsApi.updateQuestion).toHaveBeenCalledTimes(1));
    expect(questionsApi.updateQuestion.mock.calls[0][0]).toBe(2);
    expect(questionsApi.updateQuestion.mock.calls[0][1].text).toBe('Yangi matn');
  });

  it('O‘chirish: tasdiq + DELETE, tanlov tozalanadi', async () => {
    const user = userEvent.setup();
    questionsApi.deleteQuestion.mockResolvedValue({});
    renderDetail();
    await screen.findAllByTestId('question-card');
    await user.click(within(cards()[0]).getByRole('checkbox'));
    await user.click(within(cards()[0]).getByRole('button', { name: "O'chirish: 1-savol" }));
    await user.click(await screen.findByRole('button', { name: "Ha, o'chirish" }));
    await waitFor(() => expect(questionsApi.deleteQuestion).toHaveBeenCalledWith(1));
    expect(await screen.findByText("Savol o'chirildi")).toBeInTheDocument();
    expect(screen.getByText('Tanlangan: 0 ta')).toBeInTheDocument();
  });

  it('Excel import: bank_id bilan (importBankQuestions)', async () => {
    const user = userEvent.setup();
    questionsApi.importBankQuestions.mockResolvedValue({ created: 4, question_ids: [] });
    renderDetail();
    await screen.findAllByTestId('question-card');
    await user.click(screen.getByRole('button', { name: "Excel / Word'dan import" }));
    const dialog = await screen.findByRole('dialog');
    const file = new File(['x'], 'q.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    await user.upload(within(dialog).getByLabelText(/Excel fayl/), file);
    await user.click(within(dialog).getByRole('button', { name: 'Yuklash' }));
    await waitFor(() => expect(questionsApi.importBankQuestions).toHaveBeenCalledWith(3, file));
    expect(questionsApi.importQuestions).not.toHaveBeenCalled();
    expect(await screen.findByText('4 ta savol import qilindi')).toBeInTheDocument();
  });
});

describe('TeacherBankDetail: tanlash va Testga qo‘shish', () => {
  it('katak, "hammasini tanlash", hisoblagich, tozalash; tanlovsiz tugma o‘chiq', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findAllByTestId('question-card');
    const add = screen.getByRole('button', { name: "Testga qo'shish" });
    expect(add).toBeDisabled();
    await user.click(within(cards()[0]).getByRole('checkbox', { name: '1-savolni tanlash' }));
    expect(screen.getByText('Tanlangan: 1 ta')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Testga qo'shish (1)" })).toBeEnabled();
    await user.click(screen.getByRole('checkbox', { name: 'Shu sahifadagi hammasini tanlash' }));
    expect(screen.getByText('Tanlangan: 3 ta')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Shu sahifadagi hammasini tanlash' }));
    expect(screen.getByText('Tanlangan: 0 ta')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Shu sahifadagi hammasini tanlash' }));
    await user.click(screen.getByRole('button', { name: 'Tanlovni tozalash' }));
    expect(screen.getByText('Tanlangan: 0 ta')).toBeInTheDocument();
  });

  it('modal: faqat DRAFT testlar so‘raladi; tanlab qo‘shish -> add-to-test, natija va testga havola', async () => {
    const user = userEvent.setup();
    banksApi.addBankToTest.mockResolvedValue({ added: 2, question_ids: [101, 102] });
    renderDetail();
    await screen.findAllByTestId('question-card');
    await user.click(within(cards()[0]).getByRole('checkbox'));
    await user.click(within(cards()[2]).getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: "Testga qo'shish (2)" }));
    const dialog = await screen.findByRole('dialog', { name: "Testga qo'shish" });
    expect(testsApi.listTests.mock.calls[0][0]).toMatchObject({ status: 'draft' });
    expect(dialog).toHaveTextContent('2 ta savol');
    // tanlamasdan yuborilsa
    await user.click(within(dialog).getByRole('button', { name: "Qo'shish (2)" }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Avval testni tanlang');
    expect(banksApi.addBankToTest).not.toHaveBeenCalled();
    await within(dialog).findByRole('option', { name: /Qoralama A/ });
    await user.selectOptions(within(dialog).getByLabelText('Qoralama test'), 'Qoralama A (BM-DRAFT1) — 4 ta savol');
    await user.click(within(dialog).getByRole('button', { name: "Qo'shish (2)" }));
    await waitFor(() => expect(banksApi.addBankToTest).toHaveBeenCalledWith(3, { testId: 11, questionIds: [1, 3] }));
    expect(await within(dialog).findByText(/2 ta savol/, { selector: 'strong' })).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: /Qoralama A testini ochish/ })).toHaveAttribute('href', '/teacher/tests/11');
    expect(screen.getByText('Tanlangan: 0 ta')).toBeInTheDocument();
  });

  it('409 test_not_draft xabari modal ichida (maslahat bilan)', async () => {
    const user = userEvent.setup();
    banksApi.addBankToTest.mockRejectedValue(apiError(409, { detail: "Savollarni faqat draft holatdagi testda o'zgartirish mumkin.", code: 'test_not_draft' }));
    renderDetail();
    await screen.findAllByTestId('question-card');
    await user.click(within(cards()[0]).getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: "Testga qo'shish (1)" }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('option', { name: /Qoralama A/ });
    await user.selectOptions(within(dialog).getByLabelText('Qoralama test'), 'Qoralama A (BM-DRAFT1) — 4 ta savol');
    await user.click(within(dialog).getByRole('button', { name: "Qo'shish (1)" }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/draft holatdagi testda.*qoralama holatida bo'lishi kerak/);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('draft test yo‘q: tushuntirish va yangi test havolasi, qo‘shish tugmasi o‘chiq', async () => {
    const user = userEvent.setup();
    testsApi.listTests.mockResolvedValue(page([]));
    renderDetail();
    await screen.findAllByTestId('question-card');
    await user.click(within(cards()[0]).getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: "Testga qo'shish (1)" }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(/Qoralama holatidagi testingiz yo'q/)).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'yangi test yarating' })).toHaveAttribute('href', '/teacher/tests/new');
    expect(within(dialog).getByRole('button', { name: "Qo'shish (1)" })).toBeDisabled();
  });
});

describe('TeacherBankDetail: bank amallari', () => {
  it('bankni o‘chirish: tasdiq, DELETE va ro‘yxatga qaytish', async () => {
    const user = userEvent.setup();
    banksApi.deleteBank.mockResolvedValue({});
    renderDetail();
    await screen.findByRole('heading', { level: 1, name: 'Algebra bank' });
    await user.click(screen.getByRole('button', { name: "O'chirish" }));
    const dialog = await screen.findByRole('dialog', { name: "Bankni o'chirish" });
    await user.click(within(dialog).getByRole('button', { name: "Ha, o'chirish" }));
    await waitFor(() => expect(banksApi.deleteBank).toHaveBeenCalledWith(3));
    expect(await screen.findByTestId('where')).toHaveTextContent('/teacher/banks');
  });

  it('bankni tahrirlash', async () => {
    const user = userEvent.setup();
    banksApi.updateBank.mockResolvedValue({ ...BANK, name: 'Yangi nom' });
    renderDetail();
    await screen.findByRole('heading', { level: 1, name: 'Algebra bank' });
    await user.click(screen.getByRole('button', { name: 'Tahrirlash' }));
    const dialog = await screen.findByRole('dialog', { name: 'Bankni tahrirlash' });
    const name = within(dialog).getByLabelText(/Nomi/);
    await user.clear(name);
    await user.type(name, 'Yangi nom');
    await user.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(banksApi.updateBank).toHaveBeenCalledWith(3, { name: 'Yangi nom' }));
  });
});

describe('TeacherBankDetail: a11y', () => {
  it('axe: sahifa va Testga qo‘shish modali', async () => {
    const user = userEvent.setup();
    const { container } = renderDetail();
    await screen.findAllByTestId('question-card');
    let v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
    await user.click(within(cards()[0]).getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: "Testga qo'shish (1)" }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('option', { name: /Qoralama A/ });
    v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('TeacherBankDetail: tartib va nusxa (Bosqich 10b)', () => {
  beforeEach(() => {
    banksApi.getBank.mockResolvedValue({ ...BANK, questions_count: 3 });
    banksApi.listBankQuestions.mockImplementation(() => Promise.resolve(page(ROWS)));
  });

  it('bank savollarini qayta tartiblash va saqlash (reorderBankQuestions)', async () => {
    const user = userEvent.setup();
    banksApi.reorderBankQuestions.mockResolvedValue({ order: [1, 3, 2] });
    renderDetail();
    await user.click(await screen.findByRole('button', { name: "Tartibni o'zgartirish" }));
    await screen.findAllByTestId('reorder-item');
    await user.click(screen.getByRole('button', { name: "3-savolni yuqoriga ko'chirish" }));
    await user.click(screen.getByRole('button', { name: 'Tartibni saqlash' }));
    await waitFor(() => expect(banksApi.reorderBankQuestions).toHaveBeenCalledWith(3, [1, 3, 2]));
  });

  it('savolni nusxalash bank oxiriga qo‘shadi (duplicateQuestion)', async () => {
    const user = userEvent.setup();
    questionsApi.duplicateQuestion.mockResolvedValue(Q(9));
    renderDetail();
    await screen.findAllByTestId('question-card');
    await user.click(screen.getByRole('button', { name: 'Nusxa: 2-savol' }));
    expect(questionsApi.duplicateQuestion).toHaveBeenCalledWith(2);
    expect(await screen.findByText(/bank oxiriga qo'shildi/)).toBeInTheDocument();
  });
});
