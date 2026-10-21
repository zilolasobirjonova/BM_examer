import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as authApi from '../api/auth';
import { setAuthFailureHandler, setPasswordChangeHandler } from '../api/client';
import tokenStorage from '../api/tokenStorage';
import { AuthContext, BOOT_ERROR_MESSAGE, BOOT_RETRY_DELAYS } from './auth-context';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Vaqtincha xato: javob yo'q (tarmoq/timeout) yoki 5xx. 401/403/4xx — sessiya yaroqsiz yoki boshqa muammo.
function isTransient(err) {
  if (err?.code === 'ERR_CANCELED') return false;
  const status = err?.response?.status;
  return !status || status >= 500;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // Token bor bo'lsa — avval profilni tekshirib sessiyani tiklaymiz (loading=true).
  const [loading, setLoading] = useState(() => tokenStorage.hasSession());
  const [bootError, setBootError] = useState(null);
  // Eng oxirgi profil so'rovi identifikatori: eskirgan javob (yoki logout'dan keyingi) natijani bosmaydi.
  const reqRef = useRef(0);

  // Profilni yuklash. `retries` — tarmoq/5xx da necha marta qayta urinish. Faqat ENG OXIRGI so'rov holatni yangilaydi.
  const loadProfile = useCallback(async ({ retries = 0, boot = false } = {}) => {
    const id = ++reqRef.current;
    const stale = () => reqRef.current !== id;
    let attempt = 0;
    for (;;) {
      try {
        const profile = await authApi.getProfile();
        if (stale()) return;
        setUser(profile);
        setBootError(null);
        break;
      } catch (err) {
        if (stale()) return;
        if (isTransient(err)) {
          if (attempt < retries) {
            await sleep(BOOT_RETRY_DELAYS[Math.min(attempt, BOOT_RETRY_DELAYS.length - 1)]);
            attempt += 1;
            if (stale()) return;
            continue;
          }
          // Tokenlar saqlanadi; foydalanuvchi login sahifasiga tushmaydi.
          if (boot) {
            setUser(null);
            setBootError(BOOT_ERROR_MESSAGE);
          }
          break;
        }
        // Yaroqsiz sessiya: interceptor allaqachon tozalagan; qolgan holatlarda (403) ham tozalaymiz.
        const status = err?.response?.status;
        if (status === 401 || status === 403) tokenStorage.clear();
        setUser(null);
        break;
      }
    }
    if (!stale()) setLoading(false);
  }, []);

  // Sessiyani tiklash (sahifa yangilanganda). Muddati o'tgan access bo'lsa interceptor refresh qiladi.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loadProfile async: setState faqat tarmoq javobidan KEYIN chaqiriladi
    if (tokenStorage.hasSession()) loadProfile({ retries: BOOT_RETRY_DELAYS.length, boot: true });
    return () => {
      reqRef.current += 1; // unmount: kutayotgan so'rov natijasi e'tiborsiz
    };
  }, [loadProfile]);

  const retryBoot = useCallback(() => {
    if (!tokenStorage.hasSession()) {
      setBootError(null);
      setLoading(false);
      return Promise.resolve();
    }
    setLoading(true);
    setBootError(null);
    return loadProfile({ retries: BOOT_RETRY_DELAYS.length, boot: true });
  }, [loadProfile]);

  // Refresh muvaffaqiyatsiz bo'lsa client.js shuni chaqiradi -> user=null -> ProtectedRoute /login ga yo'naltiradi.
  useEffect(() => {
    setAuthFailureHandler(() => {
      reqRef.current += 1;
      setUser(null);
    });
    return () => setAuthFailureHandler(null);
  }, []);

  // Backend 403 password_change_required bersa (interceptor): bayroqni o'rnatamiz -> ProtectedRoute /change-password ga yo'naltiradi.
  // Allaqachon true bo'lsa (yoki user yo'q) holat O'ZGARMAYDI: ortiqcha render/toast yo'q.
  useEffect(() => {
    setPasswordChangeHandler(() => setUser((u) => (u && !u.must_change_password ? { ...u, must_change_password: true } : u)));
    return () => setPasswordChangeHandler(null);
  }, []);

  // Boshqa tab tokenlarni o'zgartirsa (login / logout / refresh rotation / boshqa akkaunt / storage.clear()):
  // xotira zaxirasini yangilaymiz va foydalanuvchini qayta yuklaymiz. Token yo'q bo'lsa — chiqamiz.
  useEffect(() => {
    const { ACCESS_KEY, REFRESH_KEY } = tokenStorage.keys;
    const onStorage = (e) => {
      if (e.key !== null && e.key !== ACCESS_KEY && e.key !== REFRESH_KEY) return;
      tokenStorage.syncFromStorage();
      if (!tokenStorage.hasSession()) {
        tokenStorage.bumpEpoch(); // yo'ldagi refresh sessiyani tiriltirmasin
        reqRef.current += 1;
        setUser(null);
        setBootError(null);
        setLoading(false);
        return;
      }
      loadProfile();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [loadProfile]);

  const login = useCallback(async (username, password) => {
    const data = await authApi.login(username, password);
    reqRef.current += 1; // yo'ldagi eski profil so'rovi yangi foydalanuvchini bosmasin
    tokenStorage.setTokens({ access: data.access, refresh: data.refresh });
    setUser(data.user);
    setBootError(null);
    return data.user;
  }, []);

  const register = useCallback((payload) => authApi.register(payload), []);

  const logout = useCallback(async () => {
    // Avval epoch'ni oshiramiz: logout davomida tugagan refresh yangi tokenlarni yozmaydi (zombi sessiya yo'q).
    tokenStorage.bumpEpoch();
    reqRef.current += 1;
    // Serverda refresh tokenni bekor qilamiz (timeout 4s). Server xatosi / tarmoq uzilishi
    // e'tiborga olinmaydi: foydalanuvchi har holda mijoz tomonda chiqadi.
    const refresh = tokenStorage.getRefresh();
    if (refresh) {
      try {
        await authApi.logout(refresh);
      } catch {
        /* ignore */
      }
    }
    tokenStorage.clear();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const profile = await authApi.getProfile();
    setUser(profile);
    return profile;
  }, []);

  // Parol muvaffaqiyatli almashtirilgach (tokenlar changePassword() da saqlangan) bayroq tushiriladi.
  const clearPasswordChangeRequired = useCallback(() => {
    reqRef.current += 1; // yo'ldagi eski profil so'rovi (bayroq=true) yangi holatni bosmasin
    setUser((u) => (u && u.must_change_password ? { ...u, must_change_password: false } : u));
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      bootError,
      retryBoot,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      refreshUser,
      setUser,
      mustChangePassword: Boolean(user?.must_change_password),
      clearPasswordChangeRequired,
    }),
    [user, loading, bootError, retryBoot, login, register, logout, refreshUser, clearPasswordChangeRequired],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
