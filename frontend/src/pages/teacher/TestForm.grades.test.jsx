import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import TestForm from './TestForm';
import * as testsApi from '../../api/tests';
import * as subjectsApi from '../../api/subjects';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

// Bosqich 12b: "Sinf darajalari" (grade_levels) TestForm'da: yaratish va tahrirlash (draft/active), completed — faqat o'qish.
vi.mock('../../api/tests', () => ({ createTest: vi.fn(), updateTest: vi.fn() }));
vi.mock('../../api/subjects', () => ({ listSubjects: vi.fn(), createSubject: vi.fn() }));

const teacher = makeUser('teacher', { id: 7, username: 'tch' });
const TEST = {
  id: 11,
  title: 'Algebra',
  description: '',
  subject: 1,
  subject_name: 'Matematika',
  duration_minutes: 45,
  difficulty: 'hard',
  status: 'draft',
  max_attempts: 2,
  show_results: 'score_only',
  shuffle_questions: false,
  shuffle_choices: false,
  grade_levels: [5, 6],
};

beforeEach(() => {
  vi.clearAllMocks();
  subjectsApi.listSubjects.mockResolvedValue(page([{ id: 1, name: 'Matematika' }, { id: 2, name: 'Fizika' }]));
});

const renderForm = (props = {}) =>
  renderPage(
    <>
      <TestForm {...props} />
      <Toaster />
    </>,
    { user: teacher },
  );

describe('TestForm: sinf darajalari', () => {
  it('yaratish: boshida hech narsa tanlanmagan + izoh; tanlangan darajalar POST payloadda (saralangan)', async () => {
    const user = userEvent.setup();
    testsApi.createTest.mockResolvedValue({ id: 99, title: 'Yangi' });
    renderForm({ onSaved: vi.fn() });
    const group = screen.getByRole('group', { name: 'Qaysi sinf darajalari uchun' });
    expect(group).toHaveAccessibleDescription(/Tanlanmasa, daraja bo'yicha cheklanmaydi/);
    expect(screen.getAllByRole('checkbox').filter((c) => c.checked)).toHaveLength(0);
    await user.type(screen.getByLabelText(/Test nomi/), 'Yangi');
    await screen.findByRole('option', { name: 'Fizika' });
    await user.selectOptions(screen.getByLabelText(/^Fan/), 'Fizika');
    await user.click(screen.getByRole('checkbox', { name: '7-sinf' }));
    await user.click(screen.getByRole('checkbox', { name: '5-sinf' }));
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    await waitFor(() => expect(testsApi.createTest).toHaveBeenCalled());
    expect(testsApi.createTest.mock.calls[0][0]).toMatchObject({ grade_levels: [5, 7] });
  });

  it('yaratish: daraja tanlanmasa grade_levels = [] yuboriladi (cheklanmagan)', async () => {
    const user = userEvent.setup();
    testsApi.createTest.mockResolvedValue({ id: 99, title: 'Yangi' });
    renderForm({ onSaved: vi.fn() });
    await user.type(screen.getByLabelText(/Test nomi/), 'Yangi');
    await screen.findByRole('option', { name: 'Fizika' });
    await user.selectOptions(screen.getByLabelText(/^Fan/), 'Fizika');
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    await waitFor(() => expect(testsApi.createTest).toHaveBeenCalled());
    expect(testsApi.createTest.mock.calls[0][0].grade_levels).toEqual([]);
  });

  it('draft tahrirlash: mavjud darajalar belgilangan; o‘zgartirib PUT; "Tozalash" -> []', async () => {
    const user = userEvent.setup();
    testsApi.updateTest.mockResolvedValue({ ...TEST, grade_levels: [] });
    renderForm({ test: TEST, onSaved: vi.fn() });
    await screen.findByRole('option', { name: 'Fizika' });
    expect(screen.getByRole('checkbox', { name: '5-sinf' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: '6-sinf' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: '7-sinf' })).not.toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: '7-sinf' }));
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(testsApi.updateTest).toHaveBeenCalledTimes(1));
    expect(testsApi.updateTest.mock.calls[0][1].grade_levels).toEqual([5, 6, 7]);
    // tahrirlashda access yuborilmaydi (alohida AccessCard saqlaydi) — ikki saqlash to'qnashmaydi
    expect(testsApi.updateTest.mock.calls[0][1]).not.toHaveProperty('access');
    expect(testsApi.updateTest.mock.calls[0][1]).not.toHaveProperty('assigned_classes');

    await user.click(screen.getByRole('button', { name: 'Tozalash' }));
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(testsApi.updateTest).toHaveBeenCalledTimes(2));
    expect(testsApi.updateTest.mock.calls[1][1].grade_levels).toEqual([]);
  });

  it('active: daraja o‘zgaradi (qulflanmagan) + ogohlantirish "Boshlagan o‘quvchilar davom etadi"', async () => {
    const user = userEvent.setup();
    testsApi.updateTest.mockResolvedValue({ ...TEST, status: 'active', grade_levels: [5, 6, 8] });
    renderForm({ test: { ...TEST, status: 'active' }, onSaved: vi.fn() });
    await screen.findByRole('option', { name: 'Fizika' });
    expect(screen.getByRole('checkbox', { name: '8-sinf' })).toBeEnabled();
    expect(screen.getByText(/Boshlagan o'quvchilar davom etadi/)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: '8-sinf' }));
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(testsApi.updateTest).toHaveBeenCalled());
    expect(testsApi.updateTest.mock.calls[0][1].grade_levels).toEqual([5, 6, 8]);
  });

  it('draft: ogohlantirish (active uchun) ko‘rinmaydi', async () => {
    renderForm({ test: TEST, onSaved: vi.fn() });
    await screen.findByRole('option', { name: 'Fizika' });
    expect(screen.queryByText(/Boshlagan o'quvchilar davom etadi/)).toBeNull();
  });

  it('completed: faqat o‘qish — checkboxlar o‘chiq, Hammasi/Tozalash yo‘q, saqlash tugmasi yo‘q', async () => {
    renderForm({ test: { ...TEST, status: 'completed' }, onSaved: vi.fn() });
    await screen.findByRole('option', { name: 'Fizika' });
    expect(screen.getByRole('checkbox', { name: '5-sinf' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: '5-sinf' })).toBeChecked();
    expect(screen.queryByRole('button', { name: 'Hammasi' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Saqlash' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Qaysi sinf darajalari uchun' })).toHaveAccessibleDescription(/Yakunlangan testni tahrirlab bo'lmaydi/);
  });

  it('backend grade_levels maydon xatosi daraja bloki ostida ko‘rsatiladi', async () => {
    const user = userEvent.setup();
    testsApi.updateTest.mockRejectedValue(apiError(400, { grade_levels: ['Daraja 1 dan 11 gacha bo‘lishi kerak.'] }));
    renderForm({ test: TEST, onSaved: vi.fn() });
    await screen.findByRole('option', { name: 'Fizika' });
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    expect(await screen.findByText('Daraja 1 dan 11 gacha bo‘lishi kerak.')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Qaysi sinf darajalari uchun' })).toHaveAccessibleDescription(/Daraja 1 dan 11 gacha/);
  });

  it('axe: draft va active (0 violation)', async () => {
    const { container, unmount } = renderForm({ test: TEST, onSaved: vi.fn() });
    await screen.findByRole('option', { name: 'Fizika' });
    let v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
    unmount();
    const second = renderForm({ test: { ...TEST, status: 'active' }, onSaved: vi.fn() });
    await screen.findByRole('option', { name: 'Fizika' });
    v = await axeViolations(second.container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
