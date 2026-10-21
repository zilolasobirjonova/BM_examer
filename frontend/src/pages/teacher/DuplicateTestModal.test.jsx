import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import { Route, Routes } from 'react-router-dom';
import DuplicateTestModal from './DuplicateTestModal';
import * as testsApi from '../../api/tests';
import { apiError, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/tests', () => ({ duplicateTest: vi.fn() }));

const teacher = makeUser('teacher', { id: 7 });
const TEST = { id: 5, title: 'Algebra 9-sinf' };
const onClose = vi.fn();

const renderModal = () =>
  renderPage(
    <>
      <Routes>
        <Route path="/teacher/tests/:id" element={<div>YANGI TEST SAHIFASI</div>} />
        <Route path="*" element={<DuplicateTestModal test={TEST} onClose={onClose} />} />
      </Routes>
      <Toaster />
    </>,
    { user: teacher, route: '/x' },
  );

beforeEach(() => vi.clearAllMocks());

describe('DuplicateTestModal', () => {
  it('standart nom "<nom> (nusxa)"; yuborilgach yangi test sahifasiga o‘tadi va toast chiqadi', async () => {
    const user = userEvent.setup();
    testsApi.duplicateTest.mockResolvedValue({ id: 77, title: 'Algebra 9-sinf (nusxa)', status: 'draft' });
    renderModal();
    const input = screen.getByLabelText(/Yangi test nomi/);
    expect(input).toHaveValue('Algebra 9-sinf (nusxa)');
    expect(input).toHaveAttribute('maxLength', '200');
    await user.click(screen.getByRole('button', { name: 'Nusxa yaratish' }));
    await waitFor(() => expect(testsApi.duplicateTest).toHaveBeenCalledWith(5, { title: 'Algebra 9-sinf (nusxa)' }));
    expect(await screen.findByText('YANGI TEST SAHIFASI')).toBeInTheDocument();
    expect(await screen.findByText(/qoralama holatida.*sinflar tayinlanmagan/i)).toBeInTheDocument();
    expect(onClose).toHaveBeenCalled();
  });

  it('bo‘sh nom yuborilmaydi', async () => {
    const user = userEvent.setup();
    renderModal();
    await user.clear(screen.getByLabelText(/Yangi test nomi/));
    await user.click(screen.getByRole('button', { name: 'Nusxa yaratish' }));
    expect(await screen.findByText('Nom majburiy.')).toBeInTheDocument();
    expect(testsApi.duplicateTest).not.toHaveBeenCalled();
  });

  it('429 throttle va boshqa xatolar modal ichida ko‘rsatiladi, modal ochiq qoladi', async () => {
    const user = userEvent.setup();
    testsApi.duplicateTest.mockRejectedValueOnce(apiError(429, {}, { 'retry-after': '20' }));
    renderModal();
    await user.click(screen.getByRole('button', { name: 'Nusxa yaratish' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/20 soniyadan keyin/);
    expect(onClose).not.toHaveBeenCalled();
    testsApi.duplicateTest.mockRejectedValueOnce(apiError(404, { detail: 'Test topilmadi.' }));
    await user.click(screen.getByRole('button', { name: 'Nusxa yaratish' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Test topilmadi.'));
  });

  it('title maydon xatosi (400) maydon ostida ko‘rsatiladi; axe', async () => {
    const user = userEvent.setup();
    testsApi.duplicateTest.mockRejectedValue(apiError(400, { title: ['Juda uzun.'] }));
    const { baseElement } = renderModal();
    await user.click(screen.getByRole('button', { name: 'Nusxa yaratish' }));
    expect(await screen.findByText('Juda uzun.')).toBeInTheDocument();
    expect(formatViolations(await axeViolations(baseElement))).toBe('');
  });
});
