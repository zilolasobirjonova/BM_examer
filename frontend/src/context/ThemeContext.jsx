import { useCallback, useEffect, useMemo, useState } from 'react';
import { ThemeContext } from './theme-context';
import {
  DARK_QUERY,
  THEME_KEY,
  applyTheme,
  normalizeMode,
  readStoredMode,
  resolveTheme,
  systemPrefersDark,
  writeStoredMode,
} from '../utils/theme';

/**
 * Tema: uch holat (`mode`: auto | light | dark), default 'dark' (saqlangan tanlov yo'q bo'lsa); 'auto' — foydalanuvchi tanlasa tizim prefers-color-scheme (o'zgarishi jonli kuzatiladi).
 * `theme` — haqiqiy ko'rinish ('light' | 'dark'), `isDark` — toast va boshqa JS-hisoblangan ranglar uchun.
 * Rang palitrasi bitta (ko'k-oltin): tokenlar CSS'da `data-theme` bo'yicha (styles/index.css), grafiklar CSS o'zgaruvchilar orqali — JS'da qayta hisoblash shart emas.
 */
export function ThemeProvider({ children }) {
  const [mode, setModeState] = useState(readStoredMode);
  const [systemDark, setSystemDark] = useState(systemPrefersDark);

  // Tizim sozlamasini kuzatish (faqat 'auto' da kerak, lekin arzon — doim tinglaymiz va holat tayyor turadi).
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    let mql;
    try {
      mql = window.matchMedia(DARK_QUERY);
    } catch {
      return undefined;
    }
    const onChange = (e) => setSystemDark(!!e.matches);
    if (mql.addEventListener) {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    mql.addListener?.(onChange); // eski Safari
    return () => mql.removeListener?.(onChange);
  }, []);

  // Boshqa tabda tema o'zgarsa shu tab ham mos keladi.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === THEME_KEY || e.key === null) setModeState(readStoredMode());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const theme = resolveTheme(mode, systemDark);

  useEffect(() => {
    applyTheme(mode, theme);
  }, [mode, theme]);

  const setMode = useCallback((next) => {
    const value = normalizeMode(next);
    setModeState(value);
    writeStoredMode(value);
  }, []);

  const value = useMemo(
    () => ({ mode, theme, isDark: theme === 'dark', setMode }),
    [mode, theme, setMode],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
