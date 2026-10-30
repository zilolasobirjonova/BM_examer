import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import TeacherBanks from './TeacherBanks';
import * as banksApi from '../../api/banks';
import * as subjectsApi from '../../api/subjects';
import { apiError, deferred, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/banks', () => ({ listBanks: vi.fn(), createBank: vi.fn(), updateBank: vi.fn(), deleteBank: vi.fn() }));
vi.mock('../../api/subjects', () => ({ listSubjects: vi.fn(), createSubject: vi.fn() }));

const teacher = makeUser('teacher', { id: 7 });
const B = (id, name, extra = {}) => ({ id, name, subject: 1, subject_name: 'Matematika', questions_count: 12, created_at: '2026-04-01T10:00:00Z', ...extra });
const ROWS = [B(1, 'Algebra bank'), B(2, 'Geometriya bank', { subject: 2, subject_name: 'Fizika', questions_count: 0 })];
const SUBJECTS = page([{ id: 1, name: 'Matematika' }, { id: 2, name: 'Fizika' }]);
const lastParams = () => banksApi.listBanks.mock.calls.at(-1)[0];

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.pathname + loc.search}</p>;
}
const renderList = (route = '/teacher/banks', user = teacher) =>
  renderPage(
    <>
      <Routes>
        <Route path="/teacher/banks" element={<TeacherBanks />} />
        <Route path="/teacher/banks/:id" element={<Where />} />
      </Routes>
      <Toaster />
    </>,
    { route, user },
  );

beforeEach(() => {
  vi.clearAllMocks();
  banksApi.listBanks.mockImplementation(() => Promise.resolve(page(ROWS)));
  subjectsApi.listSubjects.mockResolvedValue(SUBJECTS);
});

describe('TeacherBanks: ro‘yxat', () => {
  it('nom (havola), fan, savollar soni, sana; sarlavha', async () => {
    renderList();
    const row = await screen.findByRole('row', { name: /Algebra bank/ });
    expect(within(row).getByRole('link', { name: 'Algebra bank' })).toHaveAttribute('href', '/teacher/banks/1');
    expect(within(row).getByText('Matematika')).toBeInTheDocument();
    expect(within(row).getByText('12')).toBeInTheDocument();
    expect(within(row).getByText('01.04.2026')).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Savol banki | BM Examer'));
    expect(lastParams()).toEqual({ page: 1, page_size: 20, search: '', subject: '', ordering: '-created_at' });
  });

  it('URL filtrlari: fan, qidiruv, tartib, sahifa', async () => {
    renderList('/teacher/banks?subject=2&search=geo&ordering=name&page=2&page_size=10');
    await screen.findByText('Algebra bank');
    expect(lastParams()).toEqual({ page: 2, page_size: 10, search: 'geo', subject: '2', ordering: 'name' });
    await screen.findByRole('option', { name: 'Fizika' });
    expect(screen.getByLabelText("Fan bo'yicha")).toHaveValue('2');
  });

  it('fan filtri 1-sahifaga qaytaradi', async () => {
    const user = userEvent.setup();
    renderList('/teacher/banks?page=3');
    await screen.findByText('Algebra bank');
    await screen.findByRole('option', { name: 'Fizika' });
    await user.selectOptions(screen.getByLabelText("Fan bo'yicha"), 'Fizika');
    await waitFor(() => expect(lastParams()).toMatchObject({ subject: '2', page: 1 }));
  });

  it('qator bosilsa bank tafsiloti ochiladi', async () => {
    const user = userEvent.setup();
    renderList();
    const row = await screen.findByRole('row', { name: /Geometriya bank/ });
    await user.click(within(row).getAllByRole('cell')[1]);
    expect(await screen.findByTestId('where')).toHaveTextContent('/teacher/banks/2');
  });

  it('yuklanish, bo‘sh holat (yangi bank taklifi), filtrli bo‘sh holat, xato', async () => {
    const user = userEvent.setup();
    const d = deferred();
    banksApi.listBanks.mockReturnValueOnce(d.promise);
    const first = renderList();
    expect(screen.getByRole('status')).toHaveTextContent('Yuklanmoqda');
    d.resolve(page([]));
    expect(await screen.findByText("Hali savol banki yo'q")).toBeInTheDocument();
    first.unmount();
    banksApi.listBanks.mockResolvedValueOnce(page([]));
    const second = renderList('/teacher/banks?search=zz');
    expect(await screen.findByText('Hech narsa topilmadi')).toBeInTheDocument();
    second.unmount();
    banksApi.listBanks.mockRejectedValueOnce(apiError(500, '<html>'));
    renderList();
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
    await user.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByText('Algebra bank')).toBeInTheDocument();
  });
});

describe('TeacherBanks: yaratish, tahrirlash, o‘chirish', () => {
  it('Yangi bank: validatsiya, POST, toast va ro‘yxat yangilanadi', async () => {
    const user = userEvent.setup();
    banksApi.createBank.mockResolvedValue(B(9, 'Yangi'));
    renderList();
    await screen.findByText('Algebra bank');
    await user.click(screen.getAllByRole('button', { name: 'Yangi bank' })[0]);
    const dialog = await screen.findByRole('dialog', { name: 'Yangi savol banki' });
    await user.click(within(dialog).getByRole('button', { name: 'Yaratish' }));
    expect(within(dialog).getByText('Bank nomi majburiy.')).toBeInTheDocument();
    expect(within(dialog).getByText('Fanni tanlang.')).toBeInTheDocument();
    expect(banksApi.createBank).not.toHaveBeenCalled();
    await user.type(within(dialog).getByLabelText(/Nomi/), '  Yangi  ');
    await within(dialog).findByRole('option', { name: 'Fizika' });
    await user.selectOptions(within(dialog).getByLabelText(/Fan/), 'Fizika');
    const before = banksApi.listBanks.mock.calls.length;
    await user.click(within(dialog).getByRole('button', { name: 'Yaratish' }));
    await waitFor(() => expect(banksApi.createBank).toHaveBeenCalledWith({ name: 'Yangi', subject: 2 }));
    expect(await screen.findByText('"Yangi" banki yaratildi')).toBeInTheDocument();
    await waitFor(() => expect(banksApi.listBanks.mock.calls.length).toBeGreaterThan(before));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('backend maydon xatosi (nom takrori) maydon ostida', async () => {
    const user = userEvent.setup();
    banksApi.createBank.mockRejectedValue(apiError(400, { name: ['Bunday nomli bank bor.'] }));
    renderList();
    await screen.findByText('Algebra bank');
    await user.click(screen.getAllByRole('button', { name: 'Yangi bank' })[0]);
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Nomi/), 'Algebra bank');
    await within(dialog).findByRole('option', { name: 'Fizika' });
    await user.selectOptions(within(dialog).getByLabelText(/Fan/), 'Matematika');
    await user.click(within(dialog).getByRole('button', { name: 'Yaratish' }));
    expect(await within(dialog).findByText('Bunday nomli bank bor.')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('o‘qituvchi bank formasida "Yangi fan" tugmasini ko‘rmaydi (fanni faqat admin qo‘shadi)', async () => {
    const user = userEvent.setup();
    renderList();
    await screen.findByText('Algebra bank');
    await user.click(screen.getAllByRole('button', { name: 'Yangi bank' })[0]);
    const dialog = await screen.findByRole('dialog', { name: 'Yangi savol banki' });
    expect(within(dialog).queryByRole('button', { name: 'Yangi fan' })).toBeNull();
    expect(within(dialog).getByLabelText(/Fan/)).toBeInTheDocument();
  });

  it('admin: Yangi fan qo‘shish (5a NewSubjectModal qayta ishlatiladi) va tanlanadi', async () => {
    const user = userEvent.setup();
    subjectsApi.createSubject.mockResolvedValue({ id: 5, name: 'Kimyo' });
    renderList('/teacher/banks', makeUser('admin', { id: 1 }));
    await screen.findByText('Algebra bank');
    await user.click(screen.getAllByRole('button', { name: 'Yangi bank' })[0]);
    const dialog = await screen.findByRole('dialog', { name: 'Yangi savol banki' });
    await user.click(within(dialog).getByRole('button', { name: 'Yangi fan' }));
    const sub = await screen.findByRole('dialog', { name: "Yangi fan qo'shish" });
    await user.type(within(sub).getByLabelText(/Nomi/), 'Kimyo');
    await user.click(within(sub).getByRole('button', { name: "Qo'shish" }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: "Yangi fan qo'shish" })).toBeNull());
    expect(within(screen.getByRole('dialog', { name: 'Yangi savol banki' })).getByLabelText(/Fan/)).toHaveValue('5');
  });

  it('Tahrirlash: faqat o‘zgargan maydon PATCH qilinadi', async () => {
    const user = userEvent.setup();
    banksApi.updateBank.mockResolvedValue(B(1, 'Algebra 2'));
    renderList();
    const row = await screen.findByRole('row', { name: /Algebra bank/ });
    await user.click(within(row).getByRole('button', { name: 'Tahrirlash: Algebra bank' }));
    const dialog = await screen.findByRole('dialog', { name: 'Bankni tahrirlash' });
    const name = within(dialog).getByLabelText(/Nomi/);
    expect(name).toHaveValue('Algebra bank');
    await user.clear(name);
    await user.type(name, 'Algebra 2');
    await user.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(banksApi.updateBank).toHaveBeenCalledWith(1, { name: 'Algebra 2' }));
    expect(await screen.findByText('Bank saqlandi')).toBeInTheDocument();
  });

  it('O‘chirish: tasdiq (savollar soni aytiladi), DELETE, toast', async () => {
    const user = userEvent.setup();
    banksApi.deleteBank.mockResolvedValue({});
    renderList();
    const row = await screen.findByRole('row', { name: /Algebra bank/ });
    await user.click(within(row).getByRole('button', { name: "O'chirish: Algebra bank" }));
    const dialog = await screen.findByRole('dialog', { name: "Bankni o'chirish" });
    expect(dialog).toHaveTextContent('12 ta savol');
    await user.click(within(dialog).getByRole('button', { name: "Ha, o'chirish" }));
    await waitFor(() => expect(banksApi.deleteBank).toHaveBeenCalledWith(1));
    expect(await screen.findByText('"Algebra bank" banki o\'chirildi')).toBeInTheDocument();
  });

  it('O‘chirish xatosi (404 boshqa o‘qituvchi / 500) dialog ichida ko‘rinadi', async () => {
    const user = userEvent.setup();
    banksApi.deleteBank.mockRejectedValue(apiError(404, { detail: 'Topilmadi.' }));
    renderList();
    const row = await screen.findByRole('row', { name: /Algebra bank/ });
    await user.click(within(row).getByRole('button', { name: "O'chirish: Algebra bank" }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: "Ha, o'chirish" }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Topilmadi.');
  });

  it('oxirgi sahifadagi yagona bank o‘chirilsa oldingi sahifaga o‘tadi', async () => {
    const user = userEvent.setup();
    banksApi.listBanks.mockImplementation(() => Promise.resolve(page([B(1, 'Yakka')], { count: 21 })));
    banksApi.deleteBank.mockResolvedValue({});
    renderList('/teacher/banks?page=2');
    const row = await screen.findByRole('row', { name: /Yakka/ });
    await user.click(within(row).getByRole('button', { name: "O'chirish: Yakka" }));
    await user.click(await screen.findByRole('button', { name: "Ha, o'chirish" }));
    await waitFor(() => expect(lastParams().page).toBe(1));
  });
});

describe('TeacherBanks: a11y', () => {
  it('axe: ro‘yxat va forma modali', async () => {
    const user = userEvent.setup();
    const { container } = renderList();
    await screen.findByText('Algebra bank');
    let v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
    await user.click(screen.getAllByRole('button', { name: 'Yangi bank' })[0]);
    await screen.findByRole('dialog');
    v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
