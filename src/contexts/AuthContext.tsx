import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import { BOOTSTRAP_ADMIN_EMAIL } from '../lib/defaults';
import { logAuditEvent } from '../services/firestoreService';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAuthorizedAdmin: boolean;
  authError: string | null;
  clearAuthError: () => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AdminCheckResult {
  allowed: boolean;
  reason?: string;
}

const GENERIC_DENIED_MESSAGE =
  'Akses ditolak. Hanya akun Google Admin Pusat yang terotorisasi yang dapat mengakses sistem ini.';

async function checkAdminAuthorization(user: User): Promise<AdminCheckResult> {
  // Verify sign-in provider claim strictly matches Google Sign-In
  let signInProvider: string | null = null;
  try {
    const tokenResult = await user.getIdTokenResult();
    signInProvider = tokenResult.signInProvider || null;
  } catch {
    return {
      allowed: false,
      reason: 'Gagal memverifikasi sesi autentikasi. Silakan coba masuk kembali.',
    };
  }

  if (signInProvider !== 'google.com') {
    return {
      allowed: false,
      reason: 'Metode masuk tidak diizinkan. Gunakan Google Sign-In Admin Pusat.',
    };
  }

  const email = (user.email || '').trim().toLowerCase();
  if (email !== BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    return {
      allowed: false,
      reason: GENERIC_DENIED_MESSAGE,
    };
  }

  if (!user.emailVerified) {
    return {
      allowed: false,
      reason: 'Email akun Google belum terverifikasi. Verifikasi email Anda terlebih dahulu.',
    };
  }

  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    if (!adminSnap.exists()) {
      return {
        allowed: false,
        reason: GENERIC_DENIED_MESSAGE,
      };
    }

    const data = adminSnap.data() as Record<string, unknown>;
    const validActive = data.active === true;
    const validRole = data.role === 'super_admin';
    const validUid = data.uid === user.uid;
    const validEmail =
      typeof data.email === 'string' &&
      data.email.trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

    if (validActive && validRole && validUid && validEmail) {
      return { allowed: true };
    }

    return {
      allowed: false,
      reason: 'Otorisasi akun Admin Pusat tidak aktif atau tidak sesuai. Akses ditolak.',
    };
  } catch {
    return {
      allowed: false,
      reason: 'Gagal memverifikasi otorisasi akun. Akses ditolak.',
    };
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        setUser(null);
        setIsAuthorizedAdmin(false);
        setAuthReady(true);
        return;
      }

      const check = await checkAdminAuthorization(nextUser);
      if (!check.allowed) {
        setAuthError(check.reason || GENERIC_DENIED_MESSAGE);
        setIsAuthorizedAdmin(false);
        setUser(null);
        setAuthReady(true);
        await firebaseSignOut(auth);
        return;
      }

      setAuthError(null);
      setUser(nextUser);
      setIsAuthorizedAdmin(true);
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, []);

  const loginWithGoogle = async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const check = await checkAdminAuthorization(cred.user);
      if (!check.allowed) {
        await firebaseSignOut(auth);
        throw new Error(check.reason || GENERIC_DENIED_MESSAGE);
      }
      void logAuditEvent({
        action: 'ADMIN_LOGIN',
        targetType: 'admin',
        targetId: cred.user.uid,
        description: 'Login Admin Pusat via Google Sign-In.',
      });
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        throw new Error('Jendela login Google diblokir oleh browser. Izinkan pop-up lalu coba kembali.');
      }
      if (code === 'auth/too-many-requests') {
        throw new Error('Terlalu banyak percobaan login. Silakan tunggu beberapa saat.');
      }
      throw err instanceof Error ? err : new Error('Login Google gagal.');
    }
  };

  const logout = async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAuthorizedAdmin,
        authError,
        clearAuthError: () => setAuthError(null),
        loginWithGoogle,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  return ctx;
}
