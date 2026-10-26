import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import tokenStorage from '../api/tokenStorage';
import * as authApi from '../api/auth';
import { BOOT_RETRY_DELAYS } from './auth-context';
import { makeUser, renderApp } from '../test/renderApp';

vi.mock('../api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  logout: vi.fn().mockResolvedValue({}),
}));

// O'quvchi dashboard'i yuklanganda haqiqiy tarmoqqa chiqmasin (xato alert'lari testni buzadi).
vi.mock('../api/results', () => ({ getMyResults: vi.fn(() => new Promise(() => {})) }));
vi.mock('../api/studentTests', () => ({ listStudentTests: vi.fn(() => new Promise(() => {})) }));

const { ACCESS_KEY, REFRESH_KEY } = tokenStorage.keys;
const netErr = () => ({ isAxiosError: true, code: 'ERR_NETWORK', message: 'Network Error' });
const httpErr = (status) => ({ isAxiosError: true, response: { status, data: {} } });

/** Boshqa tab storage'ni o'zgartirdi: localStorage yoziladi va `storage` hodisasi yuboriladi (o'z tabida hodisa kelmaydi). */
function otherTab(changes, key = ACCESS_KEY) {
  for (const [k, v] of Object.entries(changes)) {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  }
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: changes[key] ?? null }));
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  tokenStorage.clear();
  BOOT_RETRY_DELAYS[0] = 1;
  BOOT_RETRY_DELAYS[1] = 1;
});

describe('storage event (tablararo sinxronlash)', () => {
  async function signedInAs(user) {
    tokenStorage.setTokens({ access: 'A1', refresh: 'R1' });
    authApi.getProfile.mockResolvedValue(user);
    renderApp('/student');
    return screen.findByRole('button', { name: new RegExp(user.username) });
  }

  it('boshqa tab yangi token yozdi (boshqa akkaunt) -> bu tab ham yangi foydalanuvchini ko‘rsatadi, xotira yangilanadi', async () => {
    await signedInAs(makeUser('student', { username: 'ali' }));
    authApi.getProfile.mockResolvedValue(makeUser('student', { username: 'bobur' }));

    otherTab({ [ACCESS_KEY]: 'A9', [REFRESH_KEY]: 'R9' });

    expect(await screen.findByRole('button', { name: /bobur/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ali/ })).toBeNull();
    expect(tokenStorage.getAccess()).toBe('A9');
    expect(tokenStorage.getRefresh()).toBe('R9');
  });

  it('refresh rotation (A2/R2) ham foydalanuvchini qayta yuklaydi, UI buzilmaydi', async () => {
    await signedInAs(makeUser('student', { username: 'ali' }));
    authApi.getProfile.mockClear();
    otherTab({ [ACCESS_KEY]: 'A2', [REFRESH_KEY]: 'R2' }, REFRESH_KEY);
    await waitFor(() => expect(authApi.getProfile).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: /ali/ })).toBeInTheDocument();
  });

  it('boshqa tab chiqdi (bm_access o‘chdi) -> bu tab ham chiqadi va xotira zaxirasi ham tozalanadi', async () => {
    await signedInAs(makeUser('student', { username: 'ali' }));
    otherTab({ [ACCESS_KEY]: null, [REFRESH_KEY]: null });
    expect(await screen.findByRole('heading', { name: /tizimga kirish/i })).toBeInTheDocument();
    expect(tokenStorage.hasSession()).toBe(false);
    expect(tokenStorage.getAccess()).toBeNull();
    expect(tokenStorage.getRefresh()).toBeNull();
  });

  it('e.key === null (localStorage.clear()) -> chiqadi', async () => {
    await signedInAs(makeUser('student', { username: 'ali' }));
    localStorage.clear();
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
    });
    expect(await screen.findByRole('heading', { name: /tizimga kirish/i })).toBeInTheDocument();
    expect(tokenStorage.hasSession()).toBe(false);
  });

  it('yangi token bilan profil 401 qaytarsa -> user=null (login)', async () => {
    await signedInAs(makeUser('student', { username: 'ali' }));
    authApi.getProfile.mockRejectedValue(httpErr(401));
    otherTab({ [ACCESS_KEY]: 'bad', [REFRESH_KEY]: 'bad' });
    expect(await screen.findByRole('heading', { name: /tizimga kirish/i })).toBeInTheDocument();
    expect(tokenStorage.hasSession()).toBe(false);
  });

  it('boshqa kalitlar (bm_theme) e‘tiborsiz qoldiriladi', async () => {
    await signedInAs(makeUser('student', { username: 'ali' }));
    authApi.getProfile.mockClear();
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'bm_theme', newValue: 'light' }));
    });
    expect(authApi.getProfile).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /ali/ })).toBeInTheDocument();
  });

  it('tarmoq xatosi (storage event paytida) mavjud foydalanuvchini o‘chirmaydi', async () => {
    await signedInAs(makeUser('student', { username: 'ali' }));
    authApi.getProfile.mockRejectedValue(netErr());
    otherTab({ [ACCESS_KEY]: 'A2', [REFRESH_KEY]: 'R2' });
    await waitFor(() => expect(authApi.getProfile).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('button', { name: /ali/ })).toBeInTheDocument();
  });
});

describe('ilova ishga tushishi: tarmoq/5xx xatosi', () => {
  it('vaqtincha xato (2 marta) -> avto-retry, keyin muvaffaqiyat; login sahifasiga TUSHMAYDI', async () => {
    tokenStorage.setTokens({ access: 'A1', refresh: 'R1' });
    authApi.getProfile.mockRejectedValueOnce(netErr()).mockRejectedValueOnce(httpErr(503)).mockResolvedValue(makeUser('student'));
    renderApp('/student');
    expect(await screen.findByRole('heading', { name: "O'quvchi paneli" })).toBeInTheDocument();
    expect(authApi.getProfile).toHaveBeenCalledTimes(3);
  });

  it('retry tugagach — aniq xabar + "Qayta urinish"; tokenlar saqlanadi; tugma bosilsa tiklanadi', async () => {
    tokenStorage.setTokens({ access: 'A1', refresh: 'R1' });
    authApi.getProfile.mockRejectedValue(netErr());
    renderApp('/student');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/serverga ulanib bo'lmadi/i);
    expect(screen.queryByRole('heading', { name: /tizimga kirish/i })).toBeNull();
    expect(tokenStorage.getRefresh()).toBe('R1');
    expect(authApi.getProfile).toHaveBeenCalledTimes(1 + BOOT_RETRY_DELAYS.length);

    authApi.getProfile.mockResolvedValue(makeUser('student'));
    await userEvent.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByRole('heading', { name: "O'quvchi paneli" })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('5xx ham xuddi shunday', async () => {
    tokenStorage.setTokens({ access: 'A1', refresh: 'R1' });
    authApi.getProfile.mockRejectedValue(httpErr(502));
    renderApp('/student');
    expect(await screen.findByRole('alert')).toHaveTextContent(/serverga ulanib bo'lmadi/i);
  });

  it('401 -> darhol login (retry yo‘q, tokenlar tozalanadi)', async () => {
    tokenStorage.setTokens({ access: 'A1', refresh: 'R1' });
    authApi.getProfile.mockRejectedValue(httpErr(401));
    renderApp('/student');
    expect(await screen.findByRole('heading', { name: /tizimga kirish/i })).toBeInTheDocument();
    expect(authApi.getProfile).toHaveBeenCalledTimes(1);
    expect(tokenStorage.hasSession()).toBe(false);
  });
});

describe('noma‘lum rol', () => {
  it('redirect sikli yo‘q: tushuntirish sahifasi va "Chiqish" ishlaydi', async () => {
    tokenStorage.setTokens({ access: 'A1', refresh: 'R1' });
    authApi.getProfile.mockResolvedValue(makeUser('superuser', { username: 'mystery' }));
    renderApp('/');
    expect(await screen.findByRole('heading', { name: /rol aniqlanmadi/i })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^chiqish$/i, hidden: false }));
    // Chiqqach "/" mehmon uchun ommaviy landing (Bosqich 14b; avval /login edi)
    expect(await screen.findByRole('heading', { level: 1, name: 'BM Examer' }, { timeout: 15000 })).toBeInTheDocument();
  });

  it('/login ga kelsa ham (PublicOnlyRoute) sikl bo‘lmaydi', async () => {
    tokenStorage.setTokens({ access: 'A1', refresh: 'R1' });
    authApi.getProfile.mockResolvedValue(makeUser('superuser'));
    renderApp('/login');
    expect(await screen.findByRole('heading', { name: /rol aniqlanmadi/i })).toBeInTheDocument();
  });
});
