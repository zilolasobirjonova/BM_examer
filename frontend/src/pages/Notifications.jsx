import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiBell, FiCheck, FiTrash2 } from 'react-icons/fi';
import { deleteNotification, listNotifications, markAllNotificationsRead, markNotificationRead } from '../api/notifications';
import { Badge, Button, EmptyState, ErrorState, PageHeader, Pagination, Skeleton } from '../components/common';
import KindIcon from '../components/notifications/KindIcon';
import useAsync from '../hooks/useAsync';
import useAuth from '../hooks/useAuth';
import useDocumentTitle from '../hooks/useDocumentTitle';
import useNotifications from '../hooks/useNotifications';
import useUnreadSync from '../hooks/useUnreadSync';
import useUrlFilters from '../hooks/useUrlFilters';
import { extractApiError } from '../utils/extractApiError';
import { formatDate } from '../utils/formatDate';
import { formatRelative } from '../utils/formatRelative';
import { PROFILE_KINDS, linkLabel, safeNotificationLink } from '../utils/notifications';
import { useI18n } from '../i18n';
import './admin/Admin.css';
import '../components/notifications/Notifications.css';

const DEFAULT_FILTERS = { filter: 'all', page: 1, pageSize: 20 };
const PAGE_SIZES = [10, 20, 50];

export default function Notifications() {
  const { t } = useI18n();
  useDocumentTitle(t('notifications.title'));
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const { count, version, adjust, refresh } = useNotifications();
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);
  const filter = filters.filter === 'unread' ? 'unread' : 'all';
  const { page } = filters;
  const pageSize = PAGE_SIZES.includes(filters.pageSize) ? filters.pageSize : DEFAULT_FILTERS.pageSize;

  const { data, error, loading, reload } = useAsync(
    (signal) => listNotifications({ page, page_size: pageSize, is_read: filter === 'unread' ? 'false' : '' }, { signal }),
    `notifications-${filter}-${page}-${pageSize}-${version}`,
  );
  useUnreadSync(data); // ro'yxat bilan kelgan unread_count -> nishon (reload'dan keyin alohida sanoq so'rovi shart emas)
  const [busy, setBusy] = useState(() => new Set());
  const [busyAll, setBusyAll] = useState(false);
  const wrapRef = useRef(null);
  const focusAfterLoad = useRef(false);
  const items = data?.results ?? [];

  // O'chirishdan keyin fokus yo'qolmasin (o'chirilgan element DOM'dan ketadi).
  useEffect(() => {
    if (focusAfterLoad.current && !loading) {
      focusAfterLoad.current = false;
      wrapRef.current?.focus();
    }
  }, [data, loading]);

  const withBusy = async (id, fn) => {
    if (busy.has(id)) return;
    setBusy((s) => new Set(s).add(id));
    try {
      await fn();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
    }
  };

  const markRead = (n) =>
    withBusy(n.id, async () => {
      await markNotificationRead(n.id);
      adjust(-1);
      reload();
    });

  const remove = (n) =>
    withBusy(n.id, async () => {
      await deleteNotification(n.id);
      if (!n.is_read) adjust(-1);
      focusAfterLoad.current = true;
      toast.success(t('notifications.page.deleted'));
      // Oxirgi sahifadagi yagona yozuv o'chirilsa oldingi sahifaga o'tamiz.
      if (items.length === 1 && page > 1) update({ page: page - 1 });
      else reload();
    });

  const markAll = async () => {
    if (busyAll) return;
    setBusyAll(true);
    try {
      await markAllNotificationsRead();
      adjust(-Infinity);
      reload();
      toast.success(t('notifications.page.allMarked'));
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusyAll(false);
    }
  };

  // Havola bosilganda: o'qilgan qilinadi (kutilmaydi). Rol so'rovi natijasida profil avval yangilanadi (aks holda yangi rol
  // sahifasi eski rol bilan 403 berardi).
  const onLinkClick = (e, n, safe) => {
    if (!n.is_read) {
      markNotificationRead(n.id).then(
        () => {
          adjust(-1);
          refresh();
        },
        // ATAYIN jim: bildirishnoma baribir ochilmoqda; "o'qildi" belgisi yozilmasa u o'qilmagan qoladi va
        // keyingi polling/ro'yxat yangilashda ko'rinadi. Foydalanuvchini toast bilan bezovta qilmaymiz.
        () => {},
      );
    }
    if (PROFILE_KINDS.has(n.kind) && !e.defaultPrevented && !(e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1)) {
      e.preventDefault();
      Promise.resolve(refreshUser?.())
        .catch(() => {}) // ATAYIN jim: profil yangilanmasa ham havolaga o'tiladi; rol keyingi polling'da yangilanadi
        .finally(() => navigate(safe));
    }
  };

  const header = (
    <PageHeader
      title={t('notifications.title')}
      description={t('notifications.page.description')}
      actions={
        <Button variant="secondary" icon={<FiCheck aria-hidden="true" />} onClick={markAll} loading={busyAll} disabled={count === 0}>
          {t('notifications.panel.markAll')}
        </Button>
      }
    />
  );

  if (error && !data) {
    const outOfRange = error.status === 404 && page > 1;
    return (
      <div className="admin-page notif-page">
        {header}
        <ErrorState
          title={outOfRange ? t('notifications.page.outOfRangeTitle') : t('notifications.page.loadFailedTitle')}
          message={outOfRange ? t('notifications.page.outOfRangeMessage') : error.message}
          onRetry={outOfRange ? () => update({ page: 1 }) : reload}
          retryLabel={outOfRange ? t('notifications.page.backToFirst') : t('common.retry')}
        />
      </div>
    );
  }

  return (
    <div className="admin-page notif-page">
      {header}

      <div className="notif-page__tools">
        <div className="notif-page__filters" role="group" aria-label={t('notifications.page.filter')}>
          <Button variant="secondary" size="sm" aria-pressed={filter === 'all'} onClick={() => update({ filter: 'all' })}>
            {t('notifications.page.all')}
          </Button>
          <Button variant="secondary" size="sm" aria-pressed={filter === 'unread'} onClick={() => update({ filter: 'unread' })}>
            {count > 0 ? t('notifications.page.unreadCount', { count }) : t('notifications.page.unread')}
          </Button>
        </div>
      </div>

      <div ref={wrapRef} tabIndex={-1} className="notif-page__wrap" aria-busy={loading || undefined}>
        <p className="sr-only" role="status">
          {data ? t('notifications.page.count', { count: data.count }) : ''}
        </p>

        {!data && (
          <div role="status" aria-busy="true">
            <span className="sr-only">{t('notifications.panel.loading')}</span>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} height={84} radius="14px" style={{ marginBottom: 10 }} />
            ))}
          </div>
        )}

        {data && items.length === 0 && (
          <EmptyState
            icon={<FiBell />}
            title={filter === 'unread' ? t('notifications.page.emptyUnreadTitle') : t('notifications.page.emptyTitle')}
            description={filter === 'unread' ? t('notifications.page.emptyUnreadDesc') : t('notifications.page.emptyDesc')}
            action={
              filter === 'unread' ? (
                <Button variant="secondary" size="sm" onClick={() => update({ filter: 'all' })}>
                  {t('notifications.page.showAll')}
                </Button>
              ) : null
            }
          />
        )}

        {items.length > 0 && (
          <ul className="notif-rows" aria-label={t('notifications.page.list')}>
            {items.map((n) => {
              const unread = !n.is_read;
              const safe = safeNotificationLink(n.link);
              const rowBusy = busy.has(n.id);
              return (
                <li key={n.id} className={`notif-row ${unread ? 'is-unread' : ''}`} aria-busy={rowBusy || undefined}>
                  <KindIcon kind={n.kind} />
                  <div className="notif-row__main">
                    <p className="notif-row__title">
                      <span>{n.title}</span>
                      {unread && <Badge variant="primary">{t('notifications.page.unreadBadge')}</Badge>}
                    </p>
                    {n.body && <p className="notif-row__body">{n.body}</p>}
                    <time className="notif-row__time" dateTime={n.created_at} title={formatDate(n.created_at, { withTime: true })}>
                      {formatRelative(n.created_at)}
                    </time>
                    <div className="notif-row__actions">
                      {safe && (
                        <Link
                          to={safe}
                          className="btn btn--secondary btn--sm"
                          onClick={(e) => onLinkClick(e, n, safe)}
                          aria-label={t('notifications.page.linkAria', { label: linkLabel(n.kind), title: n.title })}
                        >
                          <span className="btn__label">{linkLabel(n.kind)}</span>
                        </Link>
                      )}
                      {unread && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<FiCheck aria-hidden="true" />}
                          onClick={() => markRead(n)}
                          disabled={rowBusy}
                          aria-label={t('notifications.page.markReadAria', { title: n.title })}
                        >
                          {t('notifications.page.markRead')}
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<FiTrash2 aria-hidden="true" />}
                        onClick={() => remove(n)}
                        disabled={rowBusy}
                        aria-label={t('notifications.page.removeAria', { title: n.title })}
                      >
                        {t('notifications.page.remove')}
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {data && (
          <Pagination
            page={page}
            pageSize={pageSize}
            count={data.count}
            onPageChange={(p) => update({ page: p })}
            onPageSizeChange={(n) => update({ pageSize: n })}
            pageSizeOptions={PAGE_SIZES}
            disabled={loading}
            label={t('notifications.page.pagination')}
          />
        )}
      </div>
    </div>
  );
}
