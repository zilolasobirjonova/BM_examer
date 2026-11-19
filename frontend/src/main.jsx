import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/inter/wght.css'; // self-host (Google Fonts yo'q: CSP, maxfiylik, oflayn sinfxona)
import App from './App';
import ErrorBoundary from './components/common/ErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import './styles/index.css';
import './styles/pages.css';
import './components/common/Decor.css';
import { installGlobalErrorHandlers } from './utils/globalErrors';
import { wakeServer } from './utils/wakeServer';
import { I18nProvider, initI18n } from './i18n';

installGlobalErrorHandlers();
wakeServer(); // uxlab yotgan (bepul hosting) serverni oldindan uyg'otadi

// Til paketi (uz/ru/en chunk) render'dan OLDIN yuklanadi: birinchi paintda kalit nomlari yoki boshqa til miltillamaydi.
initI18n()
  .catch(() => undefined) // chunk yuklanmasa ham ilova ochiladi (kalit nomlari ko'rinadi; ErrorBoundary/chunk reload mantiqi ishlaydi)
  .then(() => {
    createRoot(document.getElementById('root')).render(
      <StrictMode>
        <I18nProvider>
          <ErrorBoundary variant="root">
            <BrowserRouter>
              <ThemeProvider>
                <AuthProvider>
                  <App />
                </AuthProvider>
              </ThemeProvider>
            </BrowserRouter>
          </ErrorBoundary>
        </I18nProvider>
      </StrictMode>,
    );
  });
