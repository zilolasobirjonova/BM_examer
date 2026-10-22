import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import TestForm from './TestForm';
import * as testsApi from '../../api/tests';
import * as subjectsApi from '../../api/subjects';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

// Bosqich 13b: TestForm -> "Til va daraja", aralashtirish standart YOQILGAN.
vi.mock('../../api/tests', () => ({ createTest: vi.fn(), updateTest: vi.fn() }));
vi.mock('../../api/subjects', () => ({ listSubjects: vi.fn(), createSubject: vi.fn() }));

const teacher = makeUser('teacher', { id: 7, username: 'tch' });
const TEST = {
  id: 11,
  title: 'Olimpiada: Ingliz tili (B1)',
  description: '',
  subject: 1,
  subject_name: 'Ingliz tili',
  duration_minutes: 60,
  difficulty: 'hard',
  status: 'draft',
  max_attempts: 1,
  show_results: 'score_only',
  shuffle_questions: false,
  shuffle_choices: false,
  grade_levels: [],
  language: 'en',
  language_level: 'B1',
};

beforeEach(() => {
  vi.clearAllMocks();
  subjectsApi.listSubjects.mockResolvedValue(page([{ id: 1, name: 'Ingliz tili' }, { id: 2, name: 'Fizika' }]));
});

const renderForm = (props = {}) =>
  renderPage(
    <>
      <TestForm {...props} />
      <Toaster />
    </>,
    { user: teacher },
  );
async function fillBasics(user) {
  await user.type(screen.getByLabelText(/Test nomi/), 'Yangi');
  await screen.findByRole('option', { name: 'Fizika' });
  await user.selectOptions(screen.getByLabelText(/^Fan/), 'Fizika');
}

describe('TestForm: aralashtirish standart', () => {
  it('yangi testda ikkala aralashtirish YOQILGAN; hint "ko‘chirib bo‘lmaydi"', async () => {
    renderForm();
    expect(screen.getByRole('switch', { name: /Savollar tartibini/ })).toBeChecked();
    expect(screen.getByRole('switch', { name: /Variantlar tartibini/ })).toBeChecked();
    expect(screen.getByRole('switch', { name: /Savollar tartibini/ })).toHaveAccessibleDescription(/ko'chirib bo'lmaydi/);
  });

  it('mavjud test o‘z qiymatini saqlaydi (false bo‘lsa o‘chiq)', async () => {
    renderForm({ test: TEST });
    await screen.findByRole('option', { name: 'Fizika' });
    expect(screen.getByRole('switch', { name: /Savollar tartibini/ })).not.toBeChecked();
  });
});

describe('TestForm: til va daraja', () => {
  it('boshida til "Yo‘q", daraja select ko‘rinmaydi; payload language="" va language_level=""', async () => {
    const user = userEvent.setup();
    testsApi.createTest.mockResolvedValue({ id: 99, title: 'Yangi' });
    renderForm({ onSaved: vi.fn() });
    expect(screen.getByLabelText('Til')).toHaveValue('');
    expect(screen.queryByLabelText(/^Daraja/)).toBeNull();
    await fillBasics(user);
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    await waitFor(() => expect(testsApi.createTest).toHaveBeenCalled());
    expect(testsApi.createTest.mock.calls[0][0]).toMatchObject({ language: '', language_level: '' });
  });

  it('til tanlansa daraja majburiy: tanlanmasa xato va so‘rov ketmaydi', async () => {
    const user = userEvent.setup();
    renderForm({ onSaved: vi.fn() });
    await fillBasics(user);
    await user.selectOptions(screen.getByLabelText('Til'), 'en');
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    expect(await screen.findByText(/darajani ham tanlang/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Daraja/)).toHaveAttribute('aria-invalid', 'true');
    expect(testsApi.createTest).not.toHaveBeenCalled();
  });

  it('til + daraja payloadda; tilni "Yo‘q" ga qaytarsa daraja tozalanadi', async () => {
    const user = userEvent.setup();
    testsApi.createTest.mockResolvedValue({ id: 99, title: 'Yangi' });
    renderForm({ onSaved: vi.fn() });
    await fillBasics(user);
    await user.selectOptions(screen.getByLabelText('Til'), 'ru');
    await user.selectOptions(screen.getByLabelText(/^Daraja/), 'A2+');
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    await waitFor(() => expect(testsApi.createTest).toHaveBeenCalledTimes(1));
    expect(testsApi.createTest.mock.calls[0][0]).toMatchObject({ language: 'ru', language_level: 'A2+' });

    await user.selectOptions(screen.getByLabelText('Til'), '');
    expect(screen.queryByLabelText(/^Daraja/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    await waitFor(() => expect(testsApi.createTest).toHaveBeenCalledTimes(2));
    expect(testsApi.createTest.mock.calls[1][0]).toMatchObject({ language: '', language_level: '' });
  });

  it('draft tahrirlash: mavjud til/daraja tanlangan, o‘zgartirib PUT', async () => {
    const user = userEvent.setup();
    testsApi.updateTest.mockResolvedValue({ ...TEST, language_level: 'B2' });
    renderForm({ test: TEST, onSaved: vi.fn() });
    await screen.findByRole('option', { name: 'Fizika' });
    expect(screen.getByLabelText('Til')).toHaveValue('en');
    expect(screen.getByLabelText(/^Daraja/)).toHaveValue('B1');
    await user.selectOptions(screen.getByLabelText(/^Daraja/), 'B2');
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(testsApi.updateTest).toHaveBeenCalled());
    expect(testsApi.updateTest.mock.calls[0][1]).toMatchObject({ language: 'en', language_level: 'B2' });
  });

  it('active: tahrirlanadi (qulflanmagan) + ogohlantirish', async () => {
    renderForm({ test: { ...TEST, status: 'active' }, onSaved: vi.fn() });
    await screen.findByRole('option', { name: 'Fizika' });
    expect(screen.getByLabelText('Til')).toBeEnabled();
    expect(screen.getByLabelText(/^Daraja/)).toBeEnabled();
    expect(screen.getByText(/til yoki daraja o'zgarsa/)).toBeInTheDocument();
  });

  it('completed: faqat o‘qish', async () => {
    renderForm({ test: { ...TEST, status: 'completed' }, onSaved: vi.fn() });
    await screen.findByRole('option', { name: 'Fizika' });
    expect(screen.getByLabelText('Til')).toBeDisabled();
    expect(screen.getByLabelText(/^Daraja/)).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Saqlash' })).toBeNull();
  });

  it('backend maydon xatosi (language_level) darajaning ostida', async () => {
    const user = userEvent.setup();
    testsApi.updateTest.mockRejectedValue(apiError(400, { language_level: ["Til darajasi berilsa, til ham ko'rsatilishi shart."] }));
    renderForm({ test: TEST, onSaved: vi.fn() });
    await screen.findByRole('option', { name: 'Fizika' });
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    const field = await screen.findByText("Til darajasi berilsa, til ham ko'rsatilishi shart.");
    expect(within(field.closest('.field')).getByLabelText(/^Daraja/)).toHaveAttribute('aria-invalid', 'true');
  });

  it('axe', async () => {
    const { container } = renderForm({ test: TEST });
    await screen.findByRole('option', { name: 'Fizika' });
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
