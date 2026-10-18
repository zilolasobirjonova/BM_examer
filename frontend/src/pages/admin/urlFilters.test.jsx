import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation, useNavigate } from 'react-router-dom';
import AdminTests from './AdminTests';
import AdminSubjects from './AdminSubjects';
import * as testsApi from '../../api/tests';
import * as subjectsApi from '../../api/subjects';
import { page, renderPage } from '../../test/renderPage';

vi.mock('../../api/tests', () => ({ listTests: vi.fn(), getTest: vi.fn(), listTestQuestions: vi.fn() }));
vi.mock('../../api/subjects', () => ({ listSubjects: vi.fn(), createSubject: vi.fn(), updateSubject: vi.fn(), deleteSubject: vi.fn() }));

function Probe() {
  const loc = useLocation();
  const nav = useNavigate();
  return (
    <>
      <output data-testid="loc">{`${loc.pathname}${loc.search}`}</output>
      <button type="button" onClick={() => nav(-1)}>
        orqaga
      </button>
    </>
  );
}
const loc = () => screen.getByTestId('loc').textContent;

beforeEach(() => {
  vi.clearAllMocks();
  testsApi.listTests.mockResolvedValue(page([{ id: 1, title: 'Algebra', test_code: 'BM-1', subject_name: 'Mat', created_by_name: 't', status: 'active', difficulty: 'easy', duration_minutes: 10, questions_count: 1, created_at: '2026-01-01T00:00:00Z' }]));
  subjectsApi.listSubjects.mockResolvedValue(page([{ id: 1, name: 'Matematika', description: '', icon: '', created_at: '2026-01-01T00:00:00Z' }]));
});

describe('AdminTests: filtrlar URL da', () => {
  it('URL dan boshlang‘ich filtr, o‘zgarish URL ga yoziladi va orqaga bilan tiklanadi', async () => {
    renderPage(
      <>
        <AdminTests />
        <Probe />
      </>,
      { route: '/admin/tests?status=active&page=2' },
    );
    await screen.findByText('Algebra');
    expect(testsApi.listTests.mock.calls[0][0]).toMatchObject({ status: 'active', page: 2 });
    expect(screen.getByLabelText("Holat bo'yicha")).toHaveValue('active');

    await userEvent.selectOptions(screen.getByLabelText("Qiyinlik bo'yicha"), 'hard');
    await waitFor(() => expect(loc()).toBe('/admin/tests?status=active&difficulty=hard'));
    await userEvent.click(screen.getByRole('button', { name: 'orqaga' }));
    await waitFor(() => expect(screen.getByLabelText("Qiyinlik bo'yicha")).toHaveValue(''));
    expect(screen.getByLabelText("Holat bo'yicha")).toHaveValue('active');
  });
});

describe('AdminSubjects: filtrlar URL da', () => {
  it('qidiruv URL ga yoziladi va boshlang‘ich qiymat URL dan olinadi', async () => {
    renderPage(
      <>
        <AdminSubjects />
        <Probe />
      </>,
      { route: '/admin/subjects?search=mat' },
    );
    await screen.findByText('Matematika');
    expect(subjectsApi.listSubjects.mock.calls[0][0]).toMatchObject({ search: 'mat' });
    expect(screen.getByRole('searchbox', { name: 'Fanni qidirish' })).toHaveValue('mat');
    await userEvent.click(screen.getByRole('button', { name: 'Qidiruvni tozalash' }));
    await waitFor(() => expect(loc()).toBe('/admin/subjects'));
  });
});
