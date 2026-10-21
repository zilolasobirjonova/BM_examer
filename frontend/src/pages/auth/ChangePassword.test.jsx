import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import tokenStorage from '../../api/tokenStorage';
import client, { setPasswordChangeHandler } from '../../api/client';
import * as authApi from '../../api/auth';
import { makeAdapter } from '../../test/fakeAdapter';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser, renderApp } from '../../test/renderApp';
import { apiError } from '../../test/renderPage';

vi.mock('../../api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  logout: vi.fn().mockResolvedValue({}),
}));

const TEMP = makeUser('student', { id: 7, username: 'ali', first_name: 'Ali', last_name: 'Valiyev', must_change_password: true });

const fillAndSubmit = async (user, { old = 'Tmp-Pass-123', next = 'YangiParol1', confirm = next } = {}) => {
  await user.type(await screen.findByLabelText(/^vaqtinchalik parol/i), old);
  await user.type(screen.getByLabelText(/^yangi parol( \*)?$/i), next);
  await user.type(screen.getByLabelText(/yangi parolni tasdiqlang/i), confirm);
  await user.click(screen.getByRole('button', { name: /parolni almashtirish/i }));
};

beforeEach(() => {
  vi.clearAllMocks();
  tokenStorage.clear();
});

describe('majburiy parol almashtirish: yo\'naltirish', () => {
  it('login must_change_password=true -> /change-password (bosh sahifa emas)', async () => {
    const user = userEvent.setup();
    authApi.login.mockResolvedValue({ access: 'A', refresh: 'R', user: TEMP });
    renderApp('/login');
    await user.type(await screen.findByLabelText(/^login/i), 'ali');
    await user.type(screen.getByLabelText(/^parol( \*)?$/i), 'Tmp-Pass-123');
    await user.click(screen.getByRole('button', { name: /^kirish$/i }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Parolni almashtiring' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: "O'quvchi paneli" })).toBeNull();
  });

  it.each(['/student', '/student/tests', '/profile', '/notifications', '/'])(
    'sessiya tiklanganda (profil bayrog\'i true) %s -> /change-password',
    async (path) => {
      tokenStorage.setTokens({ access: 'A', refresh: 'R' });
      authApi.getProfile.mockResolvedValue(TEMP);
      renderApp(path);
      expect(await screen.findByRole('heading', { level: 1, name: 'Parolni almashtiring' })).toBeInTheDocument();
    },
  );

  it('/login ga kirish ham (token bor, bayroq true) /change-password ga olib boradi', async () => {
    tokenStorage.setTokens({ access: 'A', refresh: 'R' });
    authApi.getProfile.mockResolvedValue(TEMP);
    renderApp('/login');
    expect(await screen.findByRole('heading', { level: 1, name: 'Parolni almashtiring' })).toBeInTheDocument();
  });

  it('bayroq false bo\'lsa /change-password -> Profil (ixtiyoriy kirish)', async () => {
    tokenStorage.setTokens({ access: 'A', refresh: 'R' });
    authApi.getProfile.mockResolvedValue({ ...TEMP, must_change_password: false });
    renderApp('/change-password');
    expect(await screen.findByRole('heading', { level: 1, name: 'Profil' })).toBeInTheDocument();
  });

  it('interceptor: 403 password_change_required handler\'ni chaqiradi, refresh/logout yo\'q, xato rad etiladi', async () => {
    const { adapter, calls } = makeAdapter(() => ({ status: 403, data: { detail: 'Parolni almashtiring.', code: 'password_change_required' } }));
    const prev = client.defaults.adapter;
    client.defaults.adapter = adapter;
    const handler = vi.fn();
    setPasswordChangeHandler(handler);
    tokenStorage.setTokens({ access: 'A', refresh: 'R' });
    try {
      await expect(client.get('/tests/')).rejects.toMatchObject({ passwordChangeRequired: true });
      expect(handler).toHaveBeenCalledTimes(1);
      expect(calls).toHaveLength(1); // refresh urinilmadi
      expect(tokenStorage.getRefresh()).toBe('R'); // tokenlar o'chmadi
    } finally {
      setPasswordChangeHandler(null);
      client.defaults.adapter = prev;
    }
  });

  it('boshqa 403 kodi (masalan permission) handler\'ni chaqirmaydi', async () => {
    const { adapter } = makeAdapter(() => ({ status: 403, data: { detail: "Ruxsat yo'q.", code: 'permission_denied' } }));
    const prev = client.defaults.adapter;
    client.defaults.adapter = adapter;
    const handler = vi.fn();
    setPasswordChangeHandler(handler);
    try {
      await expect(client.get('/tests/')).rejects.toBeTruthy();
      expect(handler).not.toHaveBeenCalled();
    } finally {
      setPasswordChangeHandler(null);
      client.defaults.adapter = prev;
    }
  });
});

describe('/change-password sahifasi', () => {
  beforeEach(() => {
    tokenStorage.setTokens({ access: 'A', refresh: 'R' });
    authApi.getProfile.mockResolvedValue(TEMP);
  });

  it('bo\'sh forma: maydon xatolari, API chaqirilmaydi', async () => {
    const user = userEvent.setup();
    renderApp('/change-password');
    await user.click(await screen.findByRole('button', { name: /parolni almashtirish/i }));
    expect(screen.getByText('Vaqtinchalik parolni kiriting.')).toBeInTheDocument();
    expect(screen.getByText('Yangi parolni kiriting.')).toBeInTheDocument();
    expect(authApi.changePassword).not.toHaveBeenCalled();
  });

  it('validatsiya: qisqa parol, vaqtinchalik bilan bir xil, tasdiq mos emas', async () => {
    const user = userEvent.setup();
    renderApp('/change-password');
    await fillAndSubmit(user, { next: 'qisqa' });
    expect(screen.getByText(/kamida 8 ta belgi/i, { selector: '.field__error' })).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/^yangi parol( \*)?$/i));
    await user.type(screen.getByLabelText(/^yangi parol( \*)?$/i), 'Tmp-Pass-123');
    await user.click(screen.getByRole('button', { name: /parolni almashtirish/i }));
    expect(screen.getByText('Yangi parol eskisidan farq qilishi kerak.')).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/^yangi parol( \*)?$/i));
    await user.type(screen.getByLabelText(/^yangi parol( \*)?$/i), 'YangiParol1');
    await user.click(screen.getByRole('button', { name: /parolni almashtirish/i }));
    expect(screen.getByText('Parollar mos kelmadi.')).toBeInTheDocument();
    expect(authApi.changePassword).not.toHaveBeenCalled();
  });

  it('ko\'rsatish/yashirish tugmasi parol maydonida ishlaydi', async () => {
    const user = userEvent.setup();
    renderApp('/change-password');
    const input = await screen.findByLabelText(/^vaqtinchalik parol/i);
    expect(input).toHaveAttribute('type', 'password');
    await user.click(screen.getAllByRole('button', { name: /parolni ko'rsatish/i })[0]);
    expect(input).toHaveAttribute('type', 'text');
  });

  it('muvaffaqiyat: changePassword(old,new), bayroq tushadi, rol bosh sahifasi', async () => {
    const user = userEvent.setup();
    authApi.changePassword.mockResolvedValue({ detail: 'ok', access: 'A2', refresh: 'R2' });
    renderApp('/change-password');
    await fillAndSubmit(user);

    expect(await screen.findByRole('heading', { name: "O'quvchi paneli" })).toBeInTheDocument();
    expect(authApi.changePassword).toHaveBeenCalledWith('Tmp-Pass-123', 'YangiParol1');
    expect(screen.queryByRole('heading', { name: 'Parolni almashtiring' })).toBeNull();
  });

  it('parollar localStorage\'ga yozilmaydi', async () => {
    const user = userEvent.setup();
    authApi.changePassword.mockResolvedValue({ detail: 'ok', access: 'A2', refresh: 'R2' });
    renderApp('/change-password');
    await fillAndSubmit(user);
    await screen.findByRole('heading', { name: "O'quvchi paneli" });
    const dump = JSON.stringify(Object.entries(localStorage));
    expect(dump).not.toContain('Tmp-Pass-123');
    expect(dump).not.toContain('YangiParol1');
  });

  it('backend xatosi (old_password) maydon ostida, forma ochiq qoladi', async () => {
    const user = userEvent.setup();
    authApi.changePassword.mockRejectedValue(apiError(400, { old_password: ["Vaqtinchalik parol noto'g'ri."] }));
    renderApp('/change-password');
    await fillAndSubmit(user);
    expect(await screen.findByText("Vaqtinchalik parol noto'g'ri.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /parolni almashtirish/i })).toBeEnabled();
  });

  it('umumiy xato (429) banner sifatida', async () => {
    const user = userEvent.setup();
    authApi.changePassword.mockRejectedValue(apiError(429, { detail: 'throttled' }, { 'retry-after': '30' }));
    renderApp('/change-password');
    await fillAndSubmit(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('30 soniyadan keyin');
  });

  it('"Chiqish" tugmasi logout qiladi va /login ga o\'tkazadi', async () => {
    const user = userEvent.setup();
    renderApp('/change-password');
    await user.click(await screen.findByRole('button', { name: /chiqish/i }));
    expect(await screen.findByRole('heading', { name: 'Tizimga kirish' })).toBeInTheDocument();
    expect(authApi.logout).toHaveBeenCalled();
  });

  it('ikki marta yuborish: changePassword bir marta chaqiriladi', async () => {
    const user = userEvent.setup();
    let resolve;
    authApi.changePassword.mockReturnValue(new Promise((r) => (resolve = r)));
    renderApp('/change-password');
    await fillAndSubmit(user);
    const btn = screen.getByRole('button', { name: /parolni almashtirish|yuklanmoqda/i });
    fireEvent.submit(btn.closest('form'));
    expect(authApi.changePassword).toHaveBeenCalledTimes(1);
    resolve({ detail: 'ok', access: 'a', refresh: 'b' });
    await waitFor(() => expect(screen.queryByLabelText(/^vaqtinchalik parol/i)).toBeNull());
  });

  it('axe: 0 violation', async () => {
    renderApp('/change-password');
    await screen.findByRole('heading', { level: 1, name: 'Parolni almashtiring' });
    const v = await axeViolations(document.body, { region: true });
    expect(v, formatViolations(v)).toEqual([]);
  });
});
