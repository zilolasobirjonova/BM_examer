import { Component, useEffect, useRef } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { FiAlertTriangle, FiHome, FiRefreshCw } from 'react-icons/fi';
import { isChunkLoadError, reloadOnceForChunkError } from '../../utils/chunkReload';
import Button from './Button';
import { translate } from '../../i18n/core';
import { useT } from '../../i18n';
import './ErrorBoundary.css';

const sameKeys = (a = [], b = []) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

/**
 * Render xatolarini ushlaydi (class kerak: React'da boshqa yo'li yo'q).
 *  - `variant="root"` (ildiz: butun ilova), `"page"` (marshrut: Navbar/Sidebar qoladi), `"exam"` (test yechish: javoblar saqlangan).
 *  - `resetKeys` o'zgarsa (masalan, `pathname`) chegara avtomatik tiklanadi.
 *  - Lazy chunk yuklanmasa (deploy'dan keyin eski chunk): "Ilova yangilangan" + BIR MARTA avtomatik reload
 *    (sessionStorage bayrog'i bilan cheksiz sikl yo'q).
 *  - Xato HAR DOIM console.error ga yoziladi; texnik tafsilot UI'da faqat dev'da.
 */
export default class ErrorBoundary extends Component {
  state = { error: null, reloading: false };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[BM] Render xatosi:', error, info?.componentStack);
    if (isChunkLoadError(error) && reloadOnceForChunkError()) this.setState({ reloading: true });
  }

  componentDidUpdate(prevProps) {
    if (this.state.error && !sameKeys(prevProps.resetKeys, this.props.resetKeys)) this.reset();
  }

  reset = () => {
    this.setState({ error: null, reloading: false });
    this.props.onReset?.();
  };

  render() {
    const { error, reloading } = this.state;
    if (!error) return this.props.children;
    return <ErrorFallback error={error} variant={this.props.variant || 'page'} reloading={reloading} onRetry={this.reset} />;
  }
}

function copyFor({ chunk, variant, reloading }) {
  if (chunk) {
    return {
      title: translate('common.boundary.updatedTitle'),
      message: reloading ? translate('common.boundary.updatedReloading') : translate('common.boundary.updatedMessage'),
    };
  }
  if (variant === 'exam') {
    return {
      title: translate('common.boundary.examTitle'),
      message: translate('common.boundary.examMessage'),
    };
  }
  return {
    title: translate('common.boundary.title'),
    message: translate('common.boundary.message'),
  };
}

function ErrorFallback({ error, variant, reloading, onRetry }) {
  const t = useT();
  const inRouter = useInRouterContext();
  const ref = useRef(null);
  const chunk = isChunkLoadError(error);
  const { title, message } = copyFor({ chunk, variant, reloading });

  // Fokus xabarga: klaviatura/ekran o'quvchi foydalanuvchisi xatodan xabardor bo'ladi.
  useEffect(() => {
    ref.current?.focus();
  }, []);

  const reloadPage = () => window.location.reload();
  const Wrapper = variant === 'page' ? 'section' : 'main';

  return (
    <Wrapper className={`error-boundary error-boundary--${variant}`}>
      <div className="error-boundary__card" role="alert" tabIndex={-1} ref={ref}>
        <span className="error-boundary__icon" aria-hidden="true">
          <FiAlertTriangle />
        </span>
        <h1 className="error-boundary__title">{title}</h1>
        <p className="error-boundary__message">{message}</p>
        <div className="error-boundary__actions">
          {(chunk || variant === 'exam') && (
            <Button variant="primary" icon={<FiRefreshCw aria-hidden="true" />} onClick={reloadPage} loading={reloading}>
              {t('common.boundary.reload')}
            </Button>
          )}
          {!chunk && (
            <Button variant={variant === 'exam' ? 'secondary' : 'primary'} icon={<FiRefreshCw aria-hidden="true" />} onClick={onRetry}>
              {t('common.retry')}
            </Button>
          )}
          {variant !== 'exam' &&
            (inRouter ? (
              <Link to="/" className="btn btn--secondary btn--md">
                <FiHome aria-hidden="true" />
                <span className="btn__label">{t('common.home')}</span>
              </Link>
            ) : (
              <a href="/" className="btn btn--secondary btn--md">
                <FiHome aria-hidden="true" />
                <span className="btn__label">{t('common.home')}</span>
              </a>
            ))}
        </div>
        {import.meta.env.DEV && (
          <details className="error-boundary__details">
            <summary>{t('common.boundary.details')}</summary>
            <pre>{String(error?.stack || error?.message || error)}</pre>
          </details>
        )}
      </div>
    </Wrapper>
  );
}
