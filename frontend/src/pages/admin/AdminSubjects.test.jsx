import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminSubjects from './AdminSubjects';
import * as subjectsApi from '../../api/subjects';
import { apiError, deferred, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';

vi.mock('../../api/subjects', () => ({
  listSubjects: vi.fn(),
  createSubject: vi.fn(),
  updateSubject: vi.fn(),
  deleteSubject: vi.fn(),
}));

const S = (id, name, extra = {}) => ({ id, name, description: `${name} tavsifi`, icon: '', created_at: '2026-02-01T10:00:00Z', tests_count: 0, ...extra });
const ROWS = [S(1, 'Matematika', { icon: '📐', tests_count: 3 }), S(2, 'Fizika')];
const lastParams = () => subjectsApi.listSubjects.mock.calls.at(-1)[0];

beforeEach(() => {
  vi.clearAllMocks();
  subjectsApi.listSubjects.mockImplementation(() => Promise.resolve(page(ROWS)));
});

describe('AdminSubjects: holatlar', () => {
  it('yuklanish -> jadval (nom, tavsif, testlar soni)', async () => {
    const d = deferred();
    subjectsApi.listSubjects.mockReturnValueOnce(d.promise);
    renderPage(<AdminSubjects />);
    expect(screen.getByRole('status')).toHaveTextContent('Yuklanmoqda');
    d.resolve(page(ROWS));
    const row = await screen.findByRole('row', { name: /Matematika/ });
    expect(within(row).getByText('Matematika tavsifi')).toBeInTheDocument();
    expect(within(row).getByText('3')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Fanlar' })).toBeInTheDocument();
  });

  it('bo‘sh holat va xato holati (qayta urinish)', async () => {
    subjectsApi.listSubjects.mockResolvedValueOnce(page([]));
    const { unmount } = renderPage(<AdminSubjects />);
    expect(await screen.findByText("Hozircha fanlar yo'q")).toBeInTheDocument();
    unmount();

    subjectsApi.listSubjects.mockRejectedValueOnce(apiError(500, '<html>'));
    renderPage(<AdminSubjects />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
    await userEvent.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByText('Fizika')).toBeInTheDocument();
  });

  it('qidiruv va tartib parametrlari', async () => {
    renderPage(<AdminSubjects />);
    await screen.findByText('Fizika');
    expect(subjectsApi.listSubjects.mock.calls[0][0]).toEqual({ page: 1, page_size: 20, search: '', ordering: 'name' });
    await userEvent.type(screen.getByRole('searchbox', { name: 'Fanni qidirish' }), 'fiz');
    await waitFor(() => expect(lastParams().search).toBe('fiz'));
    await userEvent.click(screen.getByRole('button', { name: 'Nomi' }));
    await waitFor(() => expect(lastParams().ordering).toBe('-name'));
  });

  it('STALE: sekin eski javob yangisini bosmaydi', async () => {
    const slow = deferred();
    subjectsApi.listSubjects
      .mockImplementationOnce(() => Promise.resolve(page(ROWS)))
      .mockImplementationOnce(() => slow.promise)
      .mockImplementationOnce(() => Promise.resolve(page([S(2, 'Fizika')])));
    renderPage(<AdminSubjects />);
    await screen.findByText('Matematika');
    const box = screen.getByRole('searchbox', { name: 'Fanni qidirish' });
    await userEvent.type(box, 'm');
    await waitFor(() => expect(subjectsApi.listSubjects).toHaveBeenCalledTimes(2));
    await userEvent.type(box, 'x');
    await waitFor(() => expect(screen.queryByText('Matematika')).toBeNull());
    slow.resolve(page([S(1, 'Matematika')]));
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText('Matematika')).toBeNull();
    expect(screen.getByText('Fizika')).toBeInTheDocument();
  });
});

describe('AdminSubjects: qo‘shish / tahrirlash', () => {
  it('yangi fan: validatsiya (nom majburiy) -> createSubject payload -> ro‘yxat yangilanadi', async () => {
    subjectsApi.createSubject.mockResolvedValue(S(9, 'Kimyo'));
    renderPage(<AdminSubjects />);
    await screen.findByText('Fizika');
    const opener = screen.getByRole('button', { name: /fan qo'shish/i });
    await userEvent.click(opener);
    const dialog = screen.getByRole('dialog', { name: "Yangi fan qo'shish" });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    expect(within(dialog).getByLabelText(/nomi/i)).toHaveAttribute('aria-invalid', 'true');
    expect(subjectsApi.createSubject).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText(/nomi/i), { target: { value: '  Kimyo ' } });
    fireEvent.change(within(dialog).getByLabelText('Tavsif'), { target: { value: 'Organik' } });
    fireEvent.change(within(dialog).getByLabelText(/belgi/i), { target: { value: '⚗' } });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(subjectsApi.createSubject).toHaveBeenCalledWith({ name: 'Kimyo', description: 'Organik', icon: '⚗' });
    expect(subjectsApi.listSubjects).toHaveBeenCalledTimes(2);
    expect(opener).toHaveFocus();
  });

  it('nom takrori (400 unique) maydon ostida chiqadi', async () => {
    subjectsApi.createSubject.mockRejectedValue(apiError(400, { name: ['subject with this name already exists.'] }));
    renderPage(<AdminSubjects />);
    await screen.findByText('Fizika');
    await userEvent.click(screen.getByRole('button', { name: /fan qo'shish/i }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/nomi/i), { target: { value: 'Fizika' } });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(within(dialog).getByLabelText(/nomi/i)).toHaveAccessibleDescription('subject with this name already exists.'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('tahrirlash: mavjud qiymatlar bilan ochiladi va updateSubject(id, payload)', async () => {
    subjectsApi.updateSubject.mockResolvedValue(S(2, 'Fizika 2'));
    renderPage(<AdminSubjects />);
    await screen.findByText('Fizika');
    await userEvent.click(screen.getByRole('button', { name: 'Tahrirlash: Fizika' }));
    const dialog = screen.getByRole('dialog', { name: 'Fanni tahrirlash' });
    const name = within(dialog).getByLabelText(/nomi/i);
    expect(name).toHaveValue('Fizika');
    await userEvent.type(name, ' 2');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(subjectsApi.updateSubject).toHaveBeenCalledWith(2, { name: 'Fizika 2', description: 'Fizika tavsifi', icon: '' }));
  });
});

describe('AdminSubjects: o‘chirish', () => {
  it('tasdiqlash -> deleteSubject -> ro‘yxat yangilanadi', async () => {
    subjectsApi.deleteSubject.mockResolvedValue(undefined);
    renderPage(<AdminSubjects />);
    await screen.findByText('Fizika');
    await userEvent.click(screen.getByRole('button', { name: "O'chirish: Fizika" }));
    await userEvent.click(screen.getByRole('button', { name: "Ha, o'chirish" }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(subjectsApi.deleteSubject).toHaveBeenCalledWith(2);
    expect(subjectsApi.listSubjects).toHaveBeenCalledTimes(2);
  });

  it('testi bor fan: oynada ogohlantirish bor; 409 subject_in_use aniq xabar bilan dialogda qoladi', async () => {
    subjectsApi.deleteSubject.mockRejectedValue(
      apiError(409, { detail: "Bu fanga tegishli testlar mavjud, o'chirib bo'lmaydi.", code: 'subject_in_use' }),
    );
    renderPage(<AdminSubjects />);
    await screen.findByText('Matematika');
    await userEvent.click(screen.getByRole('button', { name: "O'chirish: Matematika" }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('3 ta test bor');
    await userEvent.click(within(dialog).getByRole('button', { name: "Ha, o'chirish" }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent("Bu fanga tegishli testlar mavjud, o'chirib bo'lmaydi.");
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(subjectsApi.listSubjects).toHaveBeenCalledTimes(1);
  });
});

describe('AdminSubjects: a11y', () => {
  it('jadval, forma modali va tasdiqlash modali: axe violation yo‘q', async () => {
    renderPage(
      <main>
        <AdminSubjects />
      </main>,
    );
    await screen.findByText('Fizika');
    let v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: /fan qo'shish/i }));
    v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: "O'chirish: Fizika" }));
    v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
