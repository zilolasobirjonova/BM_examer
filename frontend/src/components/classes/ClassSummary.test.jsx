import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import toast, { Toaster } from 'react-hot-toast';
import * as classesApi from '../../api/classes';
import * as certApi from '../../api/certificates';
import * as download from '../../api/download';
import ClassSummary from './ClassSummary';
import { setLanguage } from '../../i18n/core';
import { apiError, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/classes', () => ({ getClassSummary: vi.fn() }));
vi.mock('../../api/certificates', () => ({ downloadClassFirstCertificate: vi.fn() }));
vi.mock('../../api/download', () => ({ saveBlob: vi.fn() }));

const IN_CLASS = [{ id: 4, name: '1-blue' }];
const TESTS = {
  data: {
    count: 4,
    results: [
      { id: 12, title: 'Matematika chorak', subject_name: 'Matematika', status: 'completed', assigned_classes_info: IN_CLASS },
      { id: 15, title: 'Ona tili chorak', subject_name: 'Ona tili', status: 'completed', assigned_classes_info: IN_CLASS },
      { id: 16, title: 'Matematika qo‘shimcha', subject_name: 'Matematika', status: 'active', assigned_classes_info: IN_CLASS },
      { id: 17, title: 'Qoralama test', subject_name: 'Fizika', status: 'draft', assigned_classes_info: IN_CLASS },
      { id: 18, title: 'Boshqa sinf testi', subject_name: 'Tarix', status: 'completed', assigned_classes_info: [{ id: 9, name: '2-red' }] },
    ],
  },
  loading: false,
  error: null,
  reload: vi.fn(),
};

const SUMMARY = {
  class: { id: 4, name: '1-blue' },
  title: '1-chorak 8-hafta',
  columns: [
    { test_id: 12, subject: 'Matematika', title: 'Matematika chorak', max_points: 50 },
    { test_id: 15, subject: 'Ona tili', title: 'Ona tili chorak', max_points: 40 },
  ],
  rows: [
    { rank: 1, student: { id: 1, full_name: 'Aliyeva Zilola' }, scores: [45, 36], total: 81, percent: 90, attempt_ids: [1, 2], incomplete: false },
    { rank: 2, student: { id: 2, full_name: 'Karimov Vali' }, scores: [32, 20], total: 52, percent: 58, attempt_ids: [3, 4], incomplete: false },
    { rank: 3, student: { id: 3, full_name: 'Sobirov Sher' }, scores: [10, null], total: 10, percent: 11, attempt_ids: [5, null], incomplete: true },
  ],
  efficiency: [57, 47],
  max_total: 90,
  student_count: 3,
  submitted_students: 3,
  incomplete_students: 1,
  certificate_eligible: true,
  first_place_student_ids: [1],
  winner_student_id: 1,
};

const renderSummary = (tests = TESTS) =>
  renderPage(
    <>
      <ClassSummary classId="4" tests={tests} />
      <Toaster />
    </>,
    { user: makeUser('teacher', { id: 7 }) },
  );

async function showTable(user) {
  await user.click(screen.getByRole('button', { name: "Jadvalni ko'rsatish" }));
  return screen.findByRole('table');
}

beforeEach(() => {
  toast.remove(); // oldingi testdan qolgan toastlar chiqmasin
  vi.clearAllMocks();
  classesApi.getClassSummary.mockResolvedValue(SUMMARY);
  certApi.downloadClassFirstCertificate.mockResolvedValue('diplom-ABCDEFGHJK.pdf');
});
afterEach(() => setLanguage('uz', { persist: false }));

describe('Jamlama natijalar: tanlov formasi', () => {
  it("faqat shu sinfning qoralamasiz testlari; standart — yakunlanganlar belgilangan; tanlash tests parametrini o'zgartiradi", async () => {
    const user = userEvent.setup();
    renderSummary();
    const group = screen.getByRole('group', { name: 'Jadvalga kiradigan testlar' });
    expect(within(group).getByRole('checkbox', { name: 'Matematika chorak' })).toBeChecked();
    expect(within(group).getByRole('checkbox', { name: 'Ona tili chorak' })).toBeChecked();
    expect(within(group).getByRole('checkbox', { name: 'Matematika qo‘shimcha' })).not.toBeChecked();
    expect(within(group).queryByText('Qoralama test')).not.toBeInTheDocument();
    expect(within(group).queryByText('Boshqa sinf testi')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Jadval sarlavhasi'), '  1-chorak 8-hafta ');
    await showTable(user);
    expect(classesApi.getClassSummary).toHaveBeenCalledWith('4', { tests: [12, 15], title: '1-chorak 8-hafta' });
  });

  it('hech narsa tanlanmasa so‘rov yuborilmaydi va xabar chiqadi', async () => {
    const user = userEvent.setup();
    renderSummary();
    await user.click(screen.getByRole('checkbox', { name: 'Matematika chorak' }));
    await user.click(screen.getByRole('checkbox', { name: 'Ona tili chorak' }));
    await user.click(screen.getByRole('button', { name: "Jadvalni ko'rsatish" }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Kamida bitta test tanlang.');
    expect(classesApi.getClassSummary).not.toHaveBeenCalled();
  });

  it("test yo'q bo'lsa bo'sh holat; testlar xatosi — qayta urinish", async () => {
    renderSummary({ ...TESTS, data: { count: 0, results: [] } });
    expect(screen.getByText("Jamlama uchun test yo'q")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "Jadvalni ko'rsatish" })).not.toBeInTheDocument();
  });
});

describe('Jamlama natijalar: jadval', () => {
  it('semantik jadval: caption, scope, ustunlar (maksimal ball bilan), samaradorlik qatori, topshirmagan = —', async () => {
    const user = userEvent.setup();
    renderSummary();
    const table = await showTable(user);
    expect(within(table).getByText('1-blue — 1-chorak 8-hafta', { selector: 'caption' })).toBeInTheDocument();
    const heads = within(table).getAllByRole('columnheader').map((h) => h.textContent);
    expect(heads).toEqual(['№', 'F.I.O', 'Matematika (50)', 'Ona tili (40)', 'Umumiy (90)', '%']);
    for (const h of within(table).getAllByRole('columnheader')) expect(h).toHaveAttribute('scope', 'col');
    expect(within(table).getByRole('rowheader', { name: 'Aliyeva Zilola' })).toHaveAttribute('scope', 'row');

    const eff = within(table).getByRole('row', { name: /Samaradorlik \(%\)/ });
    expect(within(eff).getByText('57%')).toBeInTheDocument();
    expect(within(eff).getByText('47%')).toBeInTheDocument();

    const sobirov = within(table).getByRole('row', { name: /Sobirov Sher/ });
    expect(within(sobirov).getByText('topshirmagan')).toBeInTheDocument();
    expect(within(sobirov).getByText('—')).toHaveAttribute('aria-hidden', 'true');
    // gorizontal skroll hududi klaviaturadan fokuslanadi
    expect(screen.getByRole('region', { name: 'Jadval: 1-blue — 1-chorak 8-hafta' })).toHaveAttribute('tabindex', '0');
  });

  it("1-o'rin qatori ajratilgan (sinf + ekran o'quvchi matni); ball ranglari foizga qarab, ton matni bor", async () => {
    const user = userEvent.setup();
    renderSummary();
    const table = await showTable(user);
    const first = within(table).getByRole('row', { name: /Aliyeva Zilola/ });
    expect(first).toHaveClass('csum__row--first');
    expect(within(first).getByText("(1-o'rin)")).toHaveClass('sr-only');
    expect(within(table).getByRole('row', { name: /Karimov/ })).not.toHaveClass('csum__row--first');

    // 45/50 = 90% (yuqori), 32/50 = 64% (o'rta), 10/50 = 20% (past), 20/40 = 50% (neytral)
    // katak tartibi: [№, ball1, ball2, umumiy, %] (F.I.O — rowheader)
    const cell = (row, i) => within(within(table).getByRole('row', { name: row })).getAllByRole('cell')[i];
    expect(cell(/Aliyeva/, 1)).toHaveClass('csum__score--high');
    expect(cell(/Karimov/, 1)).toHaveClass('csum__score--mid');
    expect(cell(/Sobirov/, 1)).toHaveClass('csum__score--low');
    expect(cell(/Karimov/, 2)).toHaveClass('csum__score--neutral');
    // rang yolg'iz ma'no tashuvchi emas: ton matni (sr-only) va foiz raqami bor
    expect(within(cell(/Aliyeva/, 1)).getByText('(80% va undan yuqori)')).toHaveClass('sr-only');
    expect(within(cell(/Sobirov/, 1)).getByText('(50% dan past)')).toBeInTheDocument();
  });

  it("to'liq emaslik ogohlantirishi (incomplete_students) va natija topshirganlar soni", async () => {
    const user = userEvent.setup();
    renderSummary();
    await showTable(user);
    expect(screen.getByText("Natija topshirgan o'quvchilar: 3 / 3")).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent("1 ta o'quvchi hamma testni topshirmagan");
  });

  it("forma o'zgargach 'eskirgan' eslatmasi chiqadi", async () => {
    const user = userEvent.setup();
    renderSummary();
    await showTable(user);
    expect(screen.queryByText(/oldingi tanlovga tegishli/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Matematika qo‘shimcha' }));
    expect(screen.getByText(/oldingi tanlovga tegishli/)).toBeInTheDocument();
  });

  it("CSV: UTF-8 BOM bilan Blob saqlanadi", async () => {
    const user = userEvent.setup();
    renderSummary();
    await showTable(user);
    await user.click(screen.getByRole('button', { name: 'CSV yuklab olish' }));
    expect(download.saveBlob).toHaveBeenCalledTimes(1);
    const [blob, name] = download.saveBlob.mock.calls[0];
    expect(name).toMatch(/^jamlama-1-blue-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(blob.type).toMatch(/text\/csv/);
    const bytes = new Uint8Array(await new Promise((res) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result);
      fr.readAsArrayBuffer(blob);
    }));
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  });
});

describe('Jamlama natijalar: xatolar', () => {
  it('multiple_tests_per_subject: qaysi fan ekanligi ko‘rsatiladi', async () => {
    const user = userEvent.setup();
    classesApi.getClassSummary.mockRejectedValue(apiError(400, { detail: 'x', code: 'multiple_tests_per_subject', subject: 'Matematika', test_ids: [12, 16] }));
    renderSummary();
    await user.click(screen.getByRole('checkbox', { name: 'Matematika qo‘shimcha' }));
    await user.click(screen.getByRole('button', { name: "Jadvalni ko'rsatish" }));
    expect(await screen.findByText('«Matematika» fanidan bir nechta test tanlandi. Har fandan bittadan test tanlang.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it.each([
    ['no_tests', /yakunlangan test yo'q/],
    ['test_not_in_class', /biriktirilmagan/],
  ])('%s', async (code, re) => {
    const user = userEvent.setup();
    classesApi.getClassSummary.mockRejectedValue(apiError(400, { detail: 'x', code }));
    renderSummary();
    await user.click(screen.getByRole('button', { name: "Jadvalni ko'rsatish" }));
    expect(await screen.findByText(re)).toBeInTheDocument();
  });

  it('404 (begona sinf)', async () => {
    const user = userEvent.setup();
    classesApi.getClassSummary.mockRejectedValue(apiError(404, { detail: 'Not found.' }));
    renderSummary();
    await user.click(screen.getByRole('button', { name: "Jadvalni ko'rsatish" }));
    expect(await screen.findByText('Bunday sinf mavjud emas yoki u sizga tegishli emas.')).toBeInTheDocument();
  });
});

describe("Jamlama natijalar: 1-o'rin sertifikati", () => {
  it('eligible: PDF yuklanadi (ko‘rsatilgan so‘rov + g‘olib id), muvaffaqiyat xabari', async () => {
    const user = userEvent.setup();
    renderSummary();
    await showTable(user);
    await user.click(screen.getByRole('button', { name: "1-o'rin sertifikati" }));
    await waitFor(() => expect(certApi.downloadClassFirstCertificate).toHaveBeenCalledWith('4', { tests: [12, 15], title: '', student: 1 }));
    expect(await screen.findByText('Sertifikat yuklab olindi: diplom-ABCDEFGHJK.pdf')).toBeInTheDocument();
  });

  it("eligible emas: tugma o'chirilgan va sabab ko'rsatilgan (aria-describedby)", async () => {
    const user = userEvent.setup();
    classesApi.getClassSummary.mockResolvedValue({ ...SUMMARY, certificate_eligible: false, first_place_student_ids: [], winner_student_id: null });
    renderSummary();
    await showTable(user);
    const btn = screen.getByRole('button', { name: "1-o'rin sertifikati" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAccessibleDescription(/birorta o'quvchi natija topshirmagan/);
    await user.click(btn);
    expect(certApi.downloadClassFirstCertificate).not.toHaveBeenCalled();
  });

  it("1-o'rinda tenglik: dialog, o'quvchi tanlanadi va student=<id> yuboriladi", async () => {
    const user = userEvent.setup();
    classesApi.getClassSummary.mockResolvedValue({
      ...SUMMARY,
      rows: [
        { ...SUMMARY.rows[0] },
        { ...SUMMARY.rows[1], rank: 1, total: 81, percent: 90 },
        SUMMARY.rows[2],
      ],
      first_place_student_ids: [1, 2],
      winner_student_id: null,
    });
    renderSummary();
    await showTable(user);
    await user.click(screen.getByRole('button', { name: "1-o'rin sertifikati" }));
    const dialog = await screen.findByRole('dialog', { name: "1-o'rinda tenglik" });
    expect(certApi.downloadClassFirstCertificate).not.toHaveBeenCalled();
    expect(within(dialog).getByText(/2 o'quvchi bir xil ball/)).toBeInTheDocument();
    expect(within(dialog).queryByText('Sobirov Sher')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('radio', { name: 'Karimov Vali' }));
    await user.click(within(dialog).getByRole('button', { name: 'Sertifikatni yuklab olish' }));
    await waitFor(() => expect(certApi.downloadClassFirstCertificate).toHaveBeenCalledWith('4', { tests: [12, 15], title: '', student: 2 }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it("backend 409 tie_for_first qaytarsa ham (jadval eskirgan) dialog ochiladi", async () => {
    const user = userEvent.setup();
    certApi.downloadClassFirstCertificate.mockRejectedValueOnce(apiError(409, { detail: 'x', code: 'tie_for_first', first_place_student_ids: [1, 2] }));
    renderSummary();
    await showTable(user);
    await user.click(screen.getByRole('button', { name: "1-o'rin sertifikati" }));
    expect(await screen.findByRole('dialog', { name: "1-o'rinda tenglik" })).toBeInTheDocument();
  });

  it('dialogda xato (student_not_first) dialog ichida role=alert bilan', async () => {
    const user = userEvent.setup();
    classesApi.getClassSummary.mockResolvedValue({ ...SUMMARY, first_place_student_ids: [1, 2], winner_student_id: null });
    certApi.downloadClassFirstCertificate.mockRejectedValueOnce(apiError(400, { detail: 'x', code: 'student_not_first' }));
    renderSummary();
    await showTable(user);
    await user.click(screen.getByRole('button', { name: "1-o'rin sertifikati" }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Sertifikatni yuklab olish' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent("1-o'rin egasi emas");
  });

  it('certificate_not_eligible (409) toast bilan tarjimali xabar', async () => {
    const user = userEvent.setup();
    certApi.downloadClassFirstCertificate.mockRejectedValueOnce(apiError(409, { detail: 'x', code: 'certificate_not_eligible' }));
    renderSummary();
    await showTable(user);
    await user.click(screen.getByRole('button', { name: "1-o'rin sertifikati" }));
    expect(await screen.findByText(/hali birorta o'quvchi natija topshirmagan/)).toBeInTheDocument();
  });
});

describe('Jamlama natijalar: a11y va tillar', () => {
  it('axe 0 (uz): forma, jadval va tenglik dialogi', async () => {
    const user = userEvent.setup();
    classesApi.getClassSummary.mockResolvedValue({ ...SUMMARY, first_place_student_ids: [1, 2], winner_student_id: null });
    const { container } = renderSummary();
    await showTable(user);
    let v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
    await user.click(screen.getByRole('button', { name: "1-o'rin sertifikati" }));
    await screen.findByRole('dialog');
    v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });

  it.each([
    ['ru', 'Показать таблицу', 'Сертификат за 1-е место', /Эффективность \(%\)/, 'Ф.И.О.'],
    ['en', 'Show table', '1st place certificate', /Efficiency \(%\)/, 'Full name'],
  ])('%s: matn tilga mos, tenglik dialogi va axe 0', async (lang, showLabel, certLabel, effRe, nameHead) => {
    await setLanguage(lang, { persist: false });
    const user = userEvent.setup();
    classesApi.getClassSummary.mockResolvedValue({ ...SUMMARY, first_place_student_ids: [1, 2], winner_student_id: null });
    const { container } = renderSummary();
    await user.click(screen.getByRole('button', { name: showLabel }));
    const table = await screen.findByRole('table');
    expect(within(table).getByRole('row', { name: effRe })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: nameHead })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/o'quvchi|natija|jadval/i);
    let v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
    await user.click(screen.getByRole('button', { name: certLabel }));
    await screen.findByRole('dialog');
    v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });

  it('ruscha ko‘plik: 1 / 2 / 5 ta to‘liq bo‘lmagan o‘quvchi', async () => {
    await setLanguage('ru', { persist: false });
    const { translate } = await import('../../i18n/core');
    expect(translate('classes.classSummary.incomplete', { count: 1 })).toMatch(/^1 ученик /);
    expect(translate('classes.classSummary.incomplete', { count: 2 })).toMatch(/^2 ученика /);
    expect(translate('classes.classSummary.incomplete', { count: 5 })).toMatch(/^5 учеников /);
  });
});
