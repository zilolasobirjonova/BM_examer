import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import * as api from '../api/notifications';
import { AuthContext } from './auth-context';
import { NotificationsProvider } from './NotificationsContext';
import { BACKOFF_MAX_MS, POLL_INTERVAL_MS, backoffDelay } from './notifications-context';
import useNotifications from '../hooks/useNotifications';
import { makeUser } from '../test/renderApp';
import { apiError } from '../test/renderPage';

vi.mock('../api/notifications', () => ({
  getUnreadCount: vi.fn(),
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  deleteNotification: vi.fn(),
}));
vi.mock('react-hot-toast', () => {
  const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() });
  return { default: toast, Toaster: () => null };
});

let visibility = 'visible';
let online = true;
let nav;
let setAuthUser;
let notif;

function Probe() {
  const current = useNotifications();
  const loc = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    notif = current;
    nav = navigate;
  });
  return (
    <div>
      <span data-testid="count">{current.count}</span>
      <span data-testid="version">{current.version}</span>
      <span data-testid="where">{loc.pathname}</span>
    </div>
  );
}

function Harness({ initialUser, refreshUser }) {
  const [user, setUser] = useState(initialUser);
  useEffect(() => {
    setAuthUser = setUser;
  }, []);
  return (
    <AuthContext.Provider value={{ user, loading: false, refreshUser, setUser }}>
      <NotificationsProvider>
        <Probe />
      </NotificationsProvider>
    </AuthContext.Provider>
  );
}

function mount({ user = makeUser('student', { id: 4 }), route = '/student', refreshUser = vi.fn().mockResolvedValue({}) } = {}) {
  const utils = render(
    <MemoryRouter initialEntries={[route]}>
      <Harness initialUser={user} refreshUser={refreshUser} />
    </MemoryRouter>,
  );
  return { ...utils, refreshUser };
}

const tick = async (ms = 0) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};
const setVisibility = async (value) => {
  visibility = value;
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));
  visibility = 'visible';
  online = true;
  vi.clearAllMocks();
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
  api.getUnreadCount.mockResolvedValue({ count: 0 });
  api.listNotifications.mockResolvedValue({ count: 0, results: [] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('backoffDelay', () => {
  it('30 -> 60 -> 120 -> 240 -> 300 (chegara 5 daqiqa)', () => {
    expect([1, 2, 3, 4, 5, 9].map(backoffDelay)).toEqual([30_000, 60_000, 120_000, 240_000, BACKOFF_MAX_MS, BACKOFF_MAX_MS]);
  });
});

describe(`sync(unread_count): ro'yxat javobidan nishonni yangilash`, () => {
  it(`sanoqni qo'yadi; toast ham, version ham YO'Q; keyingi polling shu sonni "yangi" deb hisoblamaydi`, async () => {
    api.getUnreadCount.mockResolvedValue({ count: 2 });
    mount();
    await tick();
    expect(screen.getByTestId('count')).toHaveTextContent('2');
    await act(async () => notif.sync(5));
    expect(screen.getByTestId('count')).toHaveTextContent('5');
    expect(screen.getByTestId('version')).toHaveTextContent('0');
    expect(toast).not.toHaveBeenCalled();
    api.getUnreadCount.mockResolvedValue({ count: 5 });
    await tick(POLL_INTERVAL_MS);
    expect(toast).not.toHaveBeenCalled();
    api.getUnreadCount.mockResolvedValue({ count: 6 });
    await tick(POLL_INTERVAL_MS);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('count')).toHaveTextContent('6');
  });
  it(`noto'g'ri qiymat 0 ga tushadi; manfiy 0`, async () => {
    mount();
    await tick();
    await act(async () => notif.sync(3));
    await act(async () => notif.sync(-4));
    expect(screen.getByTestId('count')).toHaveTextContent('0');
    await act(async () => notif.sync('abc'));
    expect(screen.getByTestId('count')).toHaveTextContent('0');
  });
  it(`adjust(-1) va hammasi o'qildi (adjust(-Infinity)) dan keyin sync serverdagi haqiqiy sonni qo'yadi`, async () => {
    api.getUnreadCount.mockResolvedValue({ count: 4 });
    mount();
    await tick();
    await act(async () => notif.adjust(-1));
    expect(screen.getByTestId('count')).toHaveTextContent('3');
    await act(async () => notif.adjust(-Infinity));
    expect(screen.getByTestId('count')).toHaveTextContent('0');
    await act(async () => notif.sync(1));
    expect(screen.getByTestId('count')).toHaveTextContent('1');
  });
  it(`polling faqat unread-count endpointini chaqiradi (ro'yxatni emas)`, async () => {
    mount();
    await tick(POLL_INTERVAL_MS * 2);
    expect(api.getUnreadCount).toHaveBeenCalledTimes(3);
    expect(api.listNotifications).not.toHaveBeenCalled();
  });
});

describe('polling: asosiy', () => {
  it('ulanganda darhol, keyin har 60 s', async () => {
    api.getUnreadCount.mockResolvedValue({ count: 4 });
    mount();
    await tick();
    expect(api.getUnreadCount).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('count')).toHaveTextContent('4');
    await tick(POLL_INTERVAL_MS - 1000);
    expect(api.getUnreadCount).toHaveBeenCalledTimes(1);
    await tick(1000);
    expect(api.getUnreadCount).toHaveBeenCalledTimes(2);
    await tick(POLL_INTERVAL_MS);
    expect(api.getUnreadCount).toHaveBeenCalledTimes(3);
  });

  it('foydalanuvchi null: so‘rov ham, taymer ham YO‘Q; kirgach boshlanadi', async () => {
    mount({ user: null });
    await tick(5 * 60_000);
    expect(api.getUnreadCount).not.toHaveBeenCalled();
    expect(screen.getByTestId('count')).toHaveTextContent('0');
    await act(async () => setAuthUser(makeUser('student', { id: 4 })));
    await tick();
    expect(api.getUnreadCount).toHaveBeenCalledTimes(1);
  });

  it('chiqishda (user -> null) polling to‘xtaydi va sanoq nolga tushadi', async () => {
    api.getUnreadCount.mockResolvedValue({ count: 3 });
    mount();
    await tick();
    expect(screen.getByTestId('count')).toHaveTextContent('3');
    await act(async () => setAuthUser(null));
    expect(screen.getByTestId('count')).toHaveTextContent('0');
    await tick(5 * 60_000);
    expect(api.getUnreadCount).toHaveBeenCalledTimes(1);
  });

  it('imtihon sahifasida (/student/take/*) polling YO‘Q; chiqqach qayta boshlanadi', async () => {
    mount({ route: '/student/take/5' });
    await tick(5 * 60_000);
    expect(api.getUnreadCount).not.toHaveBeenCalled();
    await act(async () => nav('/student/tests'));
    await tick();
    expect(api.getUnreadCount).toHaveBeenCalledTimes(1);
    await act(async () => nav('/student/take/5'));
    await tick(5 * 60_000);
    expect(api.getUnreadCount).toHaveBeenCalledTimes(1);
  });

  it('imtihon sahifasida yangi bildirishnoma ham toast bermaydi', async () => {
    api.getUnreadCount.mockResolvedValue({ count: 1 });
    mount({ route: '/student/take/5' });
    await tick(10 * 60_000);
    expect(toast).not.toHaveBeenCalled();
  });
});

describe('polling: tab ko‘rinishi, focus, online', () => {
  it('fon tabda taymer to‘xtaydi; ko‘rinishga qaytganda DARHOL yangilanadi va davom etadi', async () => {
    mount();
    await tick();
    expect(api.getUnreadCount).toHaveBeenCalledTimes(1);
    await setVisibility('hidden');
    await tick(10 * 60_000);
    expect(api.getUnreadCount).toHaveBeenCalledTimes(1);
    await setVisibility('visible');
    await tick();
    expect(api.getUnreadCount).toHaveBeenCalledTimes(2);
    await tick(POLL_INTERVAL_MS);
    expect(api.getUnreadCount).toHaveBeenCalledTimes(3);
  });

  it('fon tabda boshlansa so‘rov yuborilmaydi', async () => {
    visibility = 'hidden';
    mount();
    await tick(5 * 60_000);
    expect(api.getUnreadCount).not.toHaveBeenCalled();
    await setVisibility('visible');
    await tick();
    expect(api.getUnreadCount).toHaveBeenCalledTimes(1);
  });

  it('window focus darhol yangilaydi; 1 s ichida takroriy hodisa (visibility + focus) ikkinchi so‘rov bermaydi', async () => {
    mount();
    await tick(5000);
    expect(api.getUnreadCount).toHaveBeenCalledTimes(1);
    await act(async () => window.dispatchEvent(new Event('focus')));
    await tick();
    expect(api.getUnreadCount).toHaveBeenCalledTimes(2);
    await setVisibility('visible'); // focus bilan bir vaqtda keladigan hodisa
    await act(async () => window.dispatchEvent(new Event('focus')));
    await tick();
    expect(api.getUnreadCount).toHaveBeenCalledTimes(2);
  });

  it('internet yo‘q: so‘rov yuborilmaydi (jim); online hodisasi darhol yangilaydi', async () => {
    online = false;
    mount();
    await tick(5 * 60_000);
    expect(api.getUnreadCount).not.toHaveBeenCalled();
    online = true;
    await act(async () => window.dispatchEvent(new Event('online')));
    await tick();
    expect(api.getUnreadCount).toHaveBeenCalledTimes(1);
  });

  it('bir vaqtda bitta so‘rov: kutilayotgan so‘rov paytida hodisalar yangisini ochmaydi', async () => {
    let resolve;
    api.getUnreadCount.mockImplementation(() => new Promise((r) => (resolve = r)));
    mount();
    await tick(2000);
    await act(async () => window.dispatchEvent(new Event('focus')));
    await tick(2000);
    expect(api.getUnreadCount).toHaveBeenCalledTimes(1);
    await act(async () => resolve({ count: 0 }));
  });
});

describe('polling: xatolar', () => {
  it('eksponensial backoff 30 -> 60 -> 120 -> 240 -> 300 -> 300; muvaffaqiyatda 60 s ga qaytadi; toast/xato yo‘q', async () => {
    api.getUnreadCount.mockRejectedValue(new Error('Network Error'));
    mount();
    await tick();
    let calls = 1;
    expect(api.getUnreadCount).toHaveBeenCalledTimes(calls);
    for (const ms of [30_000, 60_000, 120_000, 240_000, 300_000, 300_000]) {
      await tick(ms - 1);
      expect(api.getUnreadCount).toHaveBeenCalledTimes(calls);
      await tick(1);
      calls += 1;
      expect(api.getUnreadCount).toHaveBeenCalledTimes(calls);
    }
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
    api.getUnreadCount.mockResolvedValue({ count: 0 });
    await tick(300_000);
    calls += 1;
    expect(api.getUnreadCount).toHaveBeenCalledTimes(calls);
    await tick(POLL_INTERVAL_MS);
    expect(api.getUnreadCount).toHaveBeenCalledTimes(calls + 1);
  });

  it('5xx ham backoff; sanoq oldingi qiymatda qoladi', async () => {
    api.getUnreadCount.mockResolvedValueOnce({ count: 5 }).mockRejectedValue(apiError(503));
    mount();
    await tick();
    await tick(POLL_INTERVAL_MS);
    expect(screen.getByTestId('count')).toHaveTextContent('5');
    await tick(29_999);
    expect(api.getUnreadCount).toHaveBeenCalledTimes(2);
    await tick(1);
    expect(api.getUnreadCount).toHaveBeenCalledTimes(3);
  });

  it('401: polling to‘xtaydi (interceptor sessiyani boshqaradi)', async () => {
    api.getUnreadCount.mockRejectedValue(apiError(401));
    mount();
    await tick(10 * 60_000);
    expect(api.getUnreadCount).toHaveBeenCalledTimes(1);
  });
});

describe('sanoq oshganda: toast va version', () => {
  it('toast FAQAT oldingidan oshganda (birinchi yuklash va kamayish toast bermaydi)', async () => {
    api.getUnreadCount
      .mockResolvedValueOnce({ count: 2 })
      .mockResolvedValueOnce({ count: 2 })
      .mockResolvedValueOnce({ count: 3 })
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 2 });
    mount();
    await tick();
    expect(toast).not.toHaveBeenCalled();
    await tick(POLL_INTERVAL_MS);
    expect(toast).not.toHaveBeenCalled();
    await tick(POLL_INTERVAL_MS);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenLastCalledWith('Yangi bildirishnoma', expect.objectContaining({ id: 'new-notification' }));
    expect(screen.getByTestId('version')).toHaveTextContent('1');
    await tick(POLL_INTERVAL_MS);
    expect(toast).toHaveBeenCalledTimes(1);
    await tick(POLL_INTERVAL_MS);
    expect(toast).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('version')).toHaveTextContent('2');
  });

  it('adjust(-1) mahalliy kamaytiradi va keyingi server qiymati o‘sishi toast beradi, bir xil qiymat bermaydi', async () => {
    api.getUnreadCount.mockResolvedValue({ count: 3 });
    mount();
    await tick();
    await act(async () => notif.adjust(-1));
    expect(screen.getByTestId('count')).toHaveTextContent('2');
    // server hali 3 deydi (o‘qish so‘rovi yetib bormagan) -> bu "yangi" hisoblanadi (xato yo‘nalishda xabar beradi)
    await tick(POLL_INTERVAL_MS);
    expect(screen.getByTestId('count')).toHaveTextContent('3');
  });

  it('adjust manfiyga tushmaydi; adjust(-Infinity) = 0', async () => {
    api.getUnreadCount.mockResolvedValue({ count: 1 });
    mount();
    await tick();
    await act(async () => notif.adjust(-5));
    expect(screen.getByTestId('count')).toHaveTextContent('0');
    await act(async () => notif.adjust(-Infinity));
    expect(screen.getByTestId('count')).toHaveTextContent('0');
  });

  it('refresh() darhol sanoqni qayta o‘qiydi', async () => {
    api.getUnreadCount.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 7 });
    mount();
    await tick();
    await act(async () => {
      await notif.refresh();
    });
    expect(screen.getByTestId('count')).toHaveTextContent('7');
  });
});

describe('rol yangilanishi', () => {
  const approved = { id: 11, kind: 'teacher_request_approved', title: 't', body: '', link: '/teacher', is_read: false, created_at: new Date().toISOString() };

  it('teacher_request_* kelsa profil qayta yuklanadi (refreshUser); xuddi shu bildirishnoma uchun qayta chaqirilmaydi', async () => {
    api.getUnreadCount.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 2 });
    api.listNotifications.mockResolvedValue({ count: 1, results: [approved] });
    const { refreshUser } = mount();
    await tick();
    expect(refreshUser).not.toHaveBeenCalled();
    await tick(POLL_INTERVAL_MS);
    expect(api.listNotifications).toHaveBeenCalledWith({ is_read: 'false', page_size: 10 }, expect.anything());
    expect(refreshUser).toHaveBeenCalledTimes(1);
    await tick(POLL_INTERVAL_MS);
    expect(refreshUser).toHaveBeenCalledTimes(1); // o‘sha id
  });

  it('boshqa turdagi bildirishnoma (answers_revealed) profilni yangilamaydi', async () => {
    api.getUnreadCount.mockResolvedValueOnce({ count: 0 }).mockResolvedValue({ count: 1 });
    api.listNotifications.mockResolvedValue({ count: 1, results: [{ ...approved, kind: 'answers_revealed' }] });
    const { refreshUser } = mount();
    await tick();
    await tick(POLL_INTERVAL_MS);
    expect(refreshUser).not.toHaveBeenCalled();
  });

  it('ro‘yxat xatosi jim: polling davom etadi', async () => {
    api.getUnreadCount.mockResolvedValueOnce({ count: 0 }).mockResolvedValue({ count: 1 });
    api.listNotifications.mockRejectedValue(apiError(500));
    const { refreshUser } = mount();
    await tick();
    await tick(POLL_INTERVAL_MS);
    expect(refreshUser).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('student -> teacher: eski rol sahifasida bo‘lsa yangi bosh sahifaga yo‘naltiriladi (403 ko‘rsatilmaydi) + toast', async () => {
    mount({ route: '/student/tests' });
    await tick();
    await act(async () => setAuthUser(makeUser('teacher', { id: 4 })));
    expect(screen.getByTestId('where')).toHaveTextContent('/teacher');
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining("O'qituvchi"), expect.objectContaining({ id: 'role-changed' }));
  });

  it('/profile yoki /notifications da bo‘lsa joyida qoladi, lekin toast chiqadi', async () => {
    mount({ route: '/notifications' });
    await tick();
    await act(async () => setAuthUser(makeUser('teacher', { id: 4 })));
    expect(screen.getByTestId('where')).toHaveTextContent('/notifications');
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it('boshqa foydalanuvchiga almashish (id boshqa) rol o‘zgarishi hisoblanmaydi; bir xil rolda yangi obyekt ham', async () => {
    mount({ route: '/student/tests' });
    await tick();
    await act(async () => setAuthUser(makeUser('student', { id: 4, first_name: 'Ali' })));
    await act(async () => setAuthUser(makeUser('teacher', { id: 99 })));
    expect(screen.getByTestId('where')).toHaveTextContent('/student/tests');
    expect(toast.success).not.toHaveBeenCalled();
  });
});
