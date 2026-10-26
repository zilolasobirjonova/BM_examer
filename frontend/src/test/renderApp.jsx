import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { AuthProvider } from '../context/AuthContext';
import { ThemeProvider } from '../context/ThemeContext';
import { I18nProvider } from '../i18n';

export function renderApp(initialPath = '/') {
  return render(
    <I18nProvider>
      <MemoryRouter initialEntries={[initialPath]}>
        <ThemeProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ThemeProvider>
      </MemoryRouter>
    </I18nProvider>,
  );
}

export const makeUser = (role, extra = {}) => ({
  id: 1,
  username: `${role}1`,
  email: '',
  first_name: '',
  last_name: '',
  role,
  phone: '',
  avatar: null,
  created_at: '2026-01-01T10:00:00Z',
  ...extra,
});
