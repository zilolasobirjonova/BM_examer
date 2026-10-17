import { useContext } from 'react';
import { ThemeContext } from '../context/theme-context';

export default function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme faqat <ThemeProvider> ichida ishlatiladi');
  return ctx;
}
