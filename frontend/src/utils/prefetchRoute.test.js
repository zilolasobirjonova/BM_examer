import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./routeLoaders', async () => {
  const actual = await vi.importActual('./routeLoaders');
  const loaders = Object.fromEntries(Object.keys(actual.loaders).map((k) => [k, vi.fn(() => Promise.resolve({ default: () => null }))]));
  return { ...actual, loaders };
});

const { loaders, ROUTE_PATTERNS } = await import('./routeLoaders');
const { loaderNameFor, prefetchRoute, prefetchRouteIdle, __resetPrefetchForTests } = await import('./prefetchRoute');

beforeEach(() => {
  __resetPrefetchForTests();
  Object.values(loaders).forEach((fn) => fn.mockClear());
});
afterEach(() => {
  vi.useRealTimers();
  delete window.requestIdleCallback;
});

describe('loaderNameFor', () => {
  it.each([
    ['/student', 'StudentDashboard'],
    ['/student/', 'StudentDashboard'],
    ['/student/tests', 'StudentTests'],
    ['/student/tests/5', 'StudentTestDetail'],
    ['/student/tests/5/leaderboard', 'StudentLeaderboard'],
    ['/student/results?page=2', 'StudentResults'],
    ['/student/results/9', 'StudentResult'],
    ['/student/take/5', 'TakeTest'],
    ['/teacher', 'TeacherDashboard'],
    ['/teacher/tests/new', 'TeacherTestNew'],
    ['/teacher/tests/4?tab=settings', 'TeacherTestDetail'],
    ['/teacher/tests/4/attempts/7', 'AttemptDetail'],
    ['/teacher/banks/3', 'TeacherBankDetail'],
    ['/admin/users#x', 'AdminUsers'],
    ['/admin/tests/2', 'AdminTestDetail'],
    ['/profile', 'Profile'],
    ['/notifications', 'Notifications'],
    ['/', 'Landing'],
    ['/about', 'About'],
    ['/guide', 'Guide'],
    ['/verify', 'VerifyCertificate'],
    ['/verify/ABCDE23456', 'VerifyCertificate'],
  ])('%s -> %s', (path, name) => {
    expect(loaderNameFor(path)).toBe(name);
  });
  it.each(['/login', '/verify/a/b', '/nope', '/admin/unknown', null, undefined, 42])('%s -> null', (p) => {
    expect(loaderNameFor(p)).toBeNull();
  });
  it("har bir shablon mavjud loader'ga ishora qiladi va har bir loader kamida bitta shablonga ega", () => {
    const used = new Set(ROUTE_PATTERNS.map(([, n]) => n));
    for (const n of used) expect(loaders[n], n).toBeTypeOf('function');
    for (const n of Object.keys(loaders)) expect(used.has(n), n).toBe(true);
  });
});

describe('prefetchRoute', () => {
  it('chunkni BIR marta yuklaydi', () => {
    expect(prefetchRoute('/teacher/banks')).toBe(true);
    expect(prefetchRoute('/teacher/banks')).toBe(false);
    expect(prefetchRoute('/teacher/banks?x=1')).toBe(false);
    expect(loaders.TeacherBanks).toHaveBeenCalledTimes(1);
  });
  it("noma'lum yo'lda hech narsa qilmaydi", () => {
    expect(prefetchRoute('/login')).toBe(false);
    Object.values(loaders).forEach((fn) => expect(fn).not.toHaveBeenCalled());
  });
  it("xatoni yutadi (unhandled rejection yo'q) va keyingi urinishga ruxsat beradi", async () => {
    loaders.Profile.mockImplementationOnce(() => Promise.reject(new Error('Failed to fetch dynamically imported module')));
    expect(prefetchRoute('/profile')).toBe(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(prefetchRoute('/profile')).toBe(true);
    expect(loaders.Profile).toHaveBeenCalledTimes(2);
  });
  it('sinxron xatoni ham yutadi', () => {
    loaders.Notifications.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    expect(() => prefetchRoute('/notifications')).not.toThrow();
    expect(prefetchRoute('/notifications')).toBe(true);
  });
});

describe('prefetchRouteIdle', () => {
  it("requestIdleCallback bo'lsa shuni ishlatadi", () => {
    const ric = vi.fn((cb) => {
      cb();
      return 7;
    });
    window.requestIdleCallback = ric;
    prefetchRouteIdle('/admin/subjects');
    expect(ric).toHaveBeenCalledTimes(1);
    expect(loaders.AdminSubjects).toHaveBeenCalledTimes(1);
  });
  it("requestIdleCallback yo'q bo'lsa setTimeout zaxirasi; bekor qilish ishlaydi", () => {
    vi.useFakeTimers();
    prefetchRouteIdle('/student/results');
    expect(loaders.StudentResults).not.toHaveBeenCalled();
    vi.advanceTimersByTime(400);
    expect(loaders.StudentResults).toHaveBeenCalledTimes(1);
    const cancel = prefetchRouteIdle('/student/tests');
    cancel();
    vi.advanceTimersByTime(1000);
    expect(loaders.StudentTests).not.toHaveBeenCalled();
  });
  it("noma'lum yo'l: bo'sh bekor qilish funksiyasi", () => {
    const cancel = prefetchRouteIdle('/nope');
    expect(cancel).toBeTypeOf('function');
    expect(() => cancel()).not.toThrow();
  });
});
