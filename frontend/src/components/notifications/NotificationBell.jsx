import { useCallback, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiBell, FiCheck, FiRefreshCw } from 'react-icons/fi';
import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../../api/notifications';
import useAsync from '../../hooks/useAsync';
import useAuth from '../../hooks/useAuth';
import useDismissable from '../../hooks/useDismissable';
import useNotifications from '../../hooks/useNotifications';
import useUnreadSync from '../../hooks/useUnreadSync';
import { extractApiError } from '../../utils/extractApiError';
import { formatRelative } from '../../utils/formatRelative';
import { prefetchRoute } from '../../utils/prefetchRoute';
import { PANEL_LIMIT, PROFILE_KINDS, badgeText, safeNotificationLink } from '../../utils/notifications';
import Skeleton from '../common/Skeleton';
import { formatDate } from '../../utils/formatDate';
import { useT } from '../../i18n';
import KindIcon from './KindIcon';
import './Notifications.css';

function PanelSkeleton() {
  const t = useT();
  return (
    <div className="notif-panel__loading" role="status" aria-busy="true">
      <span className="sr-only">{t('notifications.panel.loading')}</span>
      {[0, 1, 2].map((i) => (
        <div key={i} className="notif-skel" aria-hidden="true">
          <Skeleton width={32} height={32} radius="10px" />
          <div className="notif-skel__lines">
            <Skeleton width="70%" height={12} />
            <Skeleton width="100%" height={10} />
          </div>
        </div>
      ))}
    </div>
  );
}

function NotificationPanel({ id, onClose }) {
  const t = useT();
  const { count, version, adjust, refresh } = useNotifications();
  const { refreshUser } = useAuth();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  // Mahalliy "o'qildi" belgilari: ro'yxatni qayta so'ramasdan darhol yangilanadi.
  const [readIds, setReadIds] = useState(() => new Set());
  const [allRead, setAllRead] = useState(false);
  const [busyAll, setBusyAll] = useState(false);

  const { data, error, loading, reload } = useAsync(
    (signal) => listNotifications({ page_size: PANEL_LIMIT }, { signal }),
    `notif-panel-${version}`,
  );
  useUnreadSync(data); // ro'yxat bilan kelgan unread_count -> nishon
  const items = data?.results ?? [];
  const isUnread = (n) => !n.is_read && !allRead && !readIds.has(n.id);
  const nothingUnread = count === 0 && !items.some(isUnread);

  const openItem = async (n) => {
    const safe = safeNotificationLink(n.link);
    if (isUnread(n)) {
      setReadIds((prev) => new Set(prev).add(n.id));
      adjust(-1);
      markNotificationRead(n.id).catch((err) => {
        // Qaytarish: belgi olib tashlanadi, sanoq serverdan qayta o'qiladi.
        setReadIds((prev) => {
          const next = new Set(prev);
          next.delete(n.id);
          return next;
        });
        refresh();
        toast.error(extractApiError(err));
      });
    }
    if (!safe) return; // xavfli yoki bo'sh havola: faqat o'qilgan qilinadi, navigatsiya YO'Q
    // Rol so'rovi natijasi: avval profilni yangilaymiz (aks holda "/teacher" yangi rolsiz 403 ko'rsatardi).
    if (PROFILE_KINDS.has(n.kind)) {
      try {
        await refreshUser?.();
      } catch {
        /* ATAYIN jim: profil yangilanmasa ham havolaga o'tiladi; rol keyingi polling'da yangilanadi */
      }
    }
    onClose({ restoreFocus: safe === `${pathname}${search}` });
    navigate(safe);
  };

  const markAll = async () => {
    if (busyAll) return;
    setBusyAll(true);
    try {
      await markAllNotificationsRead();
      setAllRead(true);
      adjust(-Infinity);
      refresh();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusyAll(false);
    }
  };

  const showSkeleton = loading && !data;
  return (
    <div className="notif-panel" id={id} role="group" aria-label={t('notifications.panel.group')}>
      <div className="notif-panel__head">
        <strong>{t('notifications.title')}</strong>
        <button type="button" className="notif-link-btn" onClick={markAll} disabled={busyAll || nothingUnread}>
          <FiCheck aria-hidden="true" /> {t('notifications.panel.markAll')}
        </button>
      </div>

      {showSkeleton && <PanelSkeleton />}

      {error && !data && (
        <div className="notif-panel__state" role="alert">
          <p>{t('notifications.panel.loadFailed')}</p>
          <button type="button" className="notif-link-btn" onClick={reload}>
            <FiRefreshCw aria-hidden="true" /> {t('common.retry')}
          </button>
        </div>
      )}

      {data && items.length === 0 && (
        <div className="notif-panel__state">
          <FiBell aria-hidden="true" className="notif-panel__state-icon" />
          <p>{t('notifications.panel.empty')}</p>
        </div>
      )}

      {items.length > 0 && (
        <ul className="notif-list" aria-busy={loading || undefined}>
          {items.map((n) => {
            const unread = isUnread(n);
            return (
              <li key={n.id}>
                <button type="button" className={`notif-item ${unread ? 'is-unread' : ''}`} onClick={() => openItem(n)}>
                  <KindIcon kind={n.kind} />
                  <span className="notif-item__main">
                    <span className="notif-item__title">
                      {unread && (
                        <>
                          <span className="notif-item__dot" aria-hidden="true" />
                          <span className="sr-only">{t('notifications.panel.unreadSr')}</span>
                        </>
                      )}
                      {n.title}
                    </span>
                    {n.body && <span className="notif-item__body">{n.body}</span>}
                    <time className="notif-item__time" dateTime={n.created_at} title={formatDate(n.created_at, { withTime: true })}>
                      {formatRelative(n.created_at)}
                    </time>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="notif-panel__foot">
        <Link to="/notifications" className="notif-panel__all" onMouseEnter={() => prefetchRoute('/notifications')} onFocus={() => prefetchRoute('/notifications')} onClick={() => onClose({ restoreFocus: false })}>
          {t('notifications.panel.viewAll')}
        </Link>
      </div>
    </div>
  );
}

/**
 * Navbar qo'ng'iroqchasi: o'qilmagan soni nishoni (99+) va oxirgi 10 ta bildirishnoma paneli.
 * Disclosure naqshi (ARIA menu EMAS): `aria-expanded` + `aria-controls`; Esc yopadi va fokusni triggerga qaytaradi,
 * tashqariga bosish / Tab bilan chiqish ham yopadi.
 */
export default function NotificationBell() {
  const t = useT();
  const { count } = useNotifications();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const panelId = useId();

  const close = useCallback(() => setOpen(false), []);
  useDismissable({ open, onClose: close, containerRef: wrapRef, triggerRef });

  const handleClose = useCallback(({ restoreFocus = false } = {}) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  return (
    <div className="notif" ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className="icon-btn notif__trigger"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={t('notifications.bellAria', { count })}
      >
        <FiBell aria-hidden="true" />
        {count > 0 && (
          <span className="notif__badge" aria-hidden="true">
            {badgeText(count)}
          </span>
        )}
      </button>
      {open && <NotificationPanel id={panelId} onClose={handleClose} />}
    </div>
  );
}
