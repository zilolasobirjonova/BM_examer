import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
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

describe('TeacherSubjects (foydalanuvchi qarori: faqat o‘qish)', () => {
  it('jadval render bo‘ladi; qo‘shish, tahrirlash, o‘chirish tugmalari teacher uchun YO‘Q; izoh BOR', async () => {
    renderPage(<TeacherSubjects />, { user: teacher });
    const row = await screen.findByRole('row', { name: /Matematika/ });
    expect(screen.getByRole('heading', { level: 1, name: 'Fanlar' })).toBeInTheDocument();
    expect(screen.getByText('Fizika')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /fan qo'shish/i })).toBeNull();
    expect(within(row).queryByRole('button')).toBeNull();
    expect(screen.queryByRole('columnheader', { name: /amallar/i })).toBeNull();
    expect(screen.getByRole('note')).toHaveTextContent('Sinflar va fanlarni faqat administrator boshqaradi.');
    expect(subjectsApi.createSubject).not.toHaveBeenCalled();
  });

  it('qidiruv hamon ishlaydi (faqat o‘qish)', async () => {
    renderPage(<TeacherSubjects />, { user: teacher });
    await screen.findByText('Fizika');
    await userEvent.type(screen.getByRole('searchbox'), 'fiz');
    await waitFor(() => expect(subjectsApi.listSubjects.mock.calls.at(-1)[0]).toMatchObject({ search: 'fiz' }));
  });

  it('bo‘sh holatda "fanlarni administrator qo‘shadi"', async () => {
    subjectsApi.listSubjects.mockImplementation(() => Promise.resolve(page([])));
    renderPage(<TeacherSubjects />, { user: teacher });
    expect(await screen.findByText("Fanlarni administrator qo'shadi.")).toBeInTheDocument();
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
