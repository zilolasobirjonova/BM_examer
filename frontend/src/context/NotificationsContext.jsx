import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiBell } from 'react-icons/fi';
import { getUnreadCount, listNotifications } from '../api/notifications';
import useAuth from '../hooks/useAuth';
import { PANEL_LIMIT, PROFILE_KINDS, isExamPath } from '../utils/notifications';
import { ROLE_HOME, ROLE_LABELS, roleHome } from '../utils/roles';
import { translate } from '../i18n/core';
import { EVENT_MIN_GAP_MS, NotificationsContext, POLL_INTERVAL_MS, backoffDelay } from './notifications-context';

/**
 * O'qilmagan bildirishnomalar sanog'i (polling) + rol o'zgarishini kuzatish.
 *
 * Polling qoidalari:
 *  - FAQAT kirgan foydalanuvchi uchun (user null -> hech narsa) va imtihon sahifasida (`/student/take/*`) emas;
 *  - bir vaqtda bitta so'rov va bitta taymer (effect cleanup hammasini tozalaydi);
 *  - har 60 s, FAQAT tab ko'rinib turganda (`visibilitychange`: fon tabda taymer to'xtaydi); ko'rinishga qaytganda,
 *    window focus'da va internet qaytganda darhol yangilanadi;
 *  - xatoda eksponensial backoff 30 -> 60 -> 120 -> 240 -> 300 s; xato jim (toast yo'q); 401 da to'xtaydi
 *    (client.js interceptor refresh'ni boshqaradi, muvaffaqiyatsiz bo'lsa user=null bo'ladi);
 *  - sanoq OLDINGISIDAN oshsa: kichik toast va `version` oshadi (ochiq panel ro'yxatni yangilaydi). Birinchi yuklash
 *    toast bermaydi (foydalanuvchi hozirgina kirdi — nishon yetarli).
 *
 * `unread_count`: ro'yxat so'rovi (panel / sahifa) javobida o'qilmaganlar jami ham keladi — `sync()` uni nishonga qo'yadi
 * (alohida unread-count so'rovi shart emas; polling esa faqat arzon unread-count endpointini chaqiradi).
 *
 * Rol yangilanishi: sanoq oshganda o'qilmagan bildirishnomalar ichida `teacher_request_*` bo'lsa profil qayta yuklanadi
 * (`refreshUser`); rol o'zgarsa (student -> teacher) foydalanuvchi eski rolning sahifasida bo'lsa yangi bosh sahifaga
 * yo'naltiriladi, aks holda (/profile, /notifications) joyida qoladi — ikkala holatda ham toast.
 */
export function NotificationsProvider({ children }) {
  const { user, refreshUser } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const userId = user?.id ?? null;
  const exam = isExamPath(pathname);
  // must_change_password: backend har qanday endpointni 403 qiladi — parol almashtirilguncha polling kerak emas.
  const enabled = userId !== null && !exam && !user?.must_change_password;

  const [state, setState] = useState({ userId: null, value: 0 });
  const [version, setVersion] = useState(0);
  const prevCount = useRef(null); // null = hali o'lchanmagan
  const pollRef = useRef(null);
  const handledProfileIds = useRef(new Set());
  const latest = useRef({});
  useEffect(() => {
    latest.current = { refreshUser, navigate, pathname };
  });

  const count = state.userId === userId ? state.value : 0;

  // Foydalanuvchi almashganda (logout / boshqa akkaunt) holat nollanadi.
  useEffect(() => {
    prevCount.current = null;
    handledProfileIds.current = new Set();
  }, [userId]);

  useEffect(() => {
    if (!enabled) {
      pollRef.current = null;
      return undefined;
    }
    let stopped = false;
    let timer = null;
    let failures = 0;
    let inflight = null;
    let lastStart = -Infinity;
    const controller = new AbortController();

    const profileCheck = async () => {
      try {
        const data = await listNotifications({ is_read: 'false', page_size: PANEL_LIMIT }, { signal: controller.signal });
        const fresh = (data?.results || []).filter((n) => PROFILE_KINDS.has(n.kind) && !handledProfileIds.current.has(n.id));
        if (stopped || fresh.length === 0) return;
        fresh.forEach((n) => handledProfileIds.current.add(n.id));
        await latest.current.refreshUser?.();
      } catch {
        /* jim: profil keyingi sanoq oshishida yoki qo'lda bosilganda yangilanadi */
      }
    };

    const apply = (next) => {
      setState({ userId, value: next });
      const prev = prevCount.current;
      prevCount.current = next;
      if (prev !== null && next > prev) {
        toast(translate('notifications.toast.new'), { id: 'new-notification', icon: <FiBell aria-hidden="true" />, duration: 4000 });
        setVersion((v) => v + 1);
        profileCheck();
      }
    };

    const schedule = (ms) => {
      clearTimeout(timer);
      timer = null;
      if (stopped || document.visibilityState === 'hidden') return;
      timer = setTimeout(() => poll(), ms);
    };

    const poll = ({ eventDriven = false } = {}) => {
      if (stopped) return Promise.resolve();
      if (inflight) return inflight;
      if (eventDriven && Date.now() - lastStart < EVENT_MIN_GAP_MS) return Promise.resolve();
      // Internet yo'q: so'rov yubormaymiz (jim); `online` hodisasi darhol yangilaydi.
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        schedule(failures ? backoffDelay(failures) : POLL_INTERVAL_MS);
        return Promise.resolve();
      }
      clearTimeout(timer);
      timer = null;
      lastStart = Date.now();
      inflight = (async () => {
        try {
          const data = await getUnreadCount({ signal: controller.signal });
          if (stopped) return;
          failures = 0;
          apply(Math.max(0, Number(data?.count) || 0));
        } catch (err) {
          if (stopped || err?.code === 'ERR_CANCELED') return;
          if (err?.response?.status === 401) {
            stopped = true; // sessiya tugagan: interceptor user=null qiladi
            return;
          }
          failures += 1;
        }
      })().finally(() => {
        inflight = null;
        schedule(failures ? backoffDelay(failures) : POLL_INTERVAL_MS);
      });
      return inflight;
    };
    pollRef.current = poll;

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        clearTimeout(timer);
        timer = null;
      } else {
        poll({ eventDriven: true });
      }
    };
    const onFocus = () => {
      if (document.visibilityState !== 'hidden') poll({ eventDriven: true });
    };
    const onOnline = () => {
      failures = 0;
      poll({ eventDriven: true });
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    if (document.visibilityState !== 'hidden') poll();

    return () => {
      stopped = true;
      clearTimeout(timer);
      controller.abort();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      if (pollRef.current === poll) pollRef.current = null;
    };
  }, [enabled, userId]);

  const refresh = useCallback(() => pollRef.current?.() ?? Promise.resolve(), []);
  const adjust = useCallback(
    (delta) => {
      setState((s) => {
        const base = s.userId === userId ? s.value : 0;
        const value = Math.max(0, base + delta);
        if (prevCount.current !== null) prevCount.current = value;
        return { userId, value };
      });
    },
    [userId],
  );

  // Ro'yxat javobi (`GET /notifications/` -> `unread_count`) ko'rsatgan serverdagi haqiqiy sonni nishonga qo'yadi.
  // Polling'dan farqi: toast ham, `version` ham yo'q (foydalanuvchi ro'yxatni allaqachon ko'rib turibdi); keyingi polling
  // "oshdi" deb bu sonni yangi bildirishnoma sanamasligi uchun `prevCount` ham yangilanadi.
  const sync = useCallback(
    (serverCount) => {
      const next = Math.max(0, Number(serverCount) || 0);
      if (prevCount.current !== null) prevCount.current = next;
      setState((s) => (s.userId === userId && s.value === next ? s : { userId, value: next }));
    },
    [userId],
  );

  // ---- rol o'zgarishi (student -> teacher va h.k.)
  const roleRef = useRef(null);
  useEffect(() => {
    if (!user) {
      roleRef.current = null;
      return;
    }
    const prev = roleRef.current;
    roleRef.current = { id: user.id, role: user.role };
    if (!prev || prev.id !== user.id || prev.role === user.role) return;
    const { navigate: go, pathname: here } = latest.current;
    const oldHome = ROLE_HOME[prev.role];
    const underOld = oldHome && (here === oldHome || here.startsWith(`${oldHome}/`));
    const label = ROLE_LABELS[user.role] || user.role;
    if (underOld && !isExamPath(here)) {
      go(roleHome(user.role), { replace: true });
      toast.success(translate('notifications.toast.roleChangedHome', { label }), { id: 'role-changed', duration: 6000 });
    } else {
      toast.success(translate('notifications.toast.roleChanged', { label }), { id: 'role-changed', duration: 6000 });
    }
  }, [user]);

  const value = useMemo(() => ({ count, version, enabled, refresh, adjust, sync }), [count, version, enabled, refresh, adjust, sync]);
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}
