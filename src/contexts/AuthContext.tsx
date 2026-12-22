import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, googleProvider, testFirestoreConnection } from '../lib/firebase';
import { BOOTSTRAP_ADMIN_EMAIL } from '../lib/defaults';
import { logAuditEvent } from '../services/firestoreService';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAuthorizedAdmin: boolean;
  authError: string | null;
  clearAuthError: () => void;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  sendResetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function checkAdminAuthorization(user: User): Promise<boolean> {
  if (
    user.emailVerified &&
    user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
  ) {
    return true;
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    if (adminSnap.exists()) {
      const data = adminSnap.data() as { active?: boolean };
      return data.active === true;
    }
    return false;
  } catch {
    return false;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    void testFirestoreConnection();
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        setUser(null);
        setIsAuthorizedAdmin(false);
        setAuthReady(true);
        return;
      }

      const allowed = await checkAdminAuthorization(nextUser);
      if (!allowed) {
        setAuthError(
          'Akun ini tidak terdaftar sebagai Admin Pusat FORKOPAS. Akses ditolak.'
        );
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

  const loginWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      throw new Error('Email dan password wajib diisi.');
    }
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      const allowed = await checkAdminAuthorization(cred.user);
      if (!allowed) {
        await firebaseSignOut(auth);
        throw new Error(
          'Akun ini belum diotorisasi sebagai Admin Pusat di database /admins/{uid}.'
        );
      }
      void logAuditEvent({
        action: 'ADMIN_LOGIN',
        targetType: 'admin',
        targetId: cred.user.uid,
        description: `Login Admin Pusat via email (${cleanEmail}).`,
      });
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        throw new Error(
          'Metode Email/Password belum diaktifkan di Firebase Console. Aktifkan di Authentication → Sign-in method → Email/Password, atau gunakan Login Google.'
        );
      }
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        throw new Error('Email atau password Admin Pusat tidak sesuai.');
      }
      if (code === 'auth/too-many-requests') {
        throw new Error('Terlalu banyak percobaan login. Silakan tunggu beberapa saat.');
      }
      throw err instanceof Error ? err : new Error('Gagal masuk. Silakan coba lagi.');
    }
  };

  const loginWithGoogle = async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const allowed = await checkAdminAuthorization(cred.user);
      if (!allowed) {
        await firebaseSignOut(auth);
        throw new Error(
          'Akun Google ini tidak terdaftar sebagai Admin Pusat FORKOPAS.'
        );
      }
      void logAuditEvent({
        action: 'ADMIN_LOGIN',
        targetType: 'admin',
        targetId: cred.user.uid,
        description: `Login Admin Pusat via Google (${cred.user.email || ''}).`,
      });
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        return;
      }
      throw err instanceof Error ? err : new Error('Login Google gagal.');
    }
  };

  const sendResetPassword = async (email: string) => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Masukkan alamat email yang valid untuk reset password.');
    }
    await sendPasswordResetEmail(auth, cleanEmail);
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
        loginWithEmail,
        loginWithGoogle,
        sendResetPassword,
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
