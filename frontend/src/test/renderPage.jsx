import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { AuthContext } from '../context/auth-context';
import { ThemeProvider } from '../context/ThemeContext';
import { I18nProvider } from '../i18n';
import { makeUser } from './renderApp';

/**
 * Sahifani/komponentni AuthContext va router bilan, API'siz (AuthProvider'siz) renderlaydi.
 * path berilsa (masalan '/admin/tests/:id') sahifa shu marshrutda ko'rsatiladi.
 */
export function renderPage(ui, { user = makeUser('admin', { id: 1, username: 'adm' }), route = '/', path } = {}) {
  const auth = {
    user,
    loading: false,
    isAuthenticated: Boolean(user),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn().mockResolvedValue(user),
    setUser: vi.fn(),
  };
  const content = path ? (
    <Routes>
      <Route path={path} element={ui} />
    </Routes>
  ) : (
    ui
  );
  const utils = render(
    <I18nProvider>
      <MemoryRouter initialEntries={[route]}>
        <ThemeProvider>
          <AuthContext.Provider value={auth}>{content}</AuthContext.Provider>
        </ThemeProvider>
      </MemoryRouter>
    </I18nProvider>,
  );
  return { ...utils, auth };
}

/** Qo'lda hal qilinadigan promise (stale-response testlari uchun). */
export function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** axios'ga o'xshash xato (extractApiError / parseApiError tushunadi). */
export function apiError(status, data = {}, headers = {}) {
  return { isAxiosError: true, response: { status, data, headers } };
}

export const page = (results, extra = {}) => ({ count: results.length, next: null, previous: null, results, ...extra });