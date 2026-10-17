import { useContext } from 'react';
import { AuthContext } from '../context/auth-context';

export default function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth faqat <AuthProvider> ichida ishlatiladi');
  return ctx;
}
