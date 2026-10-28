import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TeacherSubjects from './TeacherSubjects';
import * as subjectsApi from '../../api/subjects';
import { page, renderPage } from '../../test/renderPage';
import { makeUser } from '../../test/renderApp';
import { axeViolations, formatViolations } from '../../test/axe';

vi.mock('../../api/subjects', () => ({
  listSubjects: vi.fn(),
  createSubject: vi.fn(),
  updateSubject: vi.fn(),
  deleteSubject: vi.fn(),
}));

const S = (id, name, extra = {}) => ({ id, name, description: `${name} tavsifi`, icon: '', created_at: '2026-02-01T10:00:00Z', tests_count: 0, ...extra });
const ROWS = [S(1, 'Matematika', { tests_count: 3 }), S(2, 'Fizika')];
const teacher = makeUser('teacher', { id: 5, username: 'tch' });

beforeEach(() => {
  vi.clearAllMocks();
  subjectsApi.listSubjects.mockImplementation(() => Promise.resolve(page(ROWS)));
});

describe('TeacherSubjects (FR-SUBJ-2)', () => {
  it('jadval render bo‘ladi; qo‘shish, tahrirlash, o‘chirish tugmalari teacher uchun bor', async () => {
    renderPage(<TeacherSubjects />, { user: teacher });
    const row = await screen.findByRole('row', { name: /Matematika/ });
    expect(screen.getByRole('heading', { level: 1, name: 'Fanlar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /fan qo'shish/i })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: /Tahrirlash/ })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: /O'chirish/ })).toBeInTheDocument();
  });

  it('teacher fanni tahrirlaydi va o‘chiradi (API chaqiriladi)', async () => {
    subjectsApi.updateSubject.mockResolvedValue(S(2, 'Fizika 2'));
    subjectsApi.deleteSubject.mockResolvedValue(null);
    renderPage(<TeacherSubjects />, { user: teacher });
    await screen.findByText('Fizika');
    await userEvent.click(screen.getByRole('button', { name: /Tahrirlash: Fizika/ }));
    const dialog = await screen.findByRole('dialog');
    const name = within(dialog).getByLabelText(/Nomi/);
    await userEvent.clear(name);
    await userEvent.type(name, 'Fizika 2');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    expect(subjectsApi.updateSubject).toHaveBeenCalledWith(2, expect.objectContaining({ name: 'Fizika 2' }));

    await userEvent.click(await screen.findByRole('button', { name: "O'chirish: Fizika" }));
    const confirm = await screen.findByRole('dialog');
    await userEvent.click(within(confirm).getByRole('button', { name: /O'chirish|Ha/ }));
    expect(subjectsApi.deleteSubject).toHaveBeenCalledWith(2);
  });

  it('a11y: axe violation yo‘q', async () => {
    renderPage(
      <main>
        <TeacherSubjects />
      </main>,
      { user: teacher },
    );
    await screen.findByText('Fizika');
    const v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
