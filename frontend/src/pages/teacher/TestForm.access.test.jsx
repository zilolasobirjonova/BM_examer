import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import TestForm from './TestForm';
import * as testsApi from '../../api/tests';
import * as subjectsApi from '../../api/subjects';
import * as classesApi from '../../api/classes';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/tests', () => ({ createTest: vi.fn(), updateTest: vi.fn() }));
vi.mock('../../api/subjects', () => ({ listSubjects: vi.fn(), createSubject: vi.fn() }));
vi.mock('../../api/classes', () => ({ listClasses: vi.fn(), createClass: vi.fn() }));

const CLASSES = [
  { id: 1, name: '9-A', students_count: 10 },
  { id: 2, name: '9-B', students_count: 8 },
];
const teacher = makeUser('teacher', { id: 7 });
const EDIT = {
  id: 11,
  title: 'Algebra',
  subject: 1,
  subject_name: 'Matematika',
  duration_minutes: 45,
  difficulty: 'hard',
  status: 'draft',
  max_attempts: 2,
  show_results: 'score_only',
  access: 'classes',
  assigned_classes: [1],
  assigned_classes_info: [{ id: 1, name: '9-A' }],
};

beforeEach(() => {
  vi.clearAllMocks();
  subjectsApi.listSubjects.mockResolvedValue(page([{ id: 2, name: 'Fizika' }]));
  classesApi.listClasses.mockResolvedValue(page(CLASSES));
  testsApi.createTest.mockResolvedValue({ id: 99, title: 'Yangi' });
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
  await user.type(screen.getByLabelText(/Test nomi/), 'Yangi');
  await screen.findByRole('option', { name: 'Fizika' });
  await user.selectOptions(screen.getByLabelText(/^Fan/), 'Fizika');
}

describe('TestForm: "Kimlar yecha oladi" (yaratish)', () => {
  it('standart — kod bilan hammaga; sinflar so‘rovi ketmaydi; payload access=code va assigned_classes YO‘Q', async () => {
    const user = userEvent.setup();
    renderForm();
    expect(screen.getByRole('heading', { name: 'Kimlar yecha oladi' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Hamma — test kodi bilan/ })).toBeChecked();
    expect(classesApi.listClasses).not.toHaveBeenCalled();
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    await waitFor(() => expect(testsApi.createTest).toHaveBeenCalled());
    const payload = testsApi.createTest.mock.calls[0][0];
    expect(payload.access).toBe('code');
    expect(payload).not.toHaveProperty('assigned_classes');
  });

  it('sinflar tanlansa payload: access=classes + assigned_classes (sonlar)', async () => {
    const user = userEvent.setup();
    renderForm();
    await fillValid(user);
    await user.click(screen.getByRole('radio', { name: /Faqat tanlangan sinflar/ }));
    await user.click(await screen.findByRole('checkbox', { name: '9-A' }));
    await user.click(screen.getByRole('checkbox', { name: '9-B' }));
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    await waitFor(() => expect(testsApi.createTest).toHaveBeenCalled());
    const payload = testsApi.createTest.mock.calls[0][0];
    expect(payload.access).toBe('classes');
    expect(payload.assigned_classes).toEqual([1, 2]);
  });

  it('classes + sinf tanlanmagan: mijoz xatosi, so‘rov yo‘q, fokus birinchi katakka', async () => {
    const user = userEvent.setup();
    renderForm();
    await fillValid(user);
    await user.click(screen.getByRole('radio', { name: /Faqat tanlangan sinflar/ }));
    await screen.findByRole('checkbox', { name: '9-A' });
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    expect(await screen.findByText('Kamida bitta sinfni tanlang.')).toBeInTheDocument();
    expect(testsApi.createTest).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('checkbox', { name: '9-A' })).toHaveFocus());
  });

  it('backend maydon xatosi assigned_classes -> sinflar ostida', async () => {
    const user = userEvent.setup();
    testsApi.createTest.mockRejectedValue(apiError(400, { assigned_classes: ['Bu sinf sizga tegishli emas.'] }));
    renderForm();
    await fillValid(user);
    await user.click(screen.getByRole('radio', { name: /Faqat tanlangan sinflar/ }));
    await user.click(await screen.findByRole('checkbox', { name: '9-A' }));
    await user.click(screen.getByRole('button', { name: 'Testni yaratish' }));
    expect(await screen.findByText('Bu sinf sizga tegishli emas.')).toBeInTheDocument();
  });

  it('sinflari yo‘q o‘qituvchiga yo‘l-yo‘riq', async () => {
    const user = userEvent.setup();
    classesApi.listClasses.mockResolvedValue(page([]));
    renderForm();
    await user.click(screen.getByRole('radio', { name: /Faqat tanlangan sinflar/ }));
    expect(await screen.findByText("Sizda hali sinflar yo'q")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Birinchi sinfni yaratish/ })).toBeInTheDocument();
  });

  it('axe (sinflar ochiq)', async () => {
    const user = userEvent.setup();
    const { container } = renderForm();
    await user.click(screen.getByRole('radio', { name: /Faqat tanlangan sinflar/ }));
    await screen.findByRole('checkbox', { name: '9-A' });
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('TestForm: tahrirlash — kirish sozlamasi PUT ga kirmaydi', () => {
  it('"Kimlar yecha oladi" bo‘limi yo‘q (alohida kartada), PUT payload access/assigned_classes siz', async () => {
    const user = userEvent.setup();
    testsApi.updateTest.mockResolvedValue(EDIT);
    renderForm({ test: EDIT, onSaved: vi.fn() });
    expect(screen.queryByRole('heading', { name: 'Kimlar yecha oladi' })).not.toBeInTheDocument();
    await screen.findByRole('option', { name: 'Fizika' });
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(testsApi.updateTest).toHaveBeenCalled());
    const payload = testsApi.updateTest.mock.calls[0][1];
    expect(payload).not.toHaveProperty('access');
    expect(payload).not.toHaveProperty('assigned_classes');
  });
});
