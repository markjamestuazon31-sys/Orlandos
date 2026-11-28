import { createContext, useContext } from 'react';
import type { User } from 'firebase/auth';

// The admin account (Firebase Authentication > Users > User UID).
// This only decides which screens are shown. Real protection comes from the
// Firebase Realtime Database rules (see database.rules.json).
export const ADMIN_EMAIL = 'admin@orlandos.com';
export const ADMIN_UID = 'IRw1o7NfaWYYcYHk548BXvEUChq1';

export interface AuthState {
  user: User | null;
  loading: boolean;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
