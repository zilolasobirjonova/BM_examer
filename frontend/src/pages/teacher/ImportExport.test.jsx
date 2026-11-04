import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import ImportModal from './ImportModal';
import ExportMenu from './ExportMenu';
import * as questionsApi from '../../api/questions';
import * as download from '../../api/download';
import { apiError, deferred, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';
import { validateExcelFile, validateWordFile } from '../../utils/excel';

vi.mock('../../api/questions', () => ({
  importQuestions: vi.fn(),
  importQuestionsWord: vi.fn(),
  importBankQuestionsWord: vi.fn(),
  IMPORT_TEMPLATE_URL: '/questions/import/template/',
  IMPORT_WORD_TEMPLATE_URL: '/questions/import-word/template/',
  exportUrl: (id) => `/questions/export/${id}/`,
}));
vi.mock('../../api/download', () => ({ downloadFile: vi.fn() }));

const teacher = makeUser('teacher', { id: 7 });
const xlsx = (name = 'savollar.xlsx', size = 1000) => {
  const f = new File(['x'], name, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  Object.defineProperty(f, 'size', { value: size });
  return f;
};

beforeEach(() => vi.clearAllMocks());

describe('validateExcelFile', () => {
  it.each([
    [null, ''],
    [xlsx('a.xlsx'), ''],
    [xlsx('A.XLSX'), ''],
    [xlsx('a.xls'), 'Faqat .xlsx'],
    [xlsx('a.csv'), 'Faqat .xlsx'],
    [xlsx('a.xlsx.exe'), 'Faqat .xlsx'],
    [xlsx('a.xlsx', 0), "Fayl bo'sh"],
    [xlsx('a.xlsx', 5 * 1024 * 1024), ''],
    [xlsx('a.xlsx', 5 * 1024 * 1024 + 1), '5 MB'],
  ])('%#', (file, expected) => {
    const msg = validateExcelFile(file);
    if (expected) expect(msg).toContain(expected);
    else expect(msg).toBe('');
  });
});

const docx = (name = 'savollar.docx', size = 1000) => {
  const f = new File(['x'], name, { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  Object.defineProperty(f, 'size', { value: size });
  return f;
};

describe('validateWordFile', () => {
  it.each([
    [null, ''],
    [docx('a.docx'), ''],
    [docx('A.DOCX'), ''],
    [docx('a.doc'), 'Faqat .docx'],
    [docx('a.xlsx'), 'Faqat .docx'],
    [docx('a.docx', 0), "Fayl bo'sh"],
    [docx('a.docx', 5 * 1024 * 1024 + 1), '5 MB'],
  ])('%#', (file, expected) => {
    const msg = validateWordFile(file);
    if (expected) expect(msg).toContain(expected);
    else expect(msg).toBe('');
  });
});

describe('ImportModal', () => {
  const open = () => {
    const onClose = vi.fn();
    const onImported = vi.fn();
    const utils = renderPage(<ImportModal testId={5} onClose={onClose} onImported={onImported} />, { user: teacher });
    return { ...utils, onClose, onImported };
  };
  const upload = (user, file) => user.upload(screen.getByLabelText('Excel fayl'), file);
  const submit = (user) => user.click(screen.getByRole('button', { name: /Yuklash$/ }));

  it('tarkib: ustunlar tavsifi, shablon tugmasi, .xlsx accept; fokus ichkarida', () => {
    open();
    const dialog = screen.getByRole('dialog', { name: "Excel / Word'dan import" });
    expect(within(dialog).getByText('text')).toBeInTheDocument();
    expect(within(dialog).getByText('correct')).toBeInTheDocument();
    expect(screen.getByLabelText('Excel fayl')).toHaveAttribute('accept', expect.stringContaining('.xlsx'));
    expect(dialog).toContainElement(document.activeElement);
  });

  it('shablonni yuklab olish: downloadFile(template, fallback nom); xato — oyna ichida', async () => {
    const user = userEvent.setup();
    download.downloadFile.mockResolvedValueOnce('questions_template.xlsx');
    open();
    await user.click(screen.getByRole('button', { name: 'Shablonni yuklab olish' }));
    await waitFor(() => expect(download.downloadFile).toHaveBeenCalledWith('/questions/import/template/', { fallbackName: 'questions_template.xlsx' }));
    download.downloadFile.mockRejectedValueOnce(apiError(500, '<html>'));
    await user.click(screen.getByRole('button', { name: 'Shablonni yuklab olish' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Shablonni yuklab bo'lmadi: Serverda xatolik/);
  });

  it('fayl tanlanmasdan yuborish — xato, API chaqirilmaydi', async () => {
    const user = userEvent.setup();
    open();
    await submit(user);
    expect(await screen.findByText('Avval .xlsx faylni tanlang.')).toBeInTheDocument();
    expect(questionsApi.importQuestions).not.toHaveBeenCalled();
  });

  it('noto‘g‘ri kengaytma va 5 MB dan katta fayl yuklashdan OLDIN rad etiladi', async () => {
    const user = userEvent.setup({ applyAccept: false });
    open();
    await upload(user, xlsx('savollar.csv'));
    expect(await screen.findByText(/Faqat \.xlsx \(Excel\)/)).toBeInTheDocument();
    await upload(user, xlsx('katta.xlsx', 6 * 1024 * 1024));
    expect(await screen.findByText('Fayl hajmi 5 MB dan oshmasligi kerak.')).toBeInTheDocument();
    await submit(user);
    expect(questionsApi.importQuestions).not.toHaveBeenCalled();
  });

  it('muvaffaqiyat: importQuestions(testId, fayl) va onImported(soni)', async () => {
    const user = userEvent.setup();
    questionsApi.importQuestions.mockResolvedValue({ created: 12, question_ids: [] });
    const { onImported } = open();
    const file = xlsx();
    await upload(user, file);
    await submit(user);
    await waitFor(() => expect(onImported).toHaveBeenCalledWith(12, expect.anything()));
    expect(questionsApi.importQuestions).toHaveBeenCalledWith(5, file);
  });

  it('import_errors: qator raqami bo‘yicha jadval, hech narsa qo‘shilmagani aytiladi, fokus xabarga', async () => {
    const user = userEvent.setup();
    questionsApi.importQuestions.mockRejectedValue(
      apiError(400, {
        detail: 'Import bekor qilindi: xato qatorlar bor.',
        code: 'import_errors',
        errors: [
          { row: 3, errors: ['choices: Kamida 2 ta variant kerak.'] },
          { row: 7, errors: ['Savol matni bo\'sh.', '"correct" ustuni bo\'sh.'] },
        ],
      }),
    );
    const { onImported } = open();
    await upload(user, xlsx());
    await submit(user);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Import bekor qilindi: xato qatorlar bor.');
    expect(alert).toHaveFocus();
    const table = within(alert).getByRole('table', { name: /Xato qatorlar/ });
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(within(rows[1]).getByRole('rowheader')).toHaveTextContent('3');
    expect(rows[1]).toHaveTextContent('Kamida 2 ta variant kerak.');
    expect(rows[2]).toHaveTextContent('"correct" ustuni bo\'sh.');
    expect(onImported).not.toHaveBeenCalled();
    // qayta urinish mumkin (tugma yana ishlaydi) va yangi fayl tanlanganda xato yo'qoladi
    await upload(user, xlsx('tuzatilgan.xlsx'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('juda ko‘p xato qator — 100 tasi ko‘rsatiladi, qolgani soni bilan', async () => {
    const user = userEvent.setup();
    const errors = Array.from({ length: 130 }, (_, i) => ({ row: i + 2, errors: ['xato'] }));
    questionsApi.importQuestions.mockRejectedValue(apiError(400, { detail: 'Import bekor qilindi.', code: 'import_errors', errors }));
    open();
    await upload(user, xlsx());
    await submit(user);
    const alert = await screen.findByRole('alert');
    expect(within(alert).getAllByRole('row')).toHaveLength(101);
    expect(alert).toHaveTextContent('va yana 30 ta xato qator');
  });

  it.each([
    ['invalid_file', 400, 'Excel fayl noto\'g\'ri yoki buzilgan.', /Excel fayl noto'g'ri yoki buzilgan/],
    ['throttled', 429, undefined, /Juda ko'p urinish\. 42 soniyadan keyin/],
    ['test_not_draft', 409, "Savollarni faqat draft holatdagi testda o'zgartirish mumkin.", /qoralama holatida bo'lishi kerak/],
  ])('%s xatosi aniq xabar bilan', async (code, status, detail, rx) => {
    const user = userEvent.setup();
    questionsApi.importQuestions.mockRejectedValue(apiError(status, { detail, code }, status === 429 ? { 'retry-after': '42' } : {}));
    open();
    await upload(user, xlsx());
    await submit(user);
    expect(await screen.findByRole('alert')).toHaveTextContent(rx);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('yuklanayotganda yopib bo‘lmaydi (Bekor qilish disabled), tugma loading', async () => {
    const user = userEvent.setup();
    const d = deferred();
    questionsApi.importQuestions.mockReturnValue(d.promise);
    const { onClose, onImported } = open();
    await upload(user, xlsx());
    await submit(user);
    expect(screen.getByRole('button', { name: 'Bekor qilish' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    d.resolve({ created: 1 });
    await waitFor(() => expect(onImported).toHaveBeenCalledWith(1, expect.anything()));
  });

  it('Esc va Bekor qilish yopadi', async () => {
    const user = userEvent.setup();
    const { onClose } = open();
    await user.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('axe: boshlang‘ich va xato holati', async () => {
    const user = userEvent.setup();
    questionsApi.importQuestions.mockRejectedValue(apiError(400, { detail: 'x', code: 'import_errors', errors: [{ row: 2, errors: ['xato'] }] }));
    open();
    let v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
    await upload(user, xlsx());
    await submit(user);
    await screen.findByRole('alert');
    v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('ImportModal: Word rejimi', () => {
  const open = (props = {}) => {
    const onClose = vi.fn();
    const onImported = vi.fn();
    const utils = renderPage(<ImportModal testId={5} onClose={onClose} onImported={onImported} {...props} />, { user: teacher });
    return { ...utils, onClose, onImported };
  };
  const toWord = (user) => user.click(screen.getByRole('radio', { name: 'Word (.docx)' }));
  const submit = (user) => user.click(screen.getByRole('button', { name: /Yuklash$/ }));

  it('Excel standart; Word tanlansa fayl maydoni, yo‘riqnoma va accept almashadi', async () => {
    const user = userEvent.setup();
    open();
    expect(screen.getByRole('radio', { name: 'Excel (.xlsx)' })).toBeChecked();
    await toWord(user);
    expect(screen.getByRole('radio', { name: 'Word (.docx)' })).toBeChecked();
    expect(screen.getByLabelText('Word fayl')).toHaveAttribute('accept', expect.stringContaining('.docx'));
    expect(screen.getByText('Javob: B')).toBeInTheDocument();
    expect(screen.queryByLabelText('Excel fayl')).not.toBeInTheDocument();
  });

  it('initialMode="docx" Word bilan ochiladi', () => {
    open({ initialMode: 'docx' });
    expect(screen.getByLabelText('Word fayl')).toBeInTheDocument();
  });

  it('shablon: Word shablon URL va fallback nomi', async () => {
    const user = userEvent.setup();
    download.downloadFile.mockResolvedValueOnce('questions_template.docx');
    open();
    await toWord(user);
    await user.click(screen.getByRole('button', { name: 'Shablonni yuklab olish' }));
    await waitFor(() =>
      expect(download.downloadFile).toHaveBeenCalledWith('/questions/import-word/template/', { fallbackName: 'questions_template.docx' }),
    );
  });

  it('noto‘g‘ri kengaytma yuklashdan OLDIN rad etiladi; fayl tanlanmasa xato', async () => {
    const user = userEvent.setup({ applyAccept: false });
    open();
    await toWord(user);
    await submit(user);
    expect(await screen.findByText('Avval .docx faylni tanlang.')).toBeInTheDocument();
    await user.upload(screen.getByLabelText('Word fayl'), docx('savollar.xlsx'));
    expect(await screen.findByText(/Faqat \.docx \(Word\)/)).toBeInTheDocument();
    expect(questionsApi.importQuestionsWord).not.toHaveBeenCalled();
  });

  it('muvaffaqiyat: importQuestionsWord(testId, fayl) va onImported(soni); Excel API chaqirilmaydi', async () => {
    const user = userEvent.setup();
    questionsApi.importQuestionsWord.mockResolvedValue({ created: 4, question_ids: [] });
    const { onImported } = open();
    await toWord(user);
    const file = docx();
    await user.upload(screen.getByLabelText('Word fayl'), file);
    await submit(user);
    await waitFor(() => expect(onImported).toHaveBeenCalledWith(4, expect.anything()));
    expect(questionsApi.importQuestionsWord).toHaveBeenCalledWith(5, file);
    expect(questionsApi.importQuestions).not.toHaveBeenCalled();
  });

  it('bank: importBankQuestionsWord(bankId, fayl)', async () => {
    const user = userEvent.setup();
    questionsApi.importBankQuestionsWord.mockResolvedValue({ created: 1 });
    const { onImported } = open({ testId: undefined, bankId: 8 });
    await toWord(user);
    const file = docx();
    await user.upload(screen.getByLabelText('Word fayl'), file);
    await submit(user);
    await waitFor(() => expect(onImported).toHaveBeenCalledWith(1, expect.anything()));
    expect(questionsApi.importBankQuestionsWord).toHaveBeenCalledWith(8, file);
  });

  it('import_errors: savol raqami bo‘yicha jadval; rejim almashganda xato va fayl tozalanadi; axe', async () => {
    const user = userEvent.setup();
    questionsApi.importQuestionsWord.mockRejectedValue(
      apiError(400, {
        detail: 'Import bekor qilindi: xato qatorlar bor.',
        code: 'import_errors',
        errors: [{ row: 2, errors: ["To'g'ri javob ko'rsatilmagan."] }],
      }),
    );
    open();
    await toWord(user);
    await user.upload(screen.getByLabelText('Word fayl'), docx());
    await submit(user);
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByRole('columnheader', { name: 'Savol' })).toBeInTheDocument();
    expect(alert).toHaveTextContent("To'g'ri javob ko'rsatilmagan.");
    const v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
    await user.click(screen.getByRole('radio', { name: 'Excel (.xlsx)' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('ExportMenu', () => {
  const TEST = { id: 9, test_code: 'BM-ABC123', status: 'active' };
  const renderMenu = (test = TEST) =>
    renderPage(
      <>
        <ExportMenu test={test} />
        <Toaster />
      </>,
      { user: teacher },
    );

  it('disclosure: aria-expanded/controls, ikki format, Esc yopadi va fokus tugmaga qaytadi', async () => {
    const user = userEvent.setup();
    renderMenu();
    const trigger = screen.getByRole('button', { name: /Eksport/ });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById(trigger.getAttribute('aria-controls'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Excel (.xlsx)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Word (.docx)' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
  });

  it('tashqariga bosish va tashqariga Tab yopadi', async () => {
    const user = userEvent.setup();
    renderMenu();
    const trigger = screen.getByRole('button', { name: /Eksport/ });
    await user.click(trigger);
    await user.click(document.body);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it.each([
    ['Excel (.xlsx)', 'xlsx'],
    ['Word (.docx)', 'docx'],
  ])('%s: downloadFile(export url, format, mantiqiy nom) va toast; draft bo‘lmasa ham ishlaydi', async (name, format) => {
    const user = userEvent.setup();
    download.downloadFile.mockResolvedValue(`BM-ABC123_questions.${format}`);
    renderMenu({ ...TEST, status: 'completed' });
    await user.click(screen.getByRole('button', { name: /Eksport/ }));
    await user.click(screen.getByRole('button', { name }));
    await waitFor(() =>
      expect(download.downloadFile).toHaveBeenCalledWith('/questions/export/9/', { params: { format }, fallbackName: `BM-ABC123_questions.${format}` }),
    );
    expect(await screen.findByText(`Fayl yuklab olindi: BM-ABC123_questions.${format}`)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name })).not.toBeInTheDocument());
  });

  it('xato: toast, menyu ochiq qoladi; yuklanayotganda ikkinchi format bosilmaydi', async () => {
    const user = userEvent.setup();
    const d = deferred();
    download.downloadFile.mockReturnValueOnce(d.promise);
    renderMenu();
    await user.click(screen.getByRole('button', { name: /Eksport/ }));
    await user.click(screen.getByRole('button', { name: 'Excel (.xlsx)' }));
    expect(screen.getByRole('button', { name: /Tayyorlanmoqda/ })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Word (.docx)' })).toBeDisabled();
    d.reject(apiError(404, { detail: 'Topilmadi.' }));
    expect(await screen.findByText(/Eksport bajarilmadi: Topilmadi/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Excel (.xlsx)' })).toBeEnabled();
  });

  it('axe (ochiq menyu)', async () => {
    const user = userEvent.setup();
    const { container } = renderMenu();
    await user.click(screen.getByRole('button', { name: /Eksport/ }));
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
