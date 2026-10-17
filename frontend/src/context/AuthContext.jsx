import { useCallback, useEffect, useMemo, useState } from 'react';
import * as authApi from '../api/auth';
import { setAuthFailureHandler } from '../api/client';
import tokenStorage from '../api/tokenStorage';
import { AuthContext } from './auth-context';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // Token bor bo'lsa — avval profilni tekshirib sessiyani tiklaymiz (loading=true).
  const [loading, setLoading] = useState(() => tokenStorage.hasSession());

  // Sessiyani tiklash (sahifa yangilanganda). Muddati o'tgan access bo'lsa interceptor refresh qiladi.
  useEffect(() => {
    if (!tokenStorage.hasSession()) return undefined;
    let cancelled = false;
    authApi
      .getProfile()
      .then((profile) => {
        if (!cancelled) setUser(profile);
      })
      .catch((err) => {
        if (cancelled) return;
        // Yaroqsiz sessiya: interceptor allaqachon tozalagan; qolgan holatlarda (403) ham tozalaymiz.
        // Tarmoq/5xx xatosida tokenlar saqlanadi — keyingi yangilashda qayta uriniladi.
        const status = err?.response?.status;
        if (status === 401 || status === 403) tokenStorage.clear();
        setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Refresh muvaffaqiyatsiz bo'lsa client.js shuni chaqiradi -> user=null -> ProtectedRoute /login ga yo'naltiradi.
  useEffect(() => {
    setAuthFailureHandler(() => setUser(null));
    return () => setAuthFailureHandler(null);
  }, []);

  // Boshqa tabda logout qilinsa shu tab ham chiqadi.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === tokenStorage.keys.ACCESS_KEY && !e.newValue) setUser(null);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const login = useCallback(async (username, password) => {
    const data = await authApi.login(username, password);
    tokenStorage.setTokens({ access: data.access, refresh: data.refresh });
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback((payload) => authApi.register(payload), []);

  const logout = useCallback(async () => {
    // Avval serverda refresh tokenni bekor qilamiz (timeout 4s). Server xatosi / tarmoq uzilishi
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

  const value = useMemo(
    () => ({ user, loading, isAuthenticated: Boolean(user), login, register, logout, refreshUser, setUser }),
    [user, loading, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
