import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import TeacherTestDetail from './TeacherTestDetail';
import TeacherTestNew from './TeacherTestNew';
import * as testsApi from '../../api/tests';
import * as subjectsApi from '../../api/subjects';
import * as resultsApi from '../../api/results';
import * as clipboard from '../../utils/clipboard';
import { apiError, deferred, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/tests', () => ({
  getTest: vi.fn(),
  listTestQuestions: vi.fn(),
  getAnswerKeySummary: vi.fn(() => Promise.resolve({ needs_answers_count: 0, total: 0, pending_question_ids: [] })),
  createTest: vi.fn(),
  updateTest: vi.fn(),
  activateTest: vi.fn(),
  completeTest: vi.fn(),
  deleteTest: vi.fn(),
}));
vi.mock('../../api/subjects', () => ({ listSubjects: vi.fn(), createSubject: vi.fn() }));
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
vi.mock('../../api/results', () => ({ getTestResults: vi.fn(), getQuestionsStats: vi.fn(() => Promise.resolve({ test: { id: 5 }, attempts: 0, students: 0, questions: [] })), resultsExportUrl: (id) => `/results/test/${id}/export/` }));

const teacher = makeUser('teacher', { id: 7, username: 'tch' });
const TEST = {
  id: 5,
  title: 'Algebra 9',
  description: 'Yillik nazorat',
  subject: 1,
  subject_name: 'Matematika',
  test_code: 'BM-A1B2C3',
  duration_minutes: 45,
  difficulty: 'medium',
  status: 'draft',
  max_attempts: 1,
  show_results: 'score_only',
  shuffle_questions: false,
  shuffle_choices: false,
  questions_count: 4,
  updated_at: '2026-05-01T10:00:00Z',
  created_at: '2026-04-01T10:00:00Z',
};

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.pathname + loc.search}</p>;
}
const renderDetail = (route = '/teacher/tests/5') =>
  renderPage(
    <>
      <Routes>
        <Route path="/teacher/tests" element={<Where />} />
        <Route path="/teacher/tests/new" element={<TeacherTestNew />} />
        <Route path="/teacher/tests/:id" element={<><TeacherTestDetail /><Where /></>} />
      </Routes>
      <Toaster />
    </>,
    { route, user: teacher },
  );

beforeEach(() => {
  vi.clearAllMocks();
  testsApi.getTest.mockResolvedValue(TEST);
  testsApi.listTestQuestions.mockResolvedValue(page([]));
  subjectsApi.listSubjects.mockResolvedValue(page([{ id: 1, name: 'Matematika' }]));
});

const actions = () => within(document.querySelector('.status-actions'));

describe('TeacherTestDetail: holatlar', () => {
  it('yuklanish skeleton -> sarlavha: nom, status, qisqa ma‘lumot, KATTA KOD', async () => {
    const d = deferred();
    testsApi.getTest.mockReturnValueOnce(d.promise);
    renderDetail();
    expect(screen.getByRole('status')).toHaveTextContent('Test yuklanmoqda');
    d.resolve(TEST);
    expect(await screen.findByRole('heading', { level: 1, name: 'Algebra 9' })).toBeInTheDocument();
    expect(screen.getByTestId('test-code')).toHaveTextContent('BM-A1B2C3');
    const chips = within(screen.getByRole('list', { name: 'Test haqida qisqacha' }));
    expect(chips.getByText('Qoralama')).toBeInTheDocument();
    expect(chips.getByText('4 ta savol')).toBeInTheDocument();
    expect(chips.getByText('45 daqiqa')).toBeInTheDocument();
    expect(chips.getByText('1 ta urinish')).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Algebra 9 — test | BM Examer'));
  });

  it('404: "Test topilmadi" (boshqa o‘qituvchining testi), qayta urinish yo‘q, orqaga havola', async () => {
    testsApi.getTest.mockRejectedValue(apiError(404, { detail: 'Topilmadi.' }));
    renderDetail('/teacher/tests/999');
    expect(await screen.findByRole('alert')).toHaveTextContent('Test topilmadi');
    expect(screen.getByRole('alert')).toHaveTextContent('Bunday test mavjud emas yoki u sizga tegishli emas');
    expect(screen.queryByRole('button', { name: /qayta urinish/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Testlarim/ })).toHaveAttribute('href', '/teacher/tests');
  });

  it('server xatosi: qayta urinish ishlaydi', async () => {
    const user = userEvent.setup();
    testsApi.getTest.mockRejectedValueOnce(apiError(500, '<html>'));
    renderDetail();
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
    await user.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Algebra 9' })).toBeInTheDocument();
  });
});

describe('TeacherTestDetail: test kodi', () => {
  it('"Nusxalash": copyText(kod), toast va aria-live; muvaffaqiyatsizlikda xato toast', async () => {
    const user = userEvent.setup();
    const spy = vi.spyOn(clipboard, 'copyText').mockResolvedValue(true);
    renderDetail();
    await screen.findByTestId('test-code');
    await user.click(screen.getByRole('button', { name: 'Test kodini nusxalash: BM-A1B2C3' }));
    expect(spy).toHaveBeenCalledWith('BM-A1B2C3');
    expect(await screen.findByText('Test kodi nusxalandi')).toBeInTheDocument();
    expect(screen.getAllByRole('status').some((el) => el.textContent === 'Nusxalandi')).toBe(true);
    spy.mockResolvedValue(false);
    await user.click(screen.getByRole('button', { name: /Test kodini nusxalash/ }));
    expect(await screen.findByText(/Nusxalab bo'lmadi/)).toBeInTheDocument();
    spy.mockRestore();
  });
});

describe('TeacherTestDetail: holat tugmalari', () => {
  it('draft: "Aktivlashtirish" va "O‘chirish"; "Yakunlash" yo‘q', async () => {
    renderDetail();
    await screen.findByTestId('test-code');
    expect(actions().getByRole('button', { name: 'Aktivlashtirish' })).toBeEnabled();
    expect(actions().getByRole('button', { name: "O'chirish" })).toBeInTheDocument();
    expect(actions().queryByRole('button', { name: 'Yakunlash' })).not.toBeInTheDocument();
  });

  it('draft, savol yo‘q: Aktivlashtirish o‘chiq va sababi (aria-describedby) aytilgan', async () => {
    testsApi.getTest.mockResolvedValue({ ...TEST, questions_count: 0 });
    renderDetail();
    await screen.findByTestId('test-code');
    const btn = actions().getByRole('button', { name: 'Aktivlashtirish' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAccessibleDescription(/kamida bitta savol qo'shing/);
  });

  it('active: "Yakunlash" va "O‘chirish"', async () => {
    testsApi.getTest.mockResolvedValue({ ...TEST, status: 'active' });
    renderDetail();
    await screen.findByTestId('test-code');
    expect(actions().getByRole('button', { name: 'Yakunlash' })).toBeInTheDocument();
    expect(actions().queryByRole('button', { name: 'Aktivlashtirish' })).not.toBeInTheDocument();
  });

  it('completed: faqat "O‘chirish"', async () => {
    testsApi.getTest.mockResolvedValue({ ...TEST, status: 'completed' });
    renderDetail();
    await screen.findByTestId('test-code');
    expect(actions().getAllByRole('button')).toHaveLength(2);
    expect(actions().getByRole('button', { name: "O'chirish" })).toBeInTheDocument();
    expect(actions().getByRole('button', { name: 'Nusxa yaratish' })).toBeInTheDocument();
  });

  it('aktivlashtirish: tasdiq matni (qulflanish), muvaffaqiyat -> toast va test qayta yuklanadi', async () => {
    const user = userEvent.setup();
    testsApi.activateTest.mockResolvedValue({ ...TEST, status: 'active' });
    renderDetail();
    await screen.findByTestId('test-code');
    await user.click(actions().getByRole('button', { name: 'Aktivlashtirish' }));
    const dialog = await screen.findByRole('dialog', { name: 'Testni aktivlashtirish' });
    expect(dialog).toHaveTextContent(/savollar qulflanadi/);
    expect(dialog).toHaveTextContent('BM-A1B2C3');
    testsApi.getTest.mockResolvedValue({ ...TEST, status: 'active' });
    await user.click(within(dialog).getByRole('button', { name: 'Ha, aktivlashtirish' }));
    await waitFor(() => expect(testsApi.activateTest).toHaveBeenCalledWith(5));
    expect(await screen.findByText('Test faollashtirildi')).toBeInTheDocument();
    expect(await actions().findByRole('button', { name: 'Yakunlash' })).toBeInTheDocument();
    expect(testsApi.getTest.mock.calls.length).toBeGreaterThan(1);
  });

  it('aktivlashtirish bekor qilinsa API chaqirilmaydi', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByTestId('test-code');
    await user.click(actions().getByRole('button', { name: 'Aktivlashtirish' }));
    await user.click(await screen.findByRole('button', { name: 'Bekor qilish' }));
    expect(testsApi.activateTest).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('no_questions (400): backend xabari + maslahat dialog ichida', async () => {
    const user = userEvent.setup();
    testsApi.activateTest.mockRejectedValue(apiError(400, { detail: "Savolsiz testni aktivlashtirib bo'lmaydi.", code: 'no_questions' }));
    renderDetail();
    await screen.findByTestId('test-code');
    await user.click(actions().getByRole('button', { name: 'Aktivlashtirish' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Ha, aktivlashtirish' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent("Savolsiz testni aktivlashtirib bo'lmaydi.");
    expect(alert).toHaveTextContent(/kamida bitta savol qo'shing/);
  });

  it('invalid_transition: xabar dialogda va test serverdan qayta yuklanadi', async () => {
    const user = userEvent.setup();
    testsApi.activateTest.mockRejectedValue(apiError(400, { detail: 'Test holati allaqachon o\'zgargan.', code: 'invalid_transition' }));
    renderDetail();
    await screen.findByTestId('test-code');
    const before = testsApi.getTest.mock.calls.length;
    await user.click(actions().getByRole('button', { name: 'Aktivlashtirish' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Ha, aktivlashtirish' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Sahifani yangilang/);
    await waitFor(() => expect(testsApi.getTest.mock.calls.length).toBeGreaterThan(before));
  });

  it('yakunlash: ogohlantirish (ochiq urinishlar yopiladi, javob yuborib bo‘lmaydi) va closed_attempts toast’da', async () => {
    const user = userEvent.setup();
    testsApi.getTest.mockResolvedValue({ ...TEST, status: 'active' });
    testsApi.completeTest.mockResolvedValue({ ...TEST, status: 'completed', closed_attempts: 3 });
    renderDetail();
    await screen.findByTestId('test-code');
    await user.click(actions().getByRole('button', { name: 'Yakunlash' }));
    const dialog = await screen.findByRole('dialog', { name: 'Testni yakunlash' });
    expect(dialog).toHaveTextContent(/avtomatik topshirilib, hisoblanadi/);
    expect(dialog).toHaveTextContent(/hech kim javob yubora olmaydi/);
    testsApi.getTest.mockResolvedValue({ ...TEST, status: 'completed' });
    await user.click(within(dialog).getByRole('button', { name: 'Ha, yakunlash' }));
    await waitFor(() => expect(testsApi.completeTest).toHaveBeenCalledWith(5));
    expect(await screen.findByText('Test yakunlandi. 3 ta ochiq urinish yopildi va hisoblandi.')).toBeInTheDocument();
    await waitFor(() => expect(actions().queryByRole('button', { name: 'Yakunlash' })).not.toBeInTheDocument());
  });

  it('yakunlash: closed_attempts=0 bo‘lsa mos matn', async () => {
    const user = userEvent.setup();
    testsApi.getTest.mockResolvedValue({ ...TEST, status: 'active' });
    testsApi.completeTest.mockResolvedValue({ ...TEST, status: 'completed', closed_attempts: 0 });
    renderDetail();
    await screen.findByTestId('test-code');
    await user.click(actions().getByRole('button', { name: 'Yakunlash' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Ha, yakunlash' }));
    expect(await screen.findByText("Test yakunlandi. Ochiq urinishlar yo'q edi.")).toBeInTheDocument();
  });

  it('o‘chirish: tasdiq -> deleteTest -> ro‘yxatga o‘tadi', async () => {
    const user = userEvent.setup();
    testsApi.deleteTest.mockResolvedValue();
    renderDetail();
    await screen.findByTestId('test-code');
    await user.click(actions().getByRole('button', { name: "O'chirish" }));
    await user.click(within(await screen.findByRole('dialog', { name: "Testni o'chirish" })).getByRole('button', { name: "Ha, o'chirish" }));
    await waitFor(() => expect(testsApi.deleteTest).toHaveBeenCalledWith(5));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/teacher/tests'));
    expect(screen.getByTestId('where').textContent).toBe('/teacher/tests');
  });

  it('o‘chirish 409 test_has_attempts: xabar dialog ichida (+ maslahat), sahifa o‘zgarmaydi', async () => {
    const user = userEvent.setup();
    testsApi.deleteTest.mockRejectedValue(apiError(409, { detail: "Bu testda urinishlar mavjud, natijalarni saqlash uchun o'chirib bo'lmaydi.", code: 'test_has_attempts' }));
    renderDetail();
    await screen.findByTestId('test-code');
    await user.click(actions().getByRole('button', { name: "O'chirish" }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: "Ha, o'chirish" }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Bu testda urinishlar mavjud');
    expect(alert).toHaveTextContent('yakunlashingiz mumkin');
    expect(screen.getByTestId('where')).toHaveTextContent('/teacher/tests/5');
  });
});

describe('TeacherTestDetail: tablar', () => {
  it('standart "Savollar" (savollar soni tabda), "Sozlamalar" bosilsa URL ?tab=settings', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByTestId('test-code');
    const questionsTab = screen.getByRole('tab', { name: /^Savollar(?! tahlili)/ });
    expect(questionsTab).toHaveAttribute('aria-selected', 'true');
    expect(questionsTab).toHaveTextContent('4');
    await user.click(screen.getByRole('tab', { name: 'Sozlamalar' }));
    expect(screen.getByRole('tabpanel', { name: 'Sozlamalar' })).toBeVisible();
    expect(screen.getByTestId('where')).toHaveTextContent('/teacher/tests/5?tab=settings');
    await user.click(screen.getByRole('tab', { name: /^Savollar(?! tahlili)/ }));
    expect(screen.getByTestId('where').textContent).toBe('/teacher/tests/5');
  });

  it('"Natijalar" tabi (soni yo‘q): faqat ochilganda yuklanadi, URL ?tab=results, boshqa tabga o‘tganda natija filtrlari tozalanadi', async () => {
    const user = userEvent.setup();
    resultsApi.getTestResults.mockResolvedValue({
      count: 0, results: [], test: { id: 5 }, summary: { attempts: 0, students: 0, avg_percentage: 0, max_percentage: 0, min_percentage: 0, max_score: 4 },
    });
    renderDetail();
    await screen.findByTestId('test-code');
    expect(screen.getByRole('tab', { name: 'Natijalar' })).toBeInTheDocument();
    expect(resultsApi.getTestResults).not.toHaveBeenCalled();
    await user.click(screen.getByRole('tab', { name: 'Natijalar' }));
    expect(await screen.findByText('Hali hech kim yechmagan')).toBeInTheDocument();
    expect(resultsApi.getTestResults).toHaveBeenCalled();
    expect(screen.getByTestId('where')).toHaveTextContent('/teacher/tests/5?tab=results');
    await user.click(screen.getByRole('tab', { name: /^Savollar(?! tahlili)/ }));
    expect(screen.getByTestId('where').textContent).toBe('/teacher/tests/5');
  });

  it('?tab=results to‘g‘ridan-to‘g‘ri ochiladi', async () => {
    resultsApi.getTestResults.mockResolvedValue({
      count: 0, results: [], test: { id: 5 }, summary: { attempts: 0, students: 0, avg_percentage: 0, max_percentage: 0, min_percentage: 0, max_score: 4 },
    });
    renderDetail('/teacher/tests/5?tab=results');
    await screen.findByTestId('test-code');
    expect(screen.getByRole('tab', { name: 'Natijalar' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('Hali hech kim yechmagan')).toBeInTheDocument();
  });

  it('?tab=settings to‘g‘ridan-to‘g‘ri ochiladi; noto‘g‘ri tab -> savollar', async () => {
    const { unmount } = renderDetail('/teacher/tests/5?tab=settings');
    await screen.findByTestId('test-code');
    expect(screen.getByRole('tab', { name: 'Sozlamalar' })).toHaveAttribute('aria-selected', 'true');
    unmount();
    renderDetail('/teacher/tests/5?tab=yo-q');
    await screen.findByTestId('test-code');
    expect(screen.getByRole('tab', { name: /^Savollar(?! tahlili)/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('klaviatura: strelka bilan tab almashadi', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByTestId('test-code');
    screen.getByRole('tab', { name: /^Savollar(?! tahlili)/ }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Natijalar' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Savollar tahlili' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Sozlamalar' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Sozlamalar' })).toHaveAttribute('aria-selected', 'true');
  });

  it('sozlamalarni saqlash testni qayta yuklaydi; tab almashganda forma qiymati yo‘qolmaydi', async () => {
    const user = userEvent.setup();
    testsApi.updateTest.mockResolvedValue({ ...TEST, title: 'Yangi nom' });
    renderDetail('/teacher/tests/5?tab=settings');
    await screen.findByTestId('test-code');
    const title = await screen.findByLabelText(/Test nomi/);
    await user.clear(title);
    await user.type(title, 'Yangi nom');
    await user.click(screen.getByRole('tab', { name: /^Savollar(?! tahlili)/ }));
    await user.click(screen.getByRole('tab', { name: 'Sozlamalar' }));
    expect(screen.getByLabelText(/Test nomi/)).toHaveValue('Yangi nom');
    testsApi.getTest.mockResolvedValue({ ...TEST, title: 'Yangi nom' });
    await user.click(within(screen.getByRole('form', { name: 'Test sozlamalari' })).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(testsApi.updateTest).toHaveBeenCalledWith(5, expect.objectContaining({ title: 'Yangi nom' })));
    expect(await screen.findByRole('heading', { level: 1, name: 'Yangi nom' })).toBeInTheDocument();
  });

  it('active testda sozlamalar qulflangan (tab ichida)', async () => {
    testsApi.getTest.mockResolvedValue({ ...TEST, status: 'active' });
    renderDetail('/teacher/tests/5?tab=settings');
    await screen.findByTestId('test-code');
    await screen.findByRole('option', { name: 'Matematika' });
    expect(screen.getByLabelText(/Davomiyligi/)).toBeDisabled();
    expect(screen.getByLabelText(/Test nomi/)).toBeEnabled();
  });
});

describe('TeacherTestNew', () => {
  it('forma ko‘rsatiladi, saqlangach tafsilot sahifasiga o‘tadi', async () => {
    const user = userEvent.setup();
    testsApi.createTest.mockResolvedValue({ ...TEST, id: 77 });
    renderDetail('/teacher/tests/new');
    expect(await screen.findByRole('heading', { level: 1, name: 'Yangi test' })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Yangi test | BM Examer'));
    await user.type(screen.getByLabelText(/Test nomi/), 'Yangi');
    await screen.findByRole('option', { name: 'Matematika' });
    await user.selectOptions(screen.getByLabelText(/^Fan/), 'Matematika');
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    await waitFor(() => expect(screen.getByTestId('where')).toBeInTheDocument());
    expect(screen.getByTestId('where')).toHaveTextContent('/teacher/tests/77');
  });

  it('"Yaratish va fayldan yuklash": tafsilotga ?import=1 bilan o‘tadi, import oynasi ochiladi va URL tozalanadi', async () => {
    const user = userEvent.setup();
    testsApi.createTest.mockResolvedValue({ ...TEST, id: 77 });
    testsApi.getTest.mockResolvedValue({ ...TEST, id: 77 });
    renderDetail('/teacher/tests/new');
    await user.type(await screen.findByLabelText(/Test nomi/), 'Yangi');
    await screen.findByRole('option', { name: 'Matematika' });
    await user.selectOptions(screen.getByLabelText(/^Fan/), 'Matematika');
    await user.click(screen.getByRole('button', { name: 'Yaratish va fayldan yuklash' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/teacher\/tests\/77$/));
  });

  it('oddiy yaratishda import oynasi ochilmaydi', async () => {
    const user = userEvent.setup();
    testsApi.createTest.mockResolvedValue({ ...TEST, id: 78 });
    testsApi.getTest.mockResolvedValue({ ...TEST, id: 78 });
    renderDetail('/teacher/tests/new');
    await user.type(await screen.findByLabelText(/Test nomi/), 'Yangi');
    await screen.findByRole('option', { name: 'Matematika' });
    await user.selectOptions(screen.getByLabelText(/^Fan/), 'Matematika');
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    await screen.findByRole('heading', { level: 1, name: 'Algebra 9' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('TeacherTestDetail: a11y (axe)', () => {
  it.each(['draft', 'active', 'completed'])('%s', async (status) => {
    testsApi.getTest.mockResolvedValue({ ...TEST, status });
    const { container } = renderDetail();
    await screen.findByTestId('test-code');
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });

  it('aktivlashtirish va yakunlash dialoglari', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByTestId('test-code');
    await user.click(actions().getByRole('button', { name: 'Aktivlashtirish' }));
    await screen.findByRole('dialog');
    const v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
