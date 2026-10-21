import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import Notifications from './Notifications';
import * as api from '../api/notifications';
import { NotificationsContext } from '../context/notifications-context';
import { axeViolations, formatViolations } from '../test/axe';
import { makeUser } from '../test/renderApp';
import { apiError, deferred, renderPage } from '../test/renderPage';

vi.mock('../api/notifications', () => ({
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
  return <span data-testid="where">{`${loc.pathname}${loc.search}`}</span>;
}

const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();
const N1 = { id: 1, kind: 'teacher_request_approved', title: "O'qituvchilik so'rovi tasdiqlandi", body: 'Endi test yarata olasiz.', link: '/teacher', is_read: false, created_at: iso(120_000) };
const N2 = { id: 2, kind: 'answers_revealed', title: 'Algebra testi yakunlandi', body: 'Natijalar yakuniy.', link: '/student/results/9', is_read: false, created_at: iso(2 * 3600_000) };
const N3 = { id: 3, kind: 'teacher_request_rejected', title: "So'rov rad etildi", body: '', link: '/profile', is_read: true, created_at: iso(3 * 86400_000) };
const list = (results, count = results.length, unread_count = results.filter((n) => !n.is_read).length) => ({ count, next: null, previous: null, results, unread_count });

let ctx;
function renderPageUnderTest({ route = '/notifications', count = 2, user = makeUser('student', { id: 4 }) } = {}) {
  ctx = { count, version: 0, enabled: true, refresh: vi.fn().mockResolvedValue(), adjust: vi.fn(), sync: vi.fn() };
  return renderPage(
    <NotificationsContext.Provider value={ctx}>
      <Routes>
        <Route path="/notifications" element={<Notifications />} />
        <Route path="*" element={<p>boshqa sahifa</p>} />
      </Routes>
      <Where />
    </NotificationsContext.Provider>,
    { route, user },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.listNotifications.mockResolvedValue(list([N1, N2, N3]));
  api.markNotificationRead.mockResolvedValue({});
  api.markAllNotificationsRead.mockResolvedValue({ updated: 2 });
  api.deleteNotification.mockResolvedValue(undefined);
});

describe('/notifications: ro‘yxat', () => {
  it('sarlavha, document.title, elementlar, nisbiy vaqt, o‘qilmaganlar matn bilan ajratilgan', async () => {
    renderPageUnderTest();
    expect(await screen.findByRole('heading', { level: 1, name: 'Bildirishnomalar' })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Bildirishnomalar | BM Examer'));
    const rows = within(await screen.findByRole('list', { name: "Bildirishnomalar ro'yxati" })).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByText("O'qilmagan")).toBeInTheDocument();
    expect(within(rows[0]).getByText('2 daqiqa oldin')).toBeInTheDocument();
    expect(within(rows[1]).getByText('2 soat oldin')).toBeInTheDocument();
    expect(within(rows[2]).queryByText("O'qilmagan")).toBeNull();
    expect(within(rows[2]).getByText('3 kun oldin')).toBeInTheDocument();
    expect(api.listNotifications).toHaveBeenCalledWith({ page: 1, page_size: 20, is_read: '' }, expect.objectContaining({ signal: expect.anything() }));
  });

  it('havola tugmalari turga mos yorliq bilan; xavfli havola uchun tugma umuman YO‘Q', async () => {
    api.listNotifications.mockResolvedValue(list([N1, { ...N2, link: '//evil.com' }, { ...N3, link: 'javascript:alert(1)' }]));
    renderPageUnderTest();
    const rows = within(await screen.findByRole('list', { name: "Bildirishnomalar ro'yxati" })).getAllByRole('listitem');
    expect(within(rows[0]).getByRole('link', { name: /Panelga o'tish/ })).toHaveAttribute('href', '/teacher');
    expect(within(rows[1]).queryByRole('link')).toBeNull();
    expect(within(rows[2]).queryByRole('link')).toBeNull();
  });

  it('yuklanish: skeleton (role=status)', async () => {
    const d = deferred();
    api.listNotifications.mockReturnValue(d.promise);
    renderPageUnderTest();
    expect(await screen.findByText('Bildirishnomalar yuklanmoqda…')).toBeInTheDocument();
    await act(async () => d.resolve(list([N3])));
    expect(await screen.findByText("So'rov rad etildi")).toBeInTheDocument();
  });

  it('bo‘sh holat (hammasi) va bo‘sh holat (o‘qilmagan filtri) + "Hammasini ko‘rsatish"', async () => {
    api.listNotifications.mockResolvedValue(list([]));
    const user = userEvent.setup();
    renderPageUnderTest({ route: '/notifications?filter=unread', count: 0 });
    expect(await screen.findByText("O'qilmagan bildirishnoma yo'q")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: "Hammasini ko'rsatish" }));
    expect(await screen.findByText("Hozircha bildirishnoma yo'q")).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/notifications');
  });

  it('xato: ErrorState + "Qayta urinish"', async () => {
    api.listNotifications.mockRejectedValueOnce(apiError(500)).mockResolvedValueOnce(list([N3]));
    const user = userEvent.setup();
    renderPageUnderTest();
    expect(await screen.findByRole('alert')).toHaveTextContent("Bildirishnomalarni yuklab bo'lmadi");
    await user.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    expect(await screen.findByText("So'rov rad etildi")).toBeInTheDocument();
  });

  it('mavjud bo‘lmagan sahifa (404): "1-sahifaga qaytish"', async () => {
    api.listNotifications.mockRejectedValueOnce(apiError(404, { detail: 'Not found' })).mockResolvedValue(list([N3]));
    const user = userEvent.setup();
    renderPageUnderTest({ route: '/notifications?page=9' });
    expect(await screen.findByText('Bu sahifa mavjud emas')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '1-sahifaga qaytish' }));
    expect(await screen.findByText("So'rov rad etildi")).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/notifications');
  });
});

describe('/notifications: filtr va sahifalash (URL)', () => {
  it('"O‘qilmagan" filtri URL ga yoziladi va is_read=false yuboradi; 1-sahifaga qaytadi', async () => {
    const user = userEvent.setup();
    renderPageUnderTest({ route: '/notifications?page=2' });
    await screen.findByText("So'rov rad etildi");
    await user.click(screen.getByRole('button', { name: /^O'qilmagan/ }));
    await waitFor(() => expect(api.listNotifications).toHaveBeenLastCalledWith({ page: 1, page_size: 20, is_read: 'false' }, expect.anything()));
    expect(screen.getByTestId('where')).toHaveTextContent('/notifications?filter=unread');
    expect(screen.getByRole('button', { name: /^O'qilmagan/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Hammasi' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('URL dan tiklanadi (filter, sahifa, hajm); yaroqsiz filtr "hammasi" ga tushadi', async () => {
    renderPageUnderTest({ route: '/notifications?filter=unread&page=3&page_size=10' });
    await screen.findByText("So'rov rad etildi");
    expect(api.listNotifications).toHaveBeenCalledWith({ page: 3, page_size: 10, is_read: 'false' }, expect.anything());
  });
  it('yaroqsiz filtr qiymati -> hammasi', async () => {
    renderPageUnderTest({ route: '/notifications?filter=hack' });
    await screen.findByText("So'rov rad etildi");
    expect(api.listNotifications).toHaveBeenCalledWith({ page: 1, page_size: 20, is_read: '' }, expect.anything());
    expect(screen.getByRole('button', { name: 'Hammasi' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('sahifalash: 45 ta -> 3 sahifa, 2-sahifaga o‘tish API ga page=2 yuboradi', async () => {
    api.listNotifications.mockResolvedValue(list([N1, N2, N3], 45));
    const user = userEvent.setup();
    renderPageUnderTest();
    await screen.findByText("So'rov rad etildi");
    await user.click(screen.getByRole('button', { name: 'Sahifa 2' }));
    await waitFor(() => expect(api.listNotifications).toHaveBeenLastCalledWith({ page: 2, page_size: 20, is_read: '' }, expect.anything()));
    expect(screen.getByTestId('where')).toHaveTextContent('page=2');
  });
});

describe('/notifications: amallar', () => {
  it('"O‘qilgan qilish": API, sanoq -1, ro‘yxat qayta yuklanadi', async () => {
    const user = userEvent.setup();
    renderPageUnderTest();
    await screen.findByText("O'qituvchilik so'rovi tasdiqlandi");
    await user.click(screen.getByRole('button', { name: "O'qilgan qilish: Algebra testi yakunlandi" }));
    await waitFor(() => expect(api.markNotificationRead).toHaveBeenCalledWith(2));
    expect(ctx.adjust).toHaveBeenCalledWith(-1);
    await waitFor(() => expect(api.listNotifications).toHaveBeenCalledTimes(2));
  });

  it(`unread_count: ro'yxat javobi nishonga sinxronlanadi; reload'dan keyin alohida sanoq so'rovi (refresh) YO'Q`, async () => {
    const user = userEvent.setup();
    api.listNotifications.mockResolvedValueOnce(list([N1, N2, N3], 3, 2)).mockResolvedValueOnce(list([N1, { ...N2, is_read: true }, N3], 3, 1));
    renderPageUnderTest();
    await screen.findByText("O'qituvchilik so'rovi tasdiqlandi");
    await waitFor(() => expect(ctx.sync).toHaveBeenLastCalledWith(2));
    await user.click(screen.getByRole('button', { name: "O'qilgan qilish: Algebra testi yakunlandi" }));
    await waitFor(() => expect(ctx.sync).toHaveBeenLastCalledWith(1));
    expect(ctx.refresh).not.toHaveBeenCalled();
  });

  it("unread_count yo'q/noto'g'ri bo'lsa sync chaqirilmaydi (eski backend)", async () => {
    api.listNotifications.mockResolvedValue({ count: 1, next: null, previous: null, results: [N1] });
    renderPageUnderTest();
    await screen.findByText("O'qituvchilik so'rovi tasdiqlandi");
    expect(ctx.sync).not.toHaveBeenCalled();
  });

  it('o‘qilgan elementda "O‘qilgan qilish" tugmasi yo‘q', async () => {
    renderPageUnderTest();
    await screen.findByText("So'rov rad etildi");
    expect(screen.queryByRole('button', { name: "O'qilgan qilish: So'rov rad etildi" })).toBeNull();
    expect(screen.getByRole('button', { name: "O'chirish: So'rov rad etildi" })).toBeInTheDocument();
  });

  it('o‘chirish: tasdiqsiz API, toast, ro‘yxat qayta; o‘qilmagan bo‘lsa sanoq -1, o‘qilgan bo‘lsa o‘zgarmaydi', async () => {
    const user = userEvent.setup();
    renderPageUnderTest();
    await screen.findByText("So'rov rad etildi");
    await user.click(screen.getByRole('button', { name: "O'chirish: So'rov rad etildi" }));
    await waitFor(() => expect(api.deleteNotification).toHaveBeenCalledWith(3));
    expect(ctx.adjust).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("Bildirishnoma o'chirildi");
    await waitFor(() => expect(api.listNotifications).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('button', { name: "O'chirish: Algebra testi yakunlandi" }));
    await waitFor(() => expect(api.deleteNotification).toHaveBeenCalledWith(2));
    expect(ctx.adjust).toHaveBeenCalledWith(-1);
  });

  it('oxirgi sahifadagi yagona yozuv o‘chirilsa oldingi sahifaga o‘tadi', async () => {
    api.listNotifications.mockResolvedValue(list([N3], 21));
    const user = userEvent.setup();
    renderPageUnderTest({ route: '/notifications?page=2' });
    await screen.findByText("So'rov rad etildi");
    await user.click(screen.getByRole('button', { name: "O'chirish: So'rov rad etildi" }));
    await waitFor(() => expect(screen.getByTestId('where')).not.toHaveTextContent('page=2'));
    await waitFor(() => expect(api.listNotifications).toHaveBeenLastCalledWith({ page: 1, page_size: 20, is_read: '' }, expect.anything()));
  });

  it('o‘chirish xatosi: toast.error, ro‘yxat saqlanadi, tugma qayta ishlaydi', async () => {
    api.deleteNotification.mockRejectedValue(apiError(500));
    const user = userEvent.setup();
    renderPageUnderTest();
    await screen.findByText("So'rov rad etildi");
    await user.click(screen.getByRole('button', { name: "O'chirish: So'rov rad etildi" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByText("So'rov rad etildi")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "O'chirish: So'rov rad etildi" })).toBeEnabled();
  });

  it('ikki marta bosishdan himoya (bitta element uchun bitta so‘rov)', async () => {
    const d = deferred();
    api.deleteNotification.mockReturnValue(d.promise);
    const user = userEvent.setup();
    renderPageUnderTest();
    await screen.findByText("So'rov rad etildi");
    const btn = screen.getByRole('button', { name: "O'chirish: So'rov rad etildi" });
    await user.click(btn);
    await user.click(btn);
    expect(api.deleteNotification).toHaveBeenCalledTimes(1);
    await act(async () => d.resolve());
  });

  it('"Hammasini o‘qilgan qilish": API, sanoq 0, toast; sanoq 0 bo‘lsa tugma o‘chirilgan', async () => {
    const user = userEvent.setup();
    const { unmount } = renderPageUnderTest();
    await screen.findByText("So'rov rad etildi");
    await user.click(screen.getByRole('button', { name: "Hammasini o'qilgan qilish" }));
    await waitFor(() => expect(api.markAllNotificationsRead).toHaveBeenCalledTimes(1));
    expect(ctx.adjust).toHaveBeenCalledWith(-Infinity);
    expect(toast.success).toHaveBeenCalled();
    unmount();
    renderPageUnderTest({ count: 0 });
    await screen.findByText("So'rov rad etildi");
    expect(screen.getByRole('button', { name: "Hammasini o'qilgan qilish" })).toBeDisabled();
  });

  it('havola bosilganda o‘qilmagan bo‘lsa o‘qilgan qilinadi va o‘tadi', async () => {
    const user = userEvent.setup();
    renderPageUnderTest();
    await screen.findByText('Algebra testi yakunlandi');
    await user.click(screen.getByRole('link', { name: /Natijani ko'rish/ }));
    expect(api.markNotificationRead).toHaveBeenCalledWith(2);
    expect(screen.getByTestId('where')).toHaveTextContent('/student/results/9');
  });

  it('"Panelga o‘tish": avval profil yangilanadi (rol), keyin /teacher ga o‘tadi', async () => {
    const user = userEvent.setup();
    const { auth } = renderPageUnderTest();
    const gate = deferred();
    auth.refreshUser.mockReturnValue(gate.promise);
    await screen.findByText("O'qituvchilik so'rovi tasdiqlandi");
    await user.click(screen.getByRole('link', { name: /Panelga o'tish/ }));
    expect(auth.refreshUser).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('where')).toHaveTextContent('/notifications');
    await act(async () => gate.resolve({}));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/teacher'));
    expect(api.markNotificationRead).toHaveBeenCalledWith(1);
  });
});

describe('/notifications: a11y (axe, jsdom)', () => {
  it('ro‘yxat, bo‘sh holat va xato holati', async () => {
    const { unmount } = renderPageUnderTest();
    await screen.findByText("So'rov rad etildi");
    let v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
    unmount();

    api.listNotifications.mockResolvedValue(list([]));
    const second = renderPageUnderTest({ count: 0 });
    await screen.findByText("Hozircha bildirishnoma yo'q");
    v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
    second.unmount();

    api.listNotifications.mockRejectedValue(apiError(500));
    renderPageUnderTest();
    await screen.findByRole('alert');
    v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('/notifications: sinflar (Bosqich 8) yangi turlari', () => {
  const NA = { id: 11, kind: 'test_assigned', title: 'Yangi test: «Algebra»', body: 'Sinf: 9-A. Davomiyligi: 30 daqiqa.', link: '/student/tests/9', is_read: false, created_at: iso(60_000) };
  const NC = { id: 12, kind: 'class_added', title: "Siz «9-A» sinfiga qo'shildingiz", body: "O'qituvchi: Ustoz", link: '/student', is_read: false, created_at: iso(3 * 3600_000) };

  it('havola yorlig‘i, ikonka va nisbiy vaqt; havola tegishli sahifaga olib boradi', async () => {
    const user = userEvent.setup();
    api.listNotifications.mockResolvedValue(list([NA, NC]));
    renderPageUnderTest({ count: 2 });
    const rows = within(await screen.findByRole('list', { name: "Bildirishnomalar ro'yxati" })).getAllByRole('listitem');
    expect(within(rows[0]).getByText('1 daqiqa oldin')).toBeInTheDocument();
    expect(within(rows[0]).getByRole('link', { name: /Testni ochish/ })).toHaveAttribute('href', '/student/tests/9');
    expect(within(rows[1]).getByRole('link', { name: /Bosh sahifa/ })).toHaveAttribute('href', '/student');
    expect(rows[0].querySelector('.notif-kind--info svg')).toBeTruthy();
    expect(rows[1].querySelector('.notif-kind--success svg')).toBeTruthy();
    await user.click(within(rows[0]).getByRole('link', { name: /Testni ochish/ }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/student/tests/9'));
  });

  it('axe', async () => {
    api.listNotifications.mockResolvedValue(list([NA, NC]));
    const { container } = renderPageUnderTest({ count: 2 });
    await screen.findByText(NA.title);
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
