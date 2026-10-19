import { Component, useEffect, useRef } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { FiAlertTriangle, FiHome, FiRefreshCw } from 'react-icons/fi';
import { isChunkLoadError, reloadOnceForChunkError } from '../../utils/chunkReload';
import Button from './Button';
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
      title: 'Ilova yangilangan',
      message: reloading
        ? 'Ilovaning yangi versiyasi chiqdi. Sahifa yangilanmoqda…'
        : 'Ilovaning yangi versiyasi chiqdi. Davom etish uchun sahifani yangilang.',
    };
  }
  if (variant === 'exam') {
    return {
      title: 'Kutilmagan xato',
      message:
        "Javoblaringiz saqlangan. Sahifani yangilang — test qolgan vaqt va javoblaringiz bilan davom ettiriladi (vaqt ketaveradi, shuning uchun shoshiling).",
    };
  }
  return {
    title: "Nimadir noto'g'ri ketdi",
    message: "Sahifani ko'rsatishda kutilmagan xato yuz berdi. Qayta urinib ko'ring yoki bosh sahifaga o'ting.",
  };
}

function ErrorFallback({ error, variant, reloading, onRetry }) {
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
              Sahifani yangilash
            </Button>
          )}
          {!chunk && (
            <Button variant={variant === 'exam' ? 'secondary' : 'primary'} icon={<FiRefreshCw aria-hidden="true" />} onClick={onRetry}>
              Qayta urinish
            </Button>
          )}
          {variant !== 'exam' &&
            (inRouter ? (
              <Link to="/" className="btn btn--secondary btn--md">
                <FiHome aria-hidden="true" />
                <span className="btn__label">Bosh sahifa</span>
              </Link>
            ) : (
              <a href="/" className="btn btn--secondary btn--md">
                <FiHome aria-hidden="true" />
                <span className="btn__label">Bosh sahifa</span>
              </a>
            ))}
        </div>
        {import.meta.env.DEV && (
          <details className="error-boundary__details">
            <summary>Texnik tafsilot (faqat dev)</summary>
            <pre>{String(error?.stack || error?.message || error)}</pre>
          </details>
        )}
      </div>
    </Wrapper>
  );
}
