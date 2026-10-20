import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import * as classesApi from '../../api/classes';
import * as testsApi from '../../api/tests';
import AccessCard from './AccessCard';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';

vi.mock('../../api/classes', () => ({ listClasses: vi.fn(), createClass: vi.fn() }));
vi.mock('../../api/tests', () => ({ assignTest: vi.fn() }));

const CLASSES = [
  { id: 1, name: '9-A', students_count: 10 },
  { id: 2, name: '9-B', students_count: 8 },
];
const T = (extra = {}) => ({
  id: 9,
  title: 'Algebra',
  test_code: 'BM-AAA111',
  status: 'draft',
  access: 'code',
  assigned_classes: [],
  assigned_classes_info: [],
  ...extra,
});

function renderCard(test, onSaved = vi.fn()) {
  return { onSaved, ...renderPage(<><AccessCard test={test} onSaved={onSaved} /><Toaster /></>) };
}

beforeEach(() => {
  vi.clearAllMocks();
  classesApi.listClasses.mockImplementation(() => Promise.resolve(page(CLASSES)));
  testsApi.assignTest.mockImplementation((id, data) => Promise.resolve({ id, ...data }));
});

describe('AccessCard: draft', () => {
  it('"Saqlash" o‘zgarish bo‘lmaguncha o‘chiq; kod -> sinflar: payload class_ids', async () => {
    const user = userEvent.setup();
    const { onSaved } = renderCard(T());
    expect(screen.getByRole('button', { name: 'Saqlash' })).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: /Faqat tanlangan sinflar/ }));
    await user.click(await screen.findByRole('checkbox', { name: '9-A' }));
    expect(screen.getByText("Saqlanmagan o'zgarishlar bor")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(testsApi.assignTest).toHaveBeenCalledWith(9, { access: 'classes', class_ids: [1] }));
    expect(onSaved).toHaveBeenCalled();
    expect(await screen.findByText(/test tanlangan sinflarga ochiq/)).toBeInTheDocument();
  });

  it('classes tanlangan, lekin sinf yo‘q -> mijoz xatosi, so‘rov ketmaydi', async () => {
    const user = userEvent.setup();
    renderCard(T());
    await user.click(screen.getByRole('radio', { name: /Faqat tanlangan sinflar/ }));
    await screen.findByRole('checkbox', { name: '9-A' });
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    expect(await screen.findByText('Kamida bitta sinfni tanlang.')).toBeInTheDocument();
    expect(testsApi.assignTest).not.toHaveBeenCalled();
  });

  it('active emas: ogohlantirish yo‘q', () => {
    renderCard(T());
    expect(screen.queryByText(/Yangi qo'shilgan sinf o'quvchilariga bildirishnoma/)).not.toBeInTheDocument();
  });

  it('backend maydon xatosi (assigned_classes) tanlov ostida', async () => {
    const user = userEvent.setup();
    testsApi.assignTest.mockRejectedValue(apiError(400, { assigned_classes: ['Bu sinf sizga tegishli emas.'] }));
    renderCard(T({ access: 'classes', assigned_classes: [1], assigned_classes_info: [{ id: 1, name: '9-A' }] }));
    await user.click(await screen.findByRole('checkbox', { name: '9-B' }));
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    expect(await screen.findByText('Bu sinf sizga tegishli emas.')).toBeInTheDocument();
  });

  it('no_assigned_classes (400) banner + maslahat', async () => {
    const user = userEvent.setup();
    testsApi.assignTest.mockRejectedValue(apiError(400, { detail: 'Sinf tanlanmagan.', code: 'no_assigned_classes' }));
    renderCard(T());
    await user.click(screen.getByRole('radio', { name: /Faqat tanlangan sinflar/ }));
    await user.click(await screen.findByRole('checkbox', { name: '9-A' }));
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    const alert = await screen.findByText(/Sinf tanlanmagan\./);
    expect(alert).toHaveTextContent(/kamida bitta sinfni tanlang/);
  });
});

describe('AccessCard: active', () => {
  const ACTIVE = T({ status: 'active', access: 'classes', assigned_classes: [1], assigned_classes_info: [{ id: 1, name: '9-A' }] });

  it('ogohlantirish: bildirishnoma boradi, olib tashlanganlar yangi urinish boshlay olmaydi, ochiq urinish davom etadi', () => {
    renderCard(ACTIVE);
    const note = screen.getByText(/Yangi qo'shilgan sinf o'quvchilariga bildirishnoma boradi/);
    expect(note).toHaveTextContent(/yangi urinish boshlay olmaydi/);
    expect(note).toHaveTextContent(/ochiq \(boshlangan\) urinishlari davom etadi/);
    expect(note.closest('[role=note]')).toBeTruthy();
  });

  it('yangi sinf qo‘shish: payload ikkala sinf bilan; mavjud tanlov oldindan belgilangan', async () => {
    const user = userEvent.setup();
    renderCard(ACTIVE);
    expect(await screen.findByRole('checkbox', { name: '9-A' })).toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: '9-B' }));
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(testsApi.assignTest).toHaveBeenCalledWith(9, { access: 'classes', class_ids: [1, 2] }));
  });

  it('classes -> code: ConfirmModal; bekor qilinsa so‘rov yo‘q; tasdiqlansa {access:code} (class_ids yo‘q)', async () => {
    const user = userEvent.setup();
    const { onSaved } = renderCard(ACTIVE);
    await screen.findByRole('checkbox', { name: '9-A' });
    await user.click(screen.getByRole('radio', { name: /Hamma — test kodi bilan/ }));
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    const dialog = await screen.findByRole('dialog', { name: 'Testni hamma uchun ochish' });
    expect(dialog).toHaveTextContent(/kodni bilgan har kimga/);
    expect(testsApi.assignTest).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Bekor qilish' }));
    expect(testsApi.assignTest).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    await user.click(await screen.findByRole('button', { name: 'Ha, kod bilan ochiq qilish' }));
    await waitFor(() => expect(testsApi.assignTest).toHaveBeenCalledWith(9, { access: 'code' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it('ConfirmModal ichida backend xatosi ko‘rsatiladi va oyna ochiq qoladi', async () => {
    const user = userEvent.setup();
    testsApi.assignTest.mockRejectedValue(apiError(409, { detail: 'Test yakunlangan.', code: 'test_completed' }));
    renderCard(ACTIVE);
    await screen.findByRole('checkbox', { name: '9-A' });
    await user.click(screen.getByRole('radio', { name: /Hamma — test kodi bilan/ }));
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    await user.click(await screen.findByRole('button', { name: 'Ha, kod bilan ochiq qilish' }));
    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Test yakunlangan.');
  });

  it('axe (active, ogohlantirish bilan)', async () => {
    const { container } = renderCard(ACTIVE);
    await screen.findByRole('checkbox', { name: '9-A' });
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('AccessCard: completed', () => {
  const DONE = T({ status: 'completed', access: 'classes', assigned_classes: [1, 2], assigned_classes_info: [{ id: 1, name: '9-A' }, { id: 2, name: '9-B' }] });

  it('faqat o‘qish: boshqaruv va "Saqlash" yo‘q, sinflar nomi ko‘rinadi, API chaqirilmaydi', async () => {
    const { container } = renderCard(DONE);
    expect(screen.getByText(/kirish sozlamalarini o'zgartirib bo'lmaydi/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Saqlash' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    const names = screen.getByRole('list', { name: 'Tayinlangan sinflar' });
    expect(within(names).getByText('9-A')).toBeInTheDocument();
    expect(within(names).getByText('9-B')).toBeInTheDocument();
    expect(classesApi.listClasses).not.toHaveBeenCalled();
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });

  it('kod bilan ochiq yakunlangan test: "Kod bilan" belgisi', () => {
    renderCard(T({ status: 'completed' }));
    expect(screen.getByText('Kod bilan')).toBeInTheDocument();
  });
});
