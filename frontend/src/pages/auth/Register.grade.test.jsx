import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import tokenStorage from '../../api/tokenStorage';
import * as authApi from '../../api/auth';
import { renderApp } from '../../test/renderApp';
import { axeViolations, formatViolations } from '../../test/axe';

vi.mock('../../api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  logout: vi.fn().mockResolvedValue({}),
}));

beforeEach(() => {
  vi.clearAllMocks();
  tokenStorage.clear();
  authApi.login.mockRejectedValue({ isAxiosError: true, code: 'ERR_NETWORK', message: 'Network Error' }); // avto-kirish kerak emas
});

async function fillBasics() {
  fireEvent.change(await screen.findByLabelText(/^login/i), { target: { value: 'ali' } });
  fireEvent.change(screen.getByLabelText(/^parol \*/i), { target: { value: 'abc12345!' } });
  fireEvent.change(screen.getByLabelText(/parolni takrorlang/i), { target: { value: 'abc12345!' } });
}

describe('Register: sinf darajasi (Bosqich 12b)', () => {
  it('o‘quvchi uchun ixtiyoriy select: "Hozircha tanlamayman" + 1-11; izoh; tanlanmasa payloadda grade_level yo‘q', async () => {
    authApi.register.mockResolvedValue({});
    renderApp('/register');
    await fillBasics();
    const select = screen.getByLabelText('Sinf darajasi');
    expect(select).toHaveValue('');
    expect(within(select).getByRole('option', { name: 'Hozircha tanlamayman' })).toBeInTheDocument();
    expect(within(select).getAllByRole('option')).toHaveLength(12);
    expect(screen.getByText(/Faqat sizning darajangizdagi testlar ko'rinadi/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /ro'yxatdan o'tish/i }));
    await screen.findByRole('heading', { name: /tizimga kirish/i });
    expect(authApi.register.mock.calls[0][0]).not.toHaveProperty('grade_level');
  });

  it('tanlangan daraja butun son sifatida yuboriladi', async () => {
    authApi.register.mockResolvedValue({});
    renderApp('/register');
    await fillBasics();
    await userEvent.selectOptions(screen.getByLabelText('Sinf darajasi'), '9');
    await userEvent.click(screen.getByRole('button', { name: /ro'yxatdan o'tish/i }));
    await screen.findByRole('heading', { name: /tizimga kirish/i });
    expect(authApi.register.mock.calls[0][0]).toMatchObject({ username: 'ali', role: 'student', grade_level: 9 });
  });

  it('o‘qituvchi so‘rovi tanlansa: daraja maydoni yo‘q va yuborilmaydi (tanlangan bo‘lsa ham)', async () => {
    authApi.register.mockResolvedValue({});
    renderApp('/register');
    await fillBasics();
    await userEvent.selectOptions(screen.getByLabelText('Sinf darajasi'), '5');
    await userEvent.click(screen.getByRole('radio', { name: /o'qituvchi bo'lish uchun/i }));
    expect(screen.queryByLabelText('Sinf darajasi')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /ro'yxatdan o'tish/i }));
    await screen.findByRole('heading', { name: /tizimga kirish/i });
    expect(authApi.register.mock.calls[0][0]).not.toHaveProperty('grade_level');
    expect(authApi.register.mock.calls[0][0].role).toBe('teacher');
  });

  it('backend maydon xatosi grade_level selectning ostida', async () => {
    authApi.register.mockRejectedValue({ isAxiosError: true, response: { status: 400, data: { grade_level: ['Daraja noto‘g‘ri.'] }, headers: {} } });
    renderApp('/register');
    await fillBasics();
    await userEvent.selectOptions(screen.getByLabelText('Sinf darajasi'), '2');
    await userEvent.click(screen.getByRole('button', { name: /ro'yxatdan o'tish/i }));
    expect(await screen.findByText('Daraja noto‘g‘ri.')).toBeInTheDocument();
    expect(screen.getByLabelText('Sinf darajasi')).toHaveAttribute('aria-invalid', 'true');
  });

  it('axe', async () => {
    const { container } = renderApp('/register');
    await screen.findByLabelText('Sinf darajasi');
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
