import { useCallback, useEffect, useMemo, useState } from 'react';
import { ThemeContext } from './theme-context';
import { THEME_KEY, applyTheme, normalizeMode, oppositeTheme, readStoredMode, writeStoredMode } from '../utils/theme';

/**
 * Tema: ikki holat (`mode` = `theme`: 'light' | 'dark'). Saqlangan tanlov bo'lmasa boshlang'ich qiymat tizim sozlamasidan (prefers-color-scheme), bir martalik;
 * foydalanuvchi almashtirsa localStorage'ga yoziladi va shu qoladi. `toggle()` — Yorug' <-> Qorong'i.
 * `isDark` — toast va boshqa JS-hisoblangan ranglar uchun. Palitra bitta (ko'k-oltin): tokenlar CSS'da `data-theme` bo'yicha.
 */
export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(readStoredMode);

  // Boshqa tabda tema o'zgarsa shu tab ham mos keladi.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === THEME_KEY || e.key === null) setTheme(readStoredMode());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const setMode = useCallback((next) => {
    const value = normalizeMode(next);
    setTheme(value);
    writeStoredMode(value);
  }, []);

  const toggle = useCallback(() => {
    const next = oppositeTheme(theme);
    setTheme(next);
    writeStoredMode(next);
  }, [theme]);

  const value = useMemo(() => ({ mode: theme, theme, isDark: theme === 'dark', setMode, toggle }), [theme, setMode, toggle]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
