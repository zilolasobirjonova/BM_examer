import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffect, useState } from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import NotificationBell from './NotificationBell';
import * as api from '../../api/notifications';
import { NotificationsContext } from '../../context/notifications-context';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';
import { apiError, deferred, page, renderPage } from '../../test/renderPage';

vi.mock('../../api/notifications', () => ({
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  getUnreadCount: vi.fn(),
  deleteNotification: vi.fn(),
}));
vi.mock('react-hot-toast', () => {
  const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() });
  return { default: toast, Toaster: () => null };
});

function Where() {
  const loc = useLocation();
  return <span data-testid="where">{loc.pathname}</span>;
}

const NOW = Date.now();
const iso = (msAgo) => new Date(NOW - msAgo).toISOString();

const N_APPROVED = { id: 1, kind: 'teacher_request_approved', title: "O'qituvchilik so'rovi tasdiqlandi", body: 'Endi test yarata olasiz.', link: '/teacher', is_read: false, created_at: iso(5 * 60_000) };
const N_ANSWERS = { id: 2, kind: 'answers_revealed', title: 'Test yakunlandi', body: 'Natijalar yakuniy.', link: '/student/results/9', is_read: false, created_at: iso(3 * 3600_000) };
const N_READ = { id: 3, kind: 'teacher_request_rejected', title: "So'rov rad etildi", body: '', link: '/profile', is_read: true, created_at: iso(2 * 86400_000) };

let ctx;
let patchCtx;
function Harness({ initial, children }) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    patchCtx = (patch) => setValue((v) => ({ ...v, ...patch }));
  });
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}
function renderBell({ count = 2, user = makeUser('student', { id: 4 }), route = '/student' } = {}) {
  ctx = { count, version: 0, enabled: true, refresh: vi.fn().mockResolvedValue(), adjust: vi.fn(), sync: vi.fn() };
  return renderPage(
    <Harness initial={ctx}>
      <NotificationBell />
      <button type="button">tashqaridagi tugma</button>
      <Where />
    </Harness>,
    { user, route },
  );
}

const trigger = () => screen.getByRole('button', { name: /^Bildirishnomalar, \d+ ta o'qilmagan$/ });

beforeEach(() => {
  vi.clearAllMocks();
  api.listNotifications.mockResolvedValue(page([N_APPROVED, N_ANSWERS, N_READ]));
  api.markNotificationRead.mockResolvedValue({});
  api.markAllNotificationsRead.mockResolvedValue({ updated: 2 });
});

describe('qo‘ng‘iroqcha nishoni', () => {
  it('0 ta: nishon yo‘q, aria-label aniq', () => {
    renderBell({ count: 0 });
    expect(trigger()).toHaveAccessibleName("Bildirishnomalar, 0 ta o'qilmagan");
    expect(trigger().querySelector('.notif__badge')).toBeNull();
  });
  it('3 ta: nishon "3", aria-label "Bildirishnomalar, 3 ta o‘qilmagan" (nishon o‘zi aria-hidden)', () => {
    renderBell({ count: 3 });
    expect(trigger()).toHaveAccessibleName("Bildirishnomalar, 3 ta o'qilmagan");
    const badge = trigger().querySelector('.notif__badge');
    expect(badge).toHaveTextContent('3');
    expect(badge).toHaveAttribute('aria-hidden', 'true');
  });
  it('99 — "99", 100 va undan ko‘p — "99+" (aria-label haqiqiy sonni aytadi)', () => {
    const { unmount } = renderBell({ count: 99 });
    expect(trigger().querySelector('.notif__badge')).toHaveTextContent(/^99$/);
    unmount();
    renderBell({ count: 150 });
    expect(trigger().querySelector('.notif__badge')).toHaveTextContent('99+');
    expect(trigger()).toHaveAccessibleName("Bildirishnomalar, 150 ta o'qilmagan");
  });
});

describe('panel: ochish va yopish (disclosure naqshi)', () => {
  it('ARIA menu emas: aria-expanded + aria-controls, panel group, ro‘yxat elementlari button', async () => {
    const user = userEvent.setup();
    renderBell();
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    expect(trigger()).not.toHaveAttribute('aria-haspopup');
    await user.click(trigger());
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    const panel = await screen.findByRole('group', { name: 'Bildirishnomalar paneli' });
    expect(document.getElementById(trigger().getAttribute('aria-controls'))).toBe(panel);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(within(panel).getAllByRole('button').length).toBeGreaterThan(3);
  });

  it('oxirgi 10 ta so‘raladi; yangi/eski ajratilgan (nuqta + sr-only), sarlavha, matn, nisbiy vaqt', async () => {
    const user = userEvent.setup();
    renderBell();
    await user.click(trigger());
    await screen.findByText("O'qituvchilik so'rovi tasdiqlandi");
    expect(api.listNotifications).toHaveBeenCalledWith({ page_size: 10 }, expect.objectContaining({ signal: expect.anything() }));
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(within(items[0]).getByText("O'qilmagan:")).toHaveClass('sr-only');
    expect(within(items[0]).getByText('Endi test yarata olasiz.')).toBeInTheDocument();
    expect(within(items[0]).getByText('5 daqiqa oldin')).toBeInTheDocument();
    expect(within(items[1]).getByText('3 soat oldin')).toBeInTheDocument();
    expect(within(items[2]).queryByText("O'qilmagan:")).toBeNull();
    expect(within(items[2]).getByText('2 kun oldin')).toBeInTheDocument();
  });

  it('Esc yopadi va fokus trigger ga qaytadi', async () => {
    const user = userEvent.setup();
    renderBell();
    await user.click(trigger());
    await screen.findByText("So'rov rad etildi");
    await user.tab(); // panel ichiga
    await user.keyboard('{Escape}');
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('group', { name: 'Bildirishnomalar paneli' })).toBeNull();
    expect(trigger()).toHaveFocus();
  });

  it('tashqariga bosish yopadi', async () => {
    const user = userEvent.setup();
    renderBell();
    await user.click(trigger());
    await user.click(screen.getByRole('button', { name: 'tashqaridagi tugma' }));
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
  });

  it('Tab bilan paneldan chiqib ketilsa yopiladi (fokus o‘g‘irlanmaydi)', async () => {
    const user = userEvent.setup();
    renderBell();
    await user.click(trigger());
    await screen.findByText("So'rov rad etildi");
    // trigger -> "Hammasini o‘qilgan qilish" -> 3 element -> "Barchasini ko‘rish" -> tashqari
    for (let i = 0; i < 6; i += 1) await user.tab();
    expect(screen.getByRole('button', { name: 'tashqaridagi tugma' })).toHaveFocus();
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
  });

  it('"Barchasini ko‘rish" /notifications ga olib boradi va panelni yopadi', async () => {
    const user = userEvent.setup();
    renderBell();
    await user.click(trigger());
    const all = await screen.findByRole('link', { name: "Barchasini ko'rish" });
    expect(all).toHaveAttribute('href', '/notifications');
    await user.click(all);
    expect(screen.getByTestId('where')).toHaveTextContent('/notifications');
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
  });
});

describe(`unread_count (ro'yxat javobi)`, () => {
  it(`panel ochilganda ro'yxat bilan kelgan unread_count nishonga sinxronlanadi`, async () => {
    const user = userEvent.setup();
    api.listNotifications.mockResolvedValue({ ...page([N_APPROVED, N_ANSWERS, N_READ]), unread_count: 7 });
    renderBell({ count: 2 });
    await user.click(trigger());
    await screen.findByText('Test yakunlandi');
    expect(ctx.sync).toHaveBeenCalledWith(7);
  });
  it(`unread_count yo'q bo'lsa sync chaqirilmaydi`, async () => {
    const user = userEvent.setup();
    renderBell();
    await user.click(trigger());
    await screen.findByText('Test yakunlandi');
    expect(ctx.sync).not.toHaveBeenCalled();
  });
});

describe('panel holatlari', () => {
  it('yuklanish: skeleton (role=status), keyin ro‘yxat', async () => {
    const d = deferred();
    api.listNotifications.mockReturnValue(d.promise);
    const user = userEvent.setup();
    renderBell();
    await user.click(trigger());
    expect(screen.getByRole('status')).toHaveTextContent('Bildirishnomalar yuklanmoqda');
    await act(async () => d.resolve(page([N_READ])));
    expect(await screen.findByText("So'rov rad etildi")).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('bo‘sh holat', async () => {
    api.listNotifications.mockResolvedValue(page([]));
    const user = userEvent.setup();
    renderBell({ count: 0 });
    await user.click(trigger());
    expect(await screen.findByText("Hozircha bildirishnoma yo'q.")).toBeInTheDocument();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('xato (role=alert) + "Qayta urinish"', async () => {
    api.listNotifications.mockRejectedValueOnce(apiError(500)).mockResolvedValueOnce(page([N_READ]));
    const user = userEvent.setup();
    renderBell();
    await user.click(trigger());
    expect(await screen.findByRole('alert')).toHaveTextContent("Bildirishnomalarni yuklab bo'lmadi");
    await user.click(screen.getByRole('button', { name: /Qayta urinish/ }));
    expect(await screen.findByText("So'rov rad etildi")).toBeInTheDocument();
    expect(api.listNotifications).toHaveBeenCalledTimes(2);
  });

  it('panel ochiq bo‘lganda version oshsa ro‘yxat qayta so‘raladi', async () => {
    const user = userEvent.setup();
    renderBell();
    await user.click(trigger());
    await screen.findByText("So'rov rad etildi");
    expect(api.listNotifications).toHaveBeenCalledTimes(1);
    act(() => patchCtx({ version: 1 }));
    await waitFor(() => expect(api.listNotifications).toHaveBeenCalledTimes(2));
  });
});

describe('element bosish', () => {
  it('o‘qilmagan + xavfsiz link: o‘qilgan qilinadi, sanoq -1, ichki sahifaga o‘tadi, panel yopiladi', async () => {
    const user = userEvent.setup();
    renderBell();
    await user.click(trigger());
    await user.click(await screen.findByRole('button', { name: /Test yakunlandi/ }));
    expect(api.markNotificationRead).toHaveBeenCalledWith(2);
    expect(ctx.adjust).toHaveBeenCalledWith(-1);
    expect(screen.getByTestId('where')).toHaveTextContent('/student/results/9');
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
  });

  it('allaqachon o‘qilgan element: read so‘rovi YO‘Q, baribir o‘tadi', async () => {
    const user = userEvent.setup();
    renderBell();
    await user.click(trigger());
    await user.click(await screen.findByRole('button', { name: /So'rov rad etildi/ }));
    expect(api.markNotificationRead).not.toHaveBeenCalled();
    expect(screen.getByTestId('where')).toHaveTextContent('/profile');
  });

  it('teacher_request_approved: avval profil yangilanadi (refreshUser), keyin /teacher ga o‘tadi', async () => {
    const user = userEvent.setup();
    const { auth } = renderBell();
    const gate = deferred();
    auth.refreshUser.mockReturnValue(gate.promise);
    await user.click(trigger());
    await user.click(await screen.findByRole('button', { name: /tasdiqlandi/ }));
    expect(auth.refreshUser).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('where')).toHaveTextContent('/student'); // hali o‘tmagan
    await act(async () => gate.resolve({}));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/teacher'));
  });

  it.each([
    ['//evil.com'],
    ['javascript:alert(1)'],
    ['http://x'],
    ['\\\\evil'],
    ['/\\evil.com'],
  ])('xavfli havola %j: faqat o‘qilgan qilinadi, navigatsiya YO‘Q, panel ochiq qoladi', async (link) => {
    api.listNotifications.mockResolvedValue(page([{ ...N_ANSWERS, link }]));
    const user = userEvent.setup();
    renderBell({ count: 1 });
    await user.click(trigger());
    await user.click(await screen.findByRole('button', { name: /Test yakunlandi/ }));
    expect(api.markNotificationRead).toHaveBeenCalledWith(2);
    expect(screen.getByTestId('where')).toHaveTextContent('/student');
    expect(screen.getByTestId('where')).not.toHaveTextContent('evil');
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    // o‘qilgan belgisi darhol ko‘rinadi
    expect(screen.queryByText("O'qilmagan:")).toBeNull();
  });

  it('o‘qilgan deb belgilash xatosi: belgi qaytariladi va sanoq qayta o‘qiladi', async () => {
    api.markNotificationRead.mockRejectedValue(apiError(500));
    const user = userEvent.setup();
    renderBell();
    await user.click(trigger());
    await user.click(await screen.findByRole('button', { name: /Test yakunlandi/ }));
    await waitFor(() => expect(ctx.refresh).toHaveBeenCalled());
  });
});

describe('Hammasini o‘qilgan qilish', () => {
  it('API chaqiriladi, hamma element o‘qilgan ko‘rinadi, sanoq nolga tushadi', async () => {
    const user = userEvent.setup();
    renderBell();
    await user.click(trigger());
    await screen.findByText("Test yakunlandi");
    await user.click(screen.getByRole('button', { name: /Hammasini o'qilgan qilish/ }));
    expect(api.markAllNotificationsRead).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByText("O'qilmagan:")).toBeNull());
    expect(ctx.adjust).toHaveBeenCalledWith(-Infinity);
    expect(ctx.refresh).toHaveBeenCalled();
  });
  it('o‘qilmagan yo‘q bo‘lsa tugma o‘chirilgan', async () => {
    api.listNotifications.mockResolvedValue(page([N_READ]));
    const user = userEvent.setup();
    renderBell({ count: 0 });
    await user.click(trigger());
    await screen.findByText("So'rov rad etildi");
    expect(screen.getByRole('button', { name: /Hammasini o'qilgan qilish/ })).toBeDisabled();
  });
  it('xato: toast.error, holat o‘zgarmaydi', async () => {
    api.markAllNotificationsRead.mockRejectedValue(apiError(500));
    const user = userEvent.setup();
    renderBell();
    await user.click(trigger());
    await screen.findByText('Test yakunlandi');
    await user.click(screen.getByRole('button', { name: /Hammasini o'qilgan qilish/ }));
    const toast = (await import('react-hot-toast')).default;
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getAllByText("O'qilmagan:").length).toBe(2);
  });
});

describe('a11y (axe, jsdom)', () => {
  it('yopiq va ochiq panel — buzilish yo‘q', async () => {
    const user = userEvent.setup();
    renderBell({ count: 120 });
    let v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
    await user.click(trigger());
    await screen.findByText('Test yakunlandi');
    v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
  });
  it('xato va bo‘sh holat', async () => {
    const user = userEvent.setup();
    api.listNotifications.mockRejectedValue(apiError(500));
    renderBell({ count: 0 });
    await user.click(trigger());
    await screen.findByRole('alert');
    const v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
  });
});
