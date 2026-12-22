import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errMsg = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: errMsg,
    authInfo: import.meta.env.PROD
      ? {}
      : {
          isAnonymous: auth.currentUser?.isAnonymous,
        },
    operationType,
    path: import.meta.env.PROD ? null : path,
  };
  if (import.meta.env.PROD) {
    console.error('Firestore Error:', operationType);
  } else {
    console.error('Firestore Error:', JSON.stringify(errInfo));
  }
  throw new Error(JSON.stringify(errInfo));
}

export function extractFriendlyFirestoreError(error: unknown): string {
  if (!(error instanceof Error)) return 'Terjadi kesalahan pada database.';
  const raw = error.message;
  try {
    const parsed = JSON.parse(raw) as FirestoreErrorInfo;
    if (parsed?.error) {
      if (parsed.error.includes('Quota exceeded')) {
        return 'Kuota harian database Firestore telah habis. Kuota akan direset pukul 00:00 waktu Pasifik.';
      }
      if (parsed.error.includes('Missing or insufficient permissions')) {
        return 'Akses ditolak. Pastikan akun Anda terdaftar sebagai Admin Pusat terotorisasi.';
      }
      return parsed.error;
    }
  } catch {
    // plain error message
  }
  if (raw.includes('Quota exceeded')) {
    return 'Kuota harian database Firestore telah habis.';
  }
  if (raw.includes('Missing or insufficient permissions')) {
    return 'Akses ditolak. Pastikan akun Anda terdaftar sebagai Admin Pusat.';
  }
  return raw;
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    // Permission denied before login is expected — connectivity itself is OK
    return true;
  }
}
