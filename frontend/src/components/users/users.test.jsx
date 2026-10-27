import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TemporaryPasswordModal from './TemporaryPasswordModal';
import ResetPasswordFlow from './ResetPasswordFlow';
import UserCreateModal from './UserCreateModal';
import BulkStudentsModal from './BulkStudentsModal';
import { translate } from '../../i18n/core';
import * as usersApi from '../../api/users';
import * as classesApi from '../../api/classes';
import * as downloadApi from '../../api/download';
import * as clipboard from '../../utils/clipboard';
import toast from 'react-hot-toast';
import { apiError, deferred, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';

vi.mock('../../api/users', async (importOriginal) => ({
  ...(await importOriginal()),
  resetPassword: vi.fn(),
  createUser: vi.fn(),
  bulkCreateStudents: vi.fn(),
}));
vi.mock('../../api/classes', () => ({ listClasses: vi.fn() }));
vi.mock('../../api/download', async (importOriginal) => ({
  ...(await importOriginal()),
  downloadFile: vi.fn(),
  saveBlob: vi.fn(),
}));
vi.mock('react-hot-toast', () => {
  const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() });
  return { default: toast, toast };
});
vi.mock('../../utils/clipboard', () => ({ copyText: vi.fn() }));

const TARGET = { id: 5, username: 'ali', first_name: 'Ali', last_name: 'Valiyev' };
const RESET_OK = { username: 'ali', full_name: 'Ali Valiyev', temporary_password: 'Xk7mPq4Rtz', must_change_password: true };

const xlsxFile = (name = 'oquvchilar.xlsx', size = 1000) => new File([new Uint8Array(size)], name, { type: 'application/octet-stream' });

beforeEach(() => {
  vi.clearAllMocks();
  classesApi.listClasses.mockResolvedValue(page([{ id: 3, name: '9-A', owner_name: 'Ustoz' }]));
  clipboard.copyText.mockResolvedValue(true);
});

describe('TemporaryPasswordModal', () => {
  const account = { username: 'ali', full_name: 'Ali Valiyev', temporary_password: 'Xk7mPq4Rtz' };

  it('login, ism, katta parol, bir martalik ogohlantirish va uzatish matni', async () => {
    renderPage(<TemporaryPasswordModal account={account} onClose={() => {}} />);
    const dialog = await screen.findByRole('dialog', { name: 'Vaqtinchalik parol' });
    expect(within(dialog).getByText('ali')).toBeInTheDocument();
    expect(within(dialog).getByText('Ali Valiyev')).toBeInTheDocument();
    expect(screen.getByTestId('temp-password')).toHaveTextContent('Xk7mPq4Rtz');
    expect(within(dialog).getByText(/faqat bir marta ko'rsatiladi/i)).toBeInTheDocument();
    expect(dialog.textContent).toContain('Login: ali');
    expect(dialog.textContent).toContain('Parol: Xk7mPq4Rtz');
    expect(dialog.textContent).toContain("Tizimga kirgach yangi parol qo'yishingiz kerak");
  });

  it('nusxalash tugmalari buferga yozadi; clipboard xatosida xabar', async () => {
    const user = userEvent.setup();
    renderPage(<TemporaryPasswordModal account={account} onClose={() => {}} />);
    await user.click(await screen.findByRole('button', { name: /vaqtinchalik parolni nusxalash/i }));
    expect(clipboard.copyText).toHaveBeenLastCalledWith('Xk7mPq4Rtz');
    await user.click(screen.getByRole('button', { name: /foydalanuvchiga uzatish uchun matnni nusxalash/i }));
    expect(clipboard.copyText.mock.calls.at(-1)[0]).toBe("Login: ali\nParol: Xk7mPq4Rtz\nTizimga kirgach yangi parol qo'yishingiz kerak.");
    clipboard.copyText.mockResolvedValue(false);
    await user.click(screen.getByRole('button', { name: /vaqtinchalik parolni nusxalash/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/nusxalab bo'lmadi/i)));
  });

  it('Yopish onClose ni chaqiradi; parol localStorage\'da yo\'q; axe', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderPage(<TemporaryPasswordModal account={account} onClose={onClose} />);
    const v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
    expect(JSON.stringify(Object.entries(localStorage))).not.toContain('Xk7mPq4Rtz');
    await user.click(screen.getAllByRole('button', { name: 'Yopish' })[1]);
    expect(onClose).toHaveBeenCalled();
  });
});

describe('ResetPasswordFlow', () => {
  const Host = ({ onDone }) => {
    const [open, setOpen] = useState(true);
    return open ? <ResetPasswordFlow target={TARGET} onClose={() => setOpen(false)} onDone={onDone} /> : <p>yopildi</p>;
  };

  it('tasdiq oynasi oqibatni aytadi; tasdiqlansa parol oynasi chiqadi; yopilganda parol DOM\'dan yo\'qoladi', async () => {
    const user = userEvent.setup();
    usersApi.resetPassword.mockResolvedValue(RESET_OK);
    const onDone = vi.fn();
    renderPage(<Host onDone={onDone} />);
    const confirm = await screen.findByRole('dialog', { name: 'Parolni tiklash' });
    expect(confirm).toHaveTextContent('Eski parol ishlamay qoladi');
    expect(confirm).toHaveTextContent('tizimdan chiqariladi');
    await user.click(within(confirm).getByRole('button', { name: /ha, parolni tiklash/i }));

    expect(await screen.findByTestId('temp-password')).toHaveTextContent('Xk7mPq4Rtz');
    expect(usersApi.resetPassword).toHaveBeenCalledWith(5);
    expect(onDone).toHaveBeenCalled();
    await user.click(screen.getAllByRole('button', { name: 'Yopish' })[1]);
    expect(await screen.findByText('yopildi')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('Xk7mPq4Rtz');
  });

  it.each([
    [404, {}, /sizning sinfingizga tegishli emas/],
    [400, { detail: "O'z parolingizni tiklab bo'lmaydi.", code: 'cannot_reset_self' }, /Profil sahifasidagi/],
    [400, { detail: 'Foydalanuvchi faol emas.', code: 'user_inactive' }, /faollashtiring/i],
    [409, { detail: 'Band.', code: 'conflict' }, /Band\./],
  ])('xato %s dialog ichida ko\'rsatiladi, parol oynasi ochilmaydi', async (status, data, re) => {
    const user = userEvent.setup();
    usersApi.resetPassword.mockRejectedValue(apiError(status, data));
    renderPage(<Host />);
    await user.click(await screen.findByRole('button', { name: /ha, parolni tiklash/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(re);
    expect(screen.queryByTestId('temp-password')).toBeNull();
  });

  it('429: o\'zbekcha throttle xabari', async () => {
    const user = userEvent.setup();
    usersApi.resetPassword.mockRejectedValue(apiError(429, { detail: 'Request was throttled.' }, { 'retry-after': '12' }));
    renderPage(<Host />);
    await user.click(await screen.findByRole('button', { name: /ha, parolni tiklash/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('12 soniyadan keyin');
  });
});

describe('UserCreateModal', () => {
  it('mijoz validatsiyasi: bo\'sh/qisqa/noto\'g\'ri login va email; API chaqirilmaydi', async () => {
    const user = userEvent.setup();
    renderPage(<UserCreateModal onClose={() => {}} onCreated={() => {}} />);
    await user.click(await screen.findByRole('button', { name: 'Yaratish' }));
    expect(screen.getByText('Login kiritilishi shart.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^login/i), 'a b');
    await user.type(screen.getByLabelText(/^email/i), 'xato');
    await user.click(screen.getByRole('button', { name: 'Yaratish' }));
    expect(screen.getByText(/faqat lotin harflari/i)).toBeInTheDocument();
    expect(screen.getByText("Email noto'g'ri formatda.")).toBeInTheDocument();
    expect(usersApi.createUser).not.toHaveBeenCalled();
  });

  it('parol maydoni yo\'q; muvaffaqiyatda payload (bo\'sh maydonlarsiz) va onCreated', async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    usersApi.createUser.mockResolvedValue({ id: 9, username: 'new.user', temporary_password: 'Abc123Def4' });
    renderPage(<UserCreateModal onClose={() => {}} onCreated={onCreated} />);
    expect(screen.queryByLabelText(/parol/i)).toBeNull();
    await user.type(await screen.findByLabelText(/^login/i), 'new.user');
    await user.type(screen.getByLabelText(/^ism$/i), 'Ali');
    await user.selectOptions(screen.getByLabelText(/^rol/i), 'teacher');
    await user.click(screen.getByRole('button', { name: 'Yaratish' }));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(usersApi.createUser).toHaveBeenCalledWith({ username: 'new.user', role: 'teacher', first_name: 'Ali' });
    expect(onCreated.mock.calls[0][0].temporary_password).toBe('Abc123Def4');
  });

  it('backend maydon xatolari (username band, email) maydon ostida', async () => {
    const user = userEvent.setup();
    usersApi.createUser.mockRejectedValue(apiError(400, { username: ['Bu login band.'], email: ['Bu email band.'] }));
    renderPage(<UserCreateModal onClose={() => {}} onCreated={() => {}} />);
    await user.type(await screen.findByLabelText(/^login/i), 'ali');
    await user.click(screen.getByRole('button', { name: 'Yaratish' }));
    expect(await screen.findByText('Bu login band.')).toBeInTheDocument();
    expect(screen.getByText('Bu email band.')).toBeInTheDocument();
    expect(screen.getByLabelText(/^login/i)).toHaveAttribute('aria-invalid', 'true');
  });

  it('umumiy xato banner; axe', async () => {
    const user = userEvent.setup();
    usersApi.createUser.mockRejectedValue(apiError(403, { detail: "Ruxsat yo'q." }));
    renderPage(<UserCreateModal onClose={() => {}} onCreated={() => {}} />);
    await user.type(await screen.findByLabelText(/^login/i), 'ali');
    await user.click(screen.getByRole('button', { name: 'Yaratish' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Ruxsat yo'q.");
    const v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('BulkStudentsModal', () => {
  const upload = async (user, file = xlsxFile()) => {
    const input = await screen.findByLabelText(/fayl \(\.xlsx yoki \.csv\)/i);
    await user.upload(input, file);
    return input;
  };
  const submitBtn = () => screen.getByRole('button', { name: /^yaratish$/i });

  it('fayl tekshiruvi: kengaytma, 2 MB, bo\'sh fayl; yuborilmaydi', async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderPage(<BulkStudentsModal onClose={() => {}} />);
    const input = await upload(user, xlsxFile('a.pdf'));
    expect(screen.getByText('Faqat .xlsx yoki .csv fayl yuklash mumkin.')).toBeInTheDocument();
    await user.upload(input, xlsxFile('a.xlsx', 2 * 1024 * 1024 + 1));
    expect(screen.getByText(/2 MB dan oshmasligi/)).toBeInTheDocument();
    await user.upload(input, xlsxFile('a.csv', 0));
    expect(screen.getByText("Fayl bo'sh.")).toBeInTheDocument();
    await user.click(submitBtn());
    expect(usersApi.bulkCreateStudents).not.toHaveBeenCalled();
  });

  it('fayl tanlanmasdan yuborish xato beradi', async () => {
    const user = userEvent.setup();
    renderPage(<BulkStudentsModal onClose={() => {}} />);
    await user.click(await screen.findByRole('button', { name: /^yaratish$/i }));
    expect(screen.getByText(/avval \.xlsx yoki \.csv faylni tanlang/i)).toBeInTheDocument();
    expect(usersApi.bulkCreateStudents).not.toHaveBeenCalled();
  });

  it('shablonni yuklab olish downloadFile ni chaqiradi; xatoda toast', async () => {
    const user = userEvent.setup();
    downloadApi.downloadFile.mockResolvedValueOnce('shablon.xlsx');
    renderPage(<BulkStudentsModal onClose={() => {}} />);
    await user.click(await screen.findByRole('button', { name: /shablonni yuklab olish/i }));
    expect(downloadApi.downloadFile).toHaveBeenCalledWith('/users/bulk-students/template/', expect.objectContaining({ fallbackName: expect.stringContaining('.xlsx') }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Shablon yuklab olindi: shablon.xlsx'));
    downloadApi.downloadFile.mockRejectedValueOnce(apiError(429, {}, {}));
    await user.click(screen.getByRole('button', { name: /shablonni yuklab olish/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/juda ko'p urinish/i)));
  });

  it('sinf oldindan tanlangan (classId): Select yo\'q, class_id yuboriladi, listClasses chaqirilmaydi', async () => {
    const user = userEvent.setup();
    usersApi.bulkCreateStudents.mockResolvedValue({ kind: 'json', data: { created: 1, class_added: 1, accounts: [{ row: 2, full_name: 'A B', username: 'b.a', temporary_password: 'Pw1234abcd' }] } });
    renderPage(<BulkStudentsModal classId="3" className="9-A" onClose={() => {}} />);
    expect(await screen.findByText('9-A')).toBeInTheDocument();
    expect(screen.queryByLabelText(/sinfga qo'shish/i)).toBeNull();
    expect(classesApi.listClasses).not.toHaveBeenCalled();
    await upload(user);
    await user.click(submitBtn());
    await screen.findByText(/1 ta o'quvchi yaratildi/);
    expect(usersApi.bulkCreateStudents.mock.calls[0][0]).toMatchObject({ classId: '3', nameOrder: 'last_first', response: 'xlsx' });
  });

  it('sinf Select (ixtiyoriy), name_order va format tanlovi payloadga tushadi; json jadval + nusxalash + CSV + yopishda tasdiq', async () => {
    const user = userEvent.setup();
    const accounts = [
      { row: 2, full_name: 'Karimov Azizbek', username: 'karimov.azizbek', temporary_password: 'Pw1234abcd' },
      { row: 3, full_name: 'Oʻrinova Dilnoza', username: 'orinova.dilnoza', temporary_password: 'Qq9876zyxw' },
    ];
    usersApi.bulkCreateStudents.mockResolvedValue({ kind: 'json', data: { created: 2, class_added: 2, accounts } });
    const onDone = vi.fn();
    const onClose = vi.fn();
    renderPage(<BulkStudentsModal showOwner onClose={onClose} onDone={onDone} />);
    await user.selectOptions(await screen.findByLabelText(/sinfga qo'shish/i), '3');
    expect(screen.getByRole('option', { name: '9-A (Ustoz)' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /ism familiya/i }));
    await user.click(screen.getByRole('radio', { name: /ekranda ko'rsatish/i }));
    await upload(user, xlsxFile('x.csv'));
    await user.click(submitBtn());

    const table = await screen.findByRole('table', { name: 'Yaratilgan akkauntlar' });
    expect(usersApi.bulkCreateStudents.mock.calls[0][0]).toMatchObject({ classId: '3', nameOrder: 'first_last', response: 'json' });
    expect(within(table).getByText('karimov.azizbek')).toBeInTheDocument();
    expect(within(table).getByText('Qq9876zyxw')).toBeInTheDocument();
    expect(screen.getByText(/2 ta o'quvchi sinfga qo'shildi/)).toBeInTheDocument();
    expect(screen.getByText(/parollar faqat bir marta ko'rsatiladi/i)).toBeInTheDocument();
    expect(onDone).toHaveBeenCalledTimes(1);

    // Yopish: tasdiq so'raladi; "Yo'q" qaytaradi
    await user.click(screen.getAllByRole('button', { name: 'Yopish' }).at(-1));
    const ask = await screen.findByRole('dialog', { name: 'Parollarni saqlab oldingizmi?' });
    await user.click(within(ask).getByRole('button', { name: /yo'q, qaytish/i }));
    expect(onClose).not.toHaveBeenCalled();

    // Hammasini nusxalash -> tasdiqsiz yopiladi
    await user.click(screen.getByRole('button', { name: /barcha akkaunt ma'lumotlarini nusxalash/i }));
    const copied = clipboard.copyText.mock.calls.at(-1)[0];
    expect(copied.split('\n')).toHaveLength(3);
    expect(copied).toContain('karimov.azizbek\tPw1234abcd'.replace('\t', '\t'));
    await user.click(screen.getAllByRole('button', { name: 'Yopish' }).at(-1));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('json: tasdiq "Ha, yopish" oynani yopadi; CSV yuklab olish saveBlob (BOM, himoyalangan katak) chaqiradi', async () => {
    const user = userEvent.setup();
    usersApi.bulkCreateStudents.mockResolvedValue({
      kind: 'json',
      data: { created: 1, class_added: 0, accounts: [{ row: 2, full_name: 'A B', username: 'b.a', temporary_password: 'Pw1234abcd' }] },
    });
    const onClose = vi.fn();
    renderPage(<BulkStudentsModal onClose={onClose} />);
    await upload(user);
    await user.click(submitBtn());
    await screen.findByRole('table', { name: 'Yaratilgan akkauntlar' });
    await user.click(screen.getByRole('button', { name: /csv yuklab olish/i }));
    const blob = downloadApi.saveBlob.mock.calls[0][0];
    const text = await new Promise((res) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.readAsText(blob);
    });
    expect(text).toContain('b.a,Pw1234abcd');
    expect(downloadApi.saveBlob.mock.calls[0][1]).toMatch(/\.csv$/);
    await user.click(screen.getAllByRole('button', { name: 'Yopish' }).at(-1));
    expect(onClose).toHaveBeenCalled(); // CSV saqlangan -> tasdiqsiz
  });

  it('xlsx rejimi: blob saqlanadi (Content-Disposition nomi), xulosa, parol ekranda yo\'q', async () => {
    const user = userEvent.setup();
    const blob = new Blob(['x']);
    usersApi.bulkCreateStudents.mockResolvedValue({ kind: 'xlsx', blob, filename: 'oquvchilar_2026-10-21.xlsx', created: 7 });
    const onDone = vi.fn();
    renderPage(<BulkStudentsModal onClose={() => {}} onDone={onDone} />);
    await upload(user);
    await user.click(submitBtn());
    expect(await screen.findByText(/7 ta o'quvchi yaratildi/)).toBeInTheDocument();
    expect(downloadApi.saveBlob).toHaveBeenCalledWith(blob, 'oquvchilar_2026-10-21.xlsx');
    expect(screen.getByText('oquvchilar_2026-10-21.xlsx')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
    expect(onDone).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /faylni qayta yuklab olish/i }));
    expect(downloadApi.saveBlob).toHaveBeenCalledTimes(2);
  });

  it('import_errors: qatorma-qator jadval, "hech kim yaratilmadi", boshqa fayl tanlash formaga qaytaradi', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    usersApi.bulkCreateStudents.mockRejectedValue(
      apiError(400, {
        detail: 'Import bekor qilindi.',
        code: 'import_errors',
        errors: [
          { row: 3, errors: ["full_name '=cmd' formula bilan boshlanadi."] },
          { row: 5, errors: ['Username band.', "Username formati noto'g'ri."] },
        ],
      }),
    );
    renderPage(<BulkStudentsModal onClose={() => {}} onDone={onDone} />);
    await upload(user);
    await user.click(submitBtn());
    expect(await screen.findByText(/2 ta qatorda xato — hech kim yaratilmadi/)).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Fayldagi xato qatorlar' });
    expect(within(table).getByText('Username band.')).toBeInTheDocument();
    expect(within(table).getByText('5')).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /boshqa fayl tanlash/i }));
    expect(await screen.findByRole('button', { name: /^yaratish$/i })).toBeInTheDocument();
  });

  it.each([
    ['too_many_rows', 400, "Faylda 100 tadan ko'p qator bor.", /100 tadan ko'p bo'lmagan qatorli qismlarga/],
    ['invalid_class', 400, 'Sinf topilmadi yoki sizga tegishli emas.', /Sinfni qayta tanlang/],
    ['file_too_large', 400, 'Fayl juda katta.', /2 MB/],
    ['missing_column', 400, 'full_name ustuni yo\'q.', /full_name/],
    ['conflict', 409, 'Username to\'qnashuvi.', /Bir lahzadan keyin/],
  ])('%s: aniq xabar + maslahat, forma ochiq qoladi', async (code, status, detail, hint) => {
    const user = userEvent.setup();
    usersApi.bulkCreateStudents.mockRejectedValue(apiError(status, { detail, code }));
    renderPage(<BulkStudentsModal onClose={() => {}} />);
    await upload(user);
    await user.click(submitBtn());
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(detail);
    expect(alert.textContent).toMatch(hint);
    expect(submitBtn()).toBeEnabled();
  });

  it('429 va 415 xabarlari', async () => {
    const user = userEvent.setup();
    usersApi.bulkCreateStudents.mockRejectedValueOnce(apiError(429, {}, { 'retry-after': '20' }));
    renderPage(<BulkStudentsModal onClose={() => {}} />);
    await upload(user);
    await user.click(submitBtn());
    expect(await screen.findByRole('alert')).toHaveTextContent('20 soniyadan keyin');
    usersApi.bulkCreateStudents.mockRejectedValueOnce(apiError(415, { detail: "Fayl turi qo'llab-quvvatlanmaydi." }));
    await user.click(submitBtn());
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent("Fayl turi qo'llab-quvvatlanmaydi."));
  });

  it('kutish holati: progress matni, double-submit yo\'q, yopib bo\'lmaydi, bekor qilish AbortSignal ni abort qiladi', async () => {
    const user = userEvent.setup();
    const d = deferred();
    let signal;
    usersApi.bulkCreateStudents.mockImplementation((_args, opts) => {
      signal = opts.signal;
      return d.promise;
    });
    const onClose = vi.fn();
    const onDone = vi.fn();
    renderPage(<BulkStudentsModal onClose={onClose} onDone={onDone} />);
    await upload(user);
    await user.click(submitBtn());
    expect(await screen.findByText(/bu bir necha daqiqa olishi mumkin/i)).toBeInTheDocument();
    expect(screen.getByText(/sahifani yopmang/i)).toBeInTheDocument();
    // double submit: forma yashirin, submit hodisasi ham ikkinchi so'rov yubormaydi
    fireEvent.submit(document.getElementById('bulk-students-form'));
    expect(usersApi.bulkCreateStudents).toHaveBeenCalledTimes(1);
    // Esc va X yopmaydi
    await user.keyboard('{Escape}');
    await user.click(screen.getAllByRole('button', { name: 'Yopish' })[0]);
    expect(onClose).not.toHaveBeenCalled();
    expect(signal.aborted).toBe(false);

    await user.click(screen.getByRole('button', { name: /so'rovni bekor qilish/i }));
    expect(signal.aborted).toBe(true);
    d.reject(Object.assign(new Error('canceled'), { code: 'ERR_CANCELED' }));
    await waitFor(() => expect(document.body.textContent).toContain(translate('users.bulk.cancelled')));
    expect(onDone).toHaveBeenCalled(); // server ishni bajargan bo'lishi mumkin
    expect(submitBtn()).toBeEnabled();
  });

  it('timeout (ECONNABORTED): server ishni davom ettirgan bo\'lishi mumkinligi aytiladi', async () => {
    const user = userEvent.setup();
    usersApi.bulkCreateStudents.mockRejectedValue(Object.assign(new Error('timeout'), { isAxiosError: true, code: 'ECONNABORTED' }));
    renderPage(<BulkStudentsModal onClose={() => {}} />);
    await upload(user);
    await user.click(submitBtn());
    expect(await screen.findByRole('alert')).toHaveTextContent(translate('users.bulk.timeout'));
  });

  it('axe: forma va json natija', async () => {
    const user = userEvent.setup();
    usersApi.bulkCreateStudents.mockResolvedValue({
      kind: 'json',
      data: { created: 1, class_added: 0, accounts: [{ row: 2, full_name: 'A B', username: 'b.a', temporary_password: 'Pw1234abcd' }] },
    });
    renderPage(<BulkStudentsModal onClose={() => {}} />);
    await screen.findByLabelText(/fayl \(\.xlsx yoki \.csv\)/i);
    let v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
    await upload(user);
    await user.click(submitBtn());
    await screen.findByRole('table', { name: 'Yaratilgan akkauntlar' });
    v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
  });
});
