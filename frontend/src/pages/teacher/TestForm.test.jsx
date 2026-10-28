import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import TestForm from './TestForm';
import * as testsApi from '../../api/tests';
import * as subjectsApi from '../../api/subjects';
import { apiError, deferred, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/tests', () => ({ createTest: vi.fn(), updateTest: vi.fn() }));
vi.mock('../../api/subjects', () => ({ listSubjects: vi.fn(), createSubject: vi.fn() }));

const SUBJECTS = [
  { id: 1, name: 'Matematika' },
  { id: 2, name: 'Fizika' },
];
const teacher = makeUser('teacher', { id: 7, username: 'tch' });
const TEST = {
  id: 11,
  title: 'Algebra',
  description: 'Izoh',
  subject: 1,
  subject_name: 'Matematika',
  duration_minutes: 45,
  difficulty: 'hard',
  status: 'draft',
  max_attempts: 2,
  show_results: 'correct_answers',
  shuffle_questions: true,
  shuffle_choices: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  subjectsApi.listSubjects.mockResolvedValue(page(SUBJECTS));
});

const renderForm = (props = {}) =>
  renderPage(
    <>
      <TestForm {...props} />
      <Toaster />
    </>,
    { user: teacher },
  );

async function fillValid(user) {
  await user.type(screen.getByLabelText(/Test nomi/), 'Yangi test');
  await screen.findByRole('option', { name: 'Fizika' });
  await user.selectOptions(screen.getByLabelText(/^Fan/), 'Fizika');
}

describe('TestForm: yaratish', () => {
  it('boshlang‘ich qiymatlar: 30 daqiqa, 1 marta, Faqat ball, aralashtirish YOQILGAN (standart); to‘g‘ri javoblar hint\'i', async () => {
    renderForm();
    expect(screen.getByLabelText(/Davomiyligi/)).toHaveValue('30');
    expect(screen.getByRole('radio', { name: '1 marta' })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Faqat ball/ })).toBeChecked();
    expect(screen.getByRole('switch', { name: /Savollar tartibini/ })).toBeChecked();
    expect(screen.getByText(/tanlangan rejim o'quvchiga urinishni topshirishi bilanoq qo'llanadi/i)).toBeInTheDocument();
    expect(screen.queryByTestId('results-multi-warning')).toBeNull();
    // har bir variant ostida tavsif
    expect(screen.getByRole('radio', { name: /Batafsil/ })).toHaveAccessibleDescription(/batafsil tahlil/i);
    await screen.findByRole('option', { name: 'Matematika' });
  });

  it('bo‘sh yuborish: nom va fan xatolari, fokus nomga, API chaqirilmaydi', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    expect(await screen.findByText('Test nomi majburiy.')).toBeInTheDocument();
    expect(screen.getByText('Fanni tanlang.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Test nomi/)).toHaveFocus();
    expect(screen.getByLabelText(/Test nomi/)).toHaveAttribute('aria-invalid', 'true');
    expect(testsApi.createTest).not.toHaveBeenCalled();
  });

  it('davomiylik 0 / 601 va maxsus urinish 0 / 101 rad etiladi; tezkor tanlovda maxsus tekshirilmaydi', async () => {
    const user = userEvent.setup();
    renderForm();
    await fillValid(user);
    const duration = screen.getByLabelText(/Davomiyligi/);
    await user.clear(duration);
    await user.type(duration, '0');
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    expect(await screen.findByText(/1 dan 600 daqiqagacha butun son/)).toBeInTheDocument();
    await user.clear(duration);
    await user.type(duration, '601');
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    expect(await screen.findByText(/1 dan 600 daqiqagacha butun son/)).toBeInTheDocument();
    await user.clear(duration);
    await user.type(duration, '60');

    await user.click(screen.getByRole('radio', { name: 'Boshqa son' }));
    const custom = screen.getByLabelText(/Urinishlar soni \(maxsus\)/);
    await user.clear(custom);
    await user.type(custom, '0');
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    expect(await screen.findByText(/"Cheksiz"ni tanlang/)).toBeInTheDocument();
    await user.clear(custom);
    await user.type(custom, '101');
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    expect(await screen.findByText(/1 dan 100 gacha butun son/)).toBeInTheDocument();
    expect(testsApi.createTest).not.toHaveBeenCalled();
  });

  it('muvaffaqiyat: to‘g‘ri payload (cheksiz = 0), toast, onSaved', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    testsApi.createTest.mockResolvedValue({ id: 99, title: 'Yangi test' });
    renderForm({ onSaved });
    await fillValid(user);
    await user.type(screen.getByLabelText('Tavsif'), '  izoh  ');
    await user.selectOptions(screen.getByLabelText('Qiyinlik'), 'Qiyin');
    await user.click(screen.getByRole('radio', { name: 'Cheksiz' }));
    await user.click(screen.getByRole('radio', { name: /Batafsil/ }));
    await user.click(screen.getByRole('switch', { name: /Variantlar tartibini/ }));
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ id: 99, title: 'Yangi test' }));
    expect(testsApi.createTest).toHaveBeenCalledWith({
      title: 'Yangi test',
      description: 'izoh',
      subject: 2,
      duration_minutes: 30,
      difficulty: 'hard',
      max_attempts: 0,
      show_results: 'detailed',
      shuffle_questions: true, // standart YOQILGAN (Bosqich 13b)
      shuffle_choices: false, // yuqorida qo'lda o'chirildi
      require_fullscreen: false,
      grade_levels: [],
      language: '',
      language_level: '',
      access: 'code',
    });
    expect(await screen.findByText('"Yangi test" testi yaratildi')).toBeInTheDocument();
  });

  it('tezkor urinish tanlovi (3) va maxsus son payload ga to‘g‘ri tushadi', async () => {
    const user = userEvent.setup();
    testsApi.createTest.mockResolvedValue({ id: 1, title: 'x' });
    renderForm({ onSaved: vi.fn() });
    await fillValid(user);
    await user.click(screen.getByRole('radio', { name: '3 marta' }));
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    await waitFor(() => expect(testsApi.createTest).toHaveBeenCalledTimes(1));
    expect(testsApi.createTest.mock.calls[0][0].max_attempts).toBe(3);

    await user.click(screen.getByRole('radio', { name: 'Boshqa son' }));
    const custom = screen.getByLabelText(/Urinishlar soni \(maxsus\)/);
    await user.clear(custom);
    await user.type(custom, '12');
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    await waitFor(() => expect(testsApi.createTest).toHaveBeenCalledTimes(2));
    expect(testsApi.createTest.mock.calls[1][0].max_attempts).toBe(12);
  });

  it('backend maydon xatolari mos maydon ostida ko‘rsatiladi (title, duration_minutes, max_attempts)', async () => {
    const user = userEvent.setup();
    testsApi.createTest.mockRejectedValue(
      apiError(400, { title: ['Bu maydon majburiy.'], duration_minutes: ['Davomiylik 600 dan oshmasin.'], max_attempts: ['Urinishlar 100 dan oshmasin.'] }),
    );
    renderForm({ onSaved: vi.fn() });
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    const title = await screen.findByLabelText(/Test nomi/);
    await waitFor(() => expect(title).toHaveAccessibleDescription('Bu maydon majburiy.'));
    expect(screen.getByLabelText(/Davomiyligi/)).toHaveAccessibleDescription('Davomiylik 600 dan oshmasin.');
    expect(screen.getByRole('group', { name: 'Urinishlar soni' })).toHaveAccessibleDescription('Urinishlar 100 dan oshmasin.');
    expect(title).toHaveFocus();
  });

  it('maydonga tegishli bo‘lmagan xato (non_field/500/tarmoq) banner da role=alert', async () => {
    const user = userEvent.setup();
    testsApi.createTest.mockRejectedValue(apiError(400, { non_field_errors: ['Umumiy xato.'] }));
    renderForm({ onSaved: vi.fn() });
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    expect(await screen.findByText('Umumiy xato.')).toBeInTheDocument();
    testsApi.createTest.mockRejectedValue(apiError(500, '<html>'));
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    expect(await screen.findByText(/Serverda xatolik/)).toBeInTheDocument();
  });

  it('saqlash paytida tugma loading va ikki marta yuborilmaydi', async () => {
    const user = userEvent.setup();
    const d = deferred();
    testsApi.createTest.mockReturnValue(d.promise);
    renderForm({ onSaved: vi.fn() });
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    await user.click(screen.getByRole('button', { name: /Testni yaratish|Yuklanmoqda/ }));
    expect(testsApi.createTest).toHaveBeenCalledTimes(1);
    d.resolve({ id: 1, title: 'x' });
  });

  it('fanlar yuklanmasa — xabar va "Qayta urinish"', async () => {
    const user = userEvent.setup();
    subjectsApi.listSubjects.mockRejectedValueOnce(apiError(500, '<html>'));
    renderForm();
    expect(await screen.findByText(/Fanlar ro'yxatini yuklab bo'lmadi/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    expect(await screen.findByRole('option', { name: 'Fizika' })).toBeInTheDocument();
  });
});

describe('TestForm: natija rejimi ogohlantirishi', () => {
  it('1 marta urinishda yoki Faqat ball da ogohlantirish yo‘q; ko‘p urinish + javoblar rejimida bor', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('radio', { name: /Batafsil/ }));
    expect(screen.queryByTestId('results-multi-warning')).toBeNull(); // 1 marta
    await user.click(screen.getByRole('radio', { name: '2 marta' }));
    expect(screen.getByTestId('results-multi-warning')).toHaveTextContent(/keyingi urinishda foydalanishi mumkin/);
    await user.click(screen.getByRole('radio', { name: /Faqat ball/ }));
    expect(screen.queryByTestId('results-multi-warning')).toBeNull();
    await user.click(screen.getByRole('radio', { name: /To'g'ri javoblar/ }));
    expect(screen.getByTestId('results-multi-warning')).toBeInTheDocument();
  });
});

describe('TestForm: yangi fan qo‘shish', () => {
  it('modal: nom majburiy; yaratilgach fan tanlanadi, toast, fokus tugmaga qaytadi', async () => {
    const user = userEvent.setup();
    subjectsApi.createSubject.mockResolvedValue({ id: 5, name: 'Kimyo' });
    renderForm();
    await screen.findByRole('option', { name: 'Fizika' });
    const trigger = screen.getByRole('button', { name: /Yangi fan qo'shish/ });
    await user.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: "Yangi fan qo'shish" });
    expect(within(dialog).getByLabelText(/Nomi/)).toHaveFocus();

    await user.click(within(dialog).getByRole('button', { name: "Qo'shish" }));
    expect(await within(dialog).findByText('Fan nomi majburiy.')).toBeInTheDocument();
    expect(subjectsApi.createSubject).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText(/Nomi/), '  Kimyo ');
    await user.type(within(dialog).getByLabelText('Tavsif'), 'Organik');
    await user.click(within(dialog).getByRole('button', { name: "Qo'shish" }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(subjectsApi.createSubject).toHaveBeenCalledWith({ name: 'Kimyo', description: 'Organik', icon: '' });
    expect(screen.getByLabelText(/^Fan/)).toHaveValue('5');
    expect(screen.getByRole('option', { name: 'Kimyo' })).toBeInTheDocument();
    expect(await screen.findByText('"Kimyo" fani qo\'shildi')).toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('nom takrori (400) modal ichida maydon ostida; oyna ochiq qoladi', async () => {
    const user = userEvent.setup();
    subjectsApi.createSubject.mockRejectedValue(apiError(400, { name: ['Bu nomdagi fan allaqachon mavjud.'] }));
    renderForm();
    await screen.findByRole('option', { name: 'Fizika' });
    await user.click(screen.getByRole('button', { name: /Yangi fan qo'shish/ }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Nomi/), 'matematika');
    await user.click(within(dialog).getByRole('button', { name: "Qo'shish" }));
    expect(await within(dialog).findByText('Bu nomdagi fan allaqachon mavjud.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/Nomi/)).toHaveAccessibleDescription('Bu nomdagi fan allaqachon mavjud.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Bekor qilish' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('fan formasida tahrirlash/o‘chirish tugmalari yo‘q (faqat admin)', async () => {
    renderForm();
    await screen.findByRole('option', { name: 'Fizika' });
    expect(screen.queryByRole('button', { name: /fanni (tahrirlash|o'chirish)/i })).not.toBeInTheDocument();
  });
});

describe('TestForm: tahrirlash va qulflar', () => {
  it('draft: hamma maydon ochiq, saqlash PUT (to‘liq) bilan, toast va onSaved', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    testsApi.updateTest.mockResolvedValue({ ...TEST, title: 'Algebra 2' });
    renderForm({ test: TEST, onSaved });
    await screen.findByRole('option', { name: 'Fizika' });
    expect(screen.getByLabelText(/Test nomi/)).toHaveValue('Algebra');
    expect(screen.getByLabelText(/Davomiyligi/)).toHaveValue('45');
    expect(screen.getByLabelText(/^Fan/)).toHaveValue('1');
    expect(screen.getByRole('radio', { name: '2 marta' })).toBeChecked();
    expect(screen.getByRole('switch', { name: /Savollar tartibini/ })).toBeChecked();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText(/Test nomi/));
    await user.type(screen.getByLabelText(/Test nomi/), 'Algebra 2');
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(testsApi.updateTest).toHaveBeenCalledWith(11, expect.objectContaining({ title: 'Algebra 2', subject: 1, duration_minutes: 45, max_attempts: 2, difficulty: 'hard' }));
    expect(await screen.findByText('Test sozlamalari saqlandi')).toBeInTheDocument();
  });

  it('active: fan/davomiylik/qiyinlik/urinish/aralashtirish disabled + sabab; nom/tavsif/natija ochiq', async () => {
    const user = userEvent.setup();
    testsApi.updateTest.mockResolvedValue({ ...TEST, status: 'active' });
    renderForm({ test: { ...TEST, status: 'active' }, onSaved: vi.fn() });
    await screen.findByRole('option', { name: 'Fizika' });
    expect(screen.getAllByRole('note')[0]).toHaveTextContent(/Test faol: faqat nom, tavsif, sinf darajalari, til\/daraja va natijani ko'rsatish/);
    expect(screen.getByLabelText(/^Fan/)).toBeDisabled();
    expect(screen.getByLabelText(/^Fan/)).toHaveAccessibleDescription(/Test faol: bu sozlamani o'zgartirib bo'lmaydi/);
    expect(screen.getByLabelText('Qiyinlik')).toBeDisabled();
    expect(screen.getByLabelText(/Davomiyligi/)).toBeDisabled();
    expect(screen.getByRole('group', { name: 'Urinishlar soni' })).toBeDisabled();
    expect(screen.getByRole('switch', { name: /Savollar tartibini/ })).toBeDisabled();
    expect(screen.getByRole('switch', { name: /Variantlar tartibini/ })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Yangi fan qo'shish/ })).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Test nomi/)).toBeEnabled();
    expect(screen.getByLabelText('Tavsif')).toBeEnabled();
    expect(screen.getByRole('radio', { name: /Batafsil/ })).toBeEnabled();

    await user.click(screen.getByRole('radio', { name: /Batafsil/ }));
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(testsApi.updateTest).toHaveBeenCalled());
    // qulflangan maydonlar o‘zgarmagan holda yuboriladi (backend faqat o‘zgarganini rad etadi)
    expect(testsApi.updateTest.mock.calls[0][1]).toMatchObject({ show_results: 'detailed', subject: 1, duration_minutes: 45, max_attempts: 2 });
  });

  it('active: backend "Faol testda..." maydon xatosi ko‘rsatiladi', async () => {
    const user = userEvent.setup();
    testsApi.updateTest.mockRejectedValue(apiError(400, { duration_minutes: ["Faol testda bu maydonni o'zgartirib bo'lmaydi."] }));
    renderForm({ test: { ...TEST, status: 'active' }, onSaved: vi.fn() });
    await screen.findByRole('option', { name: 'Fizika' });
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    expect(await screen.findByText("Faol testda bu maydonni o'zgartirib bo'lmaydi.")).toBeInTheDocument();
  });

  it('completed: hamma maydon disabled, "Saqlash" tugmasi yo‘q, sabab aytilgan', async () => {
    renderForm({ test: { ...TEST, status: 'completed' } });
    await screen.findByRole('option', { name: 'Fizika' });
    expect(screen.getByRole('note')).toHaveTextContent(/yakunlangan/i);
    expect(screen.getByLabelText(/Test nomi/)).toBeDisabled();
    expect(screen.getByLabelText('Tavsif')).toBeDisabled();
    screen.getAllByRole('radio').forEach((r) => expect(r).toBeDisabled());
    screen.getAllByRole('switch').forEach((s) => expect(s).toBeDisabled());
    expect(screen.queryByRole('button', { name: 'Saqlash' })).not.toBeInTheDocument();
  });

  it('fani ro‘yxatda bo‘lmagan test ham o‘z fani bilan ko‘rinadi', async () => {
    renderForm({ test: { ...TEST, subject: 99, subject_name: 'Astronomiya' } });
    expect(await screen.findByRole('option', { name: 'Astronomiya' })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Fan/)).toHaveValue('99');
  });
});

describe('TestForm: to‘liq ekran rejimi', () => {
  const HINT = /O'quvchi test davomida to'liq ekrandan chiqsa, bu tab almashtirish kabi qayd etiladi va u davom etish uchun qaytishi kerak\. Ba'zi qurilmalarda \(masalan iPhone\) brauzer to'liq ekranni qo'llab-quvvatlamaydi — u yerda talab qo'llanmaydi\./;
  const sw = () => screen.getByRole('switch', { name: "To'liq ekranda yechish talab qilinadi" });

  it('yaratish: default o‘chiq, hint matni aniq; yoqilsa payload require_fullscreen=true', async () => {
    const user = userEvent.setup();
    testsApi.createTest.mockResolvedValue({ id: 5, title: 'Yangi test' });
    renderForm({ onSaved: vi.fn() });
    expect(sw()).not.toBeChecked();
    expect(sw()).toBeEnabled();
    expect(sw()).toHaveAccessibleDescription(HINT);
    await fillValid(user);
    await user.click(sw());
    expect(sw()).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    await waitFor(() => expect(testsApi.createTest).toHaveBeenCalled());
    expect(testsApi.createTest.mock.calls[0][0]).toMatchObject({ require_fullscreen: true });
  });

  it('o‘chiq holatda payload require_fullscreen=false', async () => {
    const user = userEvent.setup();
    testsApi.createTest.mockResolvedValue({ id: 5, title: 'Yangi test' });
    renderForm({ onSaved: vi.fn() });
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    await waitFor(() => expect(testsApi.createTest).toHaveBeenCalled());
    expect(testsApi.createTest.mock.calls[0][0].require_fullscreen).toBe(false);
  });

  it('draft tahrirlash: serverdagi qiymat bilan to‘ldiriladi va PUT ga yuboriladi', async () => {
    const user = userEvent.setup();
    testsApi.updateTest.mockResolvedValue({ ...TEST, require_fullscreen: true });
    renderForm({ test: { ...TEST, require_fullscreen: true }, onSaved: vi.fn() });
    await screen.findByRole('option', { name: 'Fizika' });
    expect(sw()).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(testsApi.updateTest).toHaveBeenCalled());
    expect(testsApi.updateTest.mock.calls[0][1]).toMatchObject({ require_fullscreen: true });
  });

  it('active va completed: qulflangan + sabab matni (qiymat o‘zgarmagan holda yuboriladi)', async () => {
    const user = userEvent.setup();
    testsApi.updateTest.mockResolvedValue({ ...TEST, status: 'active', require_fullscreen: true });
    const { unmount } = renderForm({ test: { ...TEST, status: 'active', require_fullscreen: true }, onSaved: vi.fn() });
    await screen.findByRole('option', { name: 'Fizika' });
    expect(sw()).toBeDisabled();
    expect(sw()).toBeChecked();
    expect(sw()).toHaveAccessibleDescription(/Test faol: bu sozlamani o'zgartirib bo'lmaydi/);
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(testsApi.updateTest).toHaveBeenCalled());
    expect(testsApi.updateTest.mock.calls[0][1]).toMatchObject({ require_fullscreen: true });
    unmount();

    renderForm({ test: { ...TEST, status: 'completed', require_fullscreen: false } });
    await screen.findByRole('option', { name: 'Fizika' });
    expect(sw()).toBeDisabled();
    expect(sw()).toHaveAccessibleDescription(/Yakunlangan testni tahrirlab bo'lmaydi/);
  });

  it('backend require_fullscreen xatosi forma tepasida banner (role=alert) da ko‘rsatiladi', async () => {
    const user = userEvent.setup();
    testsApi.updateTest.mockRejectedValue(apiError(400, { require_fullscreen: ["Faol testda bu maydonni o'zgartirib bo'lmaydi."] }));
    renderForm({ test: { ...TEST, status: 'active' }, onSaved: vi.fn() });
    await screen.findByRole('option', { name: 'Fizika' });
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Faol testda bu maydonni o'zgartirib bo'lmaydi.");
  });
});

describe('TestForm: a11y (axe)', () => {
  it('yaratish va xato holati', async () => {
    const user = userEvent.setup();
    const { container } = renderForm();
    await screen.findByRole('option', { name: 'Fizika' });
    let v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    await screen.findByText('Test nomi majburiy.');
    v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });

  it('active (qulflangan) holat', async () => {
    const { container } = renderForm({ test: { ...TEST, status: 'active' } });
    await screen.findByRole('option', { name: 'Fizika' });
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
