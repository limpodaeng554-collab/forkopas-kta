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

interface AdminCheckResult {
  allowed: boolean;
  reason?: string;
}

async function checkAdminAuthorization(user: User): Promise<AdminCheckResult> {
  const email = (user.email || '').trim().toLowerCase();
  if (email !== BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    return {
      allowed: false,
      reason: 'Hanya akun Admin Pusat cepotlebay41@gmail.com yang diizinkan mengakses sistem ini.',
    };
  }
  if (!user.emailVerified) {
    return {
      allowed: false,
      reason: 'Email cepotlebay41@gmail.com belum terverifikasi. Verifikasi email terlebih dahulu di Firebase Authentication.',
    };
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    if (!adminSnap.exists()) {
      return {
        allowed: false,
        reason: `UID akun (${user.uid}) belum didaftarkan di koleksi Firestore /admins/${user.uid}. Hubungi pemilik proyek Firebase untuk mengotorisasi UID ini.`,
      };
    }
    const data = adminSnap.data() as {
      uid?: string;
      email?: string;
      role?: string;
      active?: boolean;
    };
    if (
      data.active === true &&
      data.role === 'super_admin' &&
      data.uid === user.uid &&
      (data.email || '').trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: `Dokumen otorisasi /admins/${user.uid} tidak aktif atau tidak sesuai dengan akun Admin Pusat.`,
    };
  } catch {
    return {
      allowed: false,
      reason: `Gagal memverifikasi otorisasi UID (${user.uid}) di Firestore. Pastikan rules terbaru aktif dan dokumen /admins/${user.uid} sudah dibuat.`,
    };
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

      const check = await checkAdminAuthorization(nextUser);
      if (!check.allowed) {
        setAuthError(
          check.reason ||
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
      const check = await checkAdminAuthorization(cred.user);
      if (!check.allowed) {
        await firebaseSignOut(auth);
        throw new Error(
          check.reason ||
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
      const check = await checkAdminAuthorization(cred.user);
      if (!check.allowed) {
        await firebaseSignOut(auth);
        throw new Error(
          check.reason ||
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
