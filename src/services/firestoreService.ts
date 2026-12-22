import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  where,
  getCountFromServer,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_DESIGN_SETTINGS,
  FIRST_KTA_NUMBER,
  MAX_KTA_NUMBER,
  formatKtaNumber,
  formatSequence,
  isValidHttpsUrl,
  isValidPrefixFormat,
} from '../lib/defaults';
import type {
  AdminUser,
  AppSettings,
  AuditAction,
  AuditLog,
  DesignSettings,
  IssuedNumber,
  KtaCounter,
  Member,
  MemberFormInput,
  MemberStatus,
} from '../types';

function currentActor() {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sesi admin tidak valid. Silakan login kembali.');
  }
  return {
    uid: user.uid,
    email: user.email || '',
  };
}

function sanitizeText(input: string, maxLen: number): string {
  return input.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

export async function logAuditEvent(params: {
  action: AuditAction;
  targetType: string;
  targetId: string;
  ktaNumber?: string;
  description: string;
}): Promise<void> {
  const actor = currentActor();
  const logRef = doc(collection(db, 'auditLogs'));
  const path = `auditLogs/${logRef.id}`;
  try {
    await setDoc(logRef, {
      action: params.action,
      targetType: sanitizeText(params.targetType, 40),
      targetId: sanitizeText(params.targetId, 128),
      ktaNumber: sanitizeText(params.ktaNumber || '', 20),
      description: sanitizeText(params.description, 400),
      actorUid: actor.uid,
      actorEmail: sanitizeText(actor.email, 200),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    // Do not crash caller on non-critical audit log failure, but log structured info
    console.error('Audit log error:', error);
    try {
      handleFirestoreError(error, OperationType.CREATE, path);
    } catch {
      // swallow after structured logging
    }
  }
}

export async function fetchKtaCounter(): Promise<KtaCounter | null> {
  const path = 'counters/kta';
  try {
    const snap = await getDoc(doc(db, 'counters', 'kta'));
    if (!snap.exists()) return null;
    return snap.data() as KtaCounter;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchDashboardCounts(): Promise<{
  totalMembers: number;
  activeMembers: number;
  inactiveMembers: number;
  totalIssued: number;
  nextSequence: number;
  lastIssuedCode: string | null;
}> {
  const membersCol = collection(db, 'members');
  try {
    const [totalSnap, activeSnap, inactiveSnap, counterSnap] = await Promise.all([
      getCountFromServer(membersCol),
      getCountFromServer(query(membersCol, where('status', '==', 'active'))),
      getCountFromServer(query(membersCol, where('status', '==', 'inactive'))),
      getDoc(doc(db, 'counters', 'kta')),
    ]);

    const counter = counterSnap.exists() ? (counterSnap.data() as KtaCounter) : null;
    const nextSequence = counter ? counter.currentNumber + 1 : FIRST_KTA_NUMBER;

    return {
      totalMembers: totalSnap.data().count,
      activeMembers: activeSnap.data().count,
      inactiveMembers: inactiveSnap.data().count,
      totalIssued: counter ? counter.totalIssued : 0,
      nextSequence,
      lastIssuedCode: counter ? counter.lastIssuedCode : null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'members');
  }
}

/**
 * ATOMIC KTA ISSUANCE TRANSACTION:
 * - Reads /counters/kta inside Firestore runTransaction
 * - Initializes first number at 01000 if counter does not exist yet
 * - Increments sequence globally across ALL prefixes (+1 strictly enforced by rules)
 * - Verifies /issuedNumbers/{paddedSeq} does not already exist
 * - Creates member, issuedNumber ledger record, updated counter, and audit log atomically
 * - Concurrent calls automatically retry on contention; zero duplicates possible
 */
export async function createMemberWithAtomicKta(input: MemberFormInput): Promise<Member> {
  const actor = currentActor();
  const prefix = input.prefix.trim().toUpperCase();

  if (!isValidPrefixFormat(prefix)) {
    throw new Error('Prefix tidak valid. Gunakan 2–8 huruf kapital atau angka tanpa spasi.');
  }

  const fullName = sanitizeText(input.fullName, 120);
  const nickname = sanitizeText(input.nickname, 60);
  const position = sanitizeText(input.position, 80);
  const contact = sanitizeText(input.contact, 40);
  const unit = sanitizeText(input.unit, 100);
  const photoUrl = input.photoUrl.trim().slice(0, 600);
  const photoPublicId = input.photoPublicId.trim().slice(0, 200);

  if (!fullName) throw new Error('Nama lengkap wajib diisi.');
  if (!position) throw new Error('Position / Jabatan wajib diisi.');
  if (!contact) throw new Error('Contact wajib diisi.');
  if (!unit) throw new Error('Unit wajib diisi.');
  if (!isValidHttpsUrl(photoUrl)) throw new Error('URL foto tidak valid.');

  const memberRef = doc(collection(db, 'members'));
  const counterRef = doc(db, 'counters', 'kta');
  const logRef = doc(collection(db, 'auditLogs'));
  const issuedDate = /^\d{4}-\d{2}-\d{2}$/.test(input.issuedDate)
    ? input.issuedDate
    : new Date().toISOString().slice(0, 10);

  try {
    const result = await runTransaction(db, async (tx) => {
      const counterSnap = await tx.get(counterRef);

      let nextSeq = FIRST_KTA_NUMBER;
      let nextTotalIssued = 1;
      const isFirst = !counterSnap.exists();

      if (!isFirst) {
        const current = counterSnap.data() as KtaCounter;
        nextSeq = current.currentNumber + 1;
        nextTotalIssued = current.totalIssued + 1;
      }

      if (nextSeq > MAX_KTA_NUMBER) {
        throw new Error(
          `Batas maksimum penomoran KTA 5 digit (${MAX_KTA_NUMBER}) telah tercapai.`
        );
      }

      const paddedSeq = formatSequence(nextSeq);
      const ktaNumber = formatKtaNumber(prefix, nextSeq);
      const issuedRef = doc(db, 'issuedNumbers', paddedSeq);

      // Defense in depth: ensure sequence slot is unused
      const issuedSnap = await tx.get(issuedRef);
      if (issuedSnap.exists()) {
        throw new Error(`Nomor urut ${paddedSeq} sudah tercatat di sistem. Silakan ulangi.`);
      }

      const counterPayload = {
        currentNumber: nextSeq,
        maxNumber: MAX_KTA_NUMBER,
        totalIssued: nextTotalIssued,
        lastIssuedCode: ktaNumber,
        lastPrefix: prefix,
        updatedAt: serverTimestamp(),
        updatedBy: actor.uid,
      };

      const memberPayload = {
        id: memberRef.id,
        ktaNumber,
        sequence: nextSeq,
        prefix,
        fullName,
        nickname,
        position,
        contact,
        unit,
        photoUrl,
        photoPublicId,
        issuedDate,
        expiryDate: 'LIFE TIME' as const,
        status: input.status,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedBy: actor.uid,
        updatedAt: serverTimestamp(),
      };

      const issuedPayload = {
        sequence: nextSeq,
        code: ktaNumber,
        prefix,
        memberId: memberRef.id,
        memberName: fullName,
        issuedBy: actor.uid,
        issuedAt: serverTimestamp(),
        status: input.status,
      };

      const auditPayload = {
        action: 'CREATE_MEMBER' as AuditAction,
        targetType: 'member',
        targetId: memberRef.id,
        ktaNumber,
        description: `Menerbitkan KTA baru ${ktaNumber} untuk ${fullName}.`,
        actorUid: actor.uid,
        actorEmail: sanitizeText(actor.email, 200),
        createdAt: serverTimestamp(),
      };

      if (isFirst) {
        tx.set(counterRef, counterPayload);
      } else {
        tx.update(counterRef, {
          currentNumber: counterPayload.currentNumber,
          totalIssued: counterPayload.totalIssued,
          lastIssuedCode: counterPayload.lastIssuedCode,
          lastPrefix: counterPayload.lastPrefix,
          updatedAt: counterPayload.updatedAt,
          updatedBy: counterPayload.updatedBy,
        });
      }

      tx.set(memberRef, memberPayload);
      tx.set(issuedRef, issuedPayload);
      tx.set(logRef, auditPayload);

      return {
        ...memberPayload,
        createdAt: null,
        updatedAt: null,
      } satisfies Member;
    });

    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'members/transaction');
  }
}

export async function updateMemberData(
  member: Member,
  patch: {
    fullName: string;
    nickname: string;
    position: string;
    contact: string;
    unit: string;
    photoUrl: string;
    photoPublicId: string;
    status: MemberStatus;
  }
): Promise<Member> {
  const actor = currentActor();
  const fullName = sanitizeText(patch.fullName, 120);
  const nickname = sanitizeText(patch.nickname, 60);
  const position = sanitizeText(patch.position, 80);
  const contact = sanitizeText(patch.contact, 40);
  const unit = sanitizeText(patch.unit, 100);
  const photoUrl = patch.photoUrl.trim().slice(0, 600);
  const photoPublicId = patch.photoPublicId.trim().slice(0, 200);

  if (!fullName || !position || !contact || !unit) {
    throw new Error('Nama lengkap, Position, Contact, dan Unit wajib diisi.');
  }
  if (!isValidHttpsUrl(photoUrl)) {
    throw new Error('URL foto tidak valid.');
  }

  const batch = writeBatch(db);
  const memberRef = doc(db, 'members', member.id);
  const issuedRef = doc(db, 'issuedNumbers', formatSequence(member.sequence));
  const logRef = doc(collection(db, 'auditLogs'));

  batch.update(memberRef, {
    fullName,
    nickname,
    position,
    contact,
    unit,
    photoUrl,
    photoPublicId,
    status: patch.status,
    updatedBy: actor.uid,
    updatedAt: serverTimestamp(),
  });

  batch.update(issuedRef, {
    status: patch.status,
    memberName: fullName,
  });

  batch.set(logRef, {
    action: 'UPDATE_MEMBER' as AuditAction,
    targetType: 'member',
    targetId: member.id,
    ktaNumber: member.ktaNumber,
    description: `Memperbarui data anggota ${member.ktaNumber} (${fullName}).`,
    actorUid: actor.uid,
    actorEmail: sanitizeText(actor.email, 200),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      ...member,
      fullName,
      nickname,
      position,
      contact,
      unit,
      photoUrl,
      photoPublicId,
      status: patch.status,
      updatedBy: actor.uid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `members/${member.id}`);
  }
}

export async function setMemberStatus(member: Member, status: MemberStatus): Promise<void> {
  const actor = currentActor();
  const batch = writeBatch(db);
  const memberRef = doc(db, 'members', member.id);
  const issuedRef = doc(db, 'issuedNumbers', formatSequence(member.sequence));
  const logRef = doc(collection(db, 'auditLogs'));

  batch.update(memberRef, {
    status,
    updatedBy: actor.uid,
    updatedAt: serverTimestamp(),
  });
  batch.update(issuedRef, { status });
  batch.set(logRef, {
    action: (status === 'active' ? 'ACTIVATE_MEMBER' : 'DEACTIVATE_MEMBER') as AuditAction,
    targetType: 'member',
    targetId: member.id,
    ktaNumber: member.ktaNumber,
    description: `${status === 'active' ? 'Mengaktifkan' : 'Menonaktifkan'} anggota ${member.ktaNumber} (${member.fullName}).`,
    actorUid: actor.uid,
    actorEmail: sanitizeText(actor.email, 200),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `members/${member.id}`);
  }
}

/**
 * Deleting a member NEVER decrements /counters/kta and NEVER deletes /issuedNumbers/{seq}.
 * The issued number stays permanently marked as 'deleted' so it can never be reused.
 */
export async function deleteMemberKeepNumber(member: Member): Promise<void> {
  const actor = currentActor();
  const batch = writeBatch(db);
  const memberRef = doc(db, 'members', member.id);
  const issuedRef = doc(db, 'issuedNumbers', formatSequence(member.sequence));
  const logRef = doc(collection(db, 'auditLogs'));

  batch.delete(memberRef);
  batch.update(issuedRef, { status: 'deleted' });
  batch.set(logRef, {
    action: 'DELETE_MEMBER' as AuditAction,
    targetType: 'member',
    targetId: member.id,
    ktaNumber: member.ktaNumber,
    description: `Menghapus data anggota ${member.ktaNumber} (${member.fullName}). Nomor tetap terkunci di riwayat permanen.`,
    actorUid: actor.uid,
    actorEmail: sanitizeText(actor.email, 200),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `members/${member.id}`);
  }
}

export async function fetchMembers(maxRows = 250): Promise<Member[]> {
  try {
    const q = query(
      collection(db, 'members'),
      orderBy('sequence', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Member), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'members');
  }
}

export async function fetchIssuedNumbers(maxRows = 300): Promise<IssuedNumber[]> {
  try {
    const q = query(
      collection(db, 'issuedNumbers'),
      orderBy('sequence', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<IssuedNumber, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'issuedNumbers');
  }
}

export async function fetchAuditLogs(maxRows = 150): Promise<AuditLog[]> {
  try {
    const q = query(
      collection(db, 'auditLogs'),
      orderBy('createdAt', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<AuditLog, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}

function normalizeLines(value: unknown, fallback: string[], maxLen: number): string[] {
  let raw: string[] = [];
  if (Array.isArray(value)) {
    raw = value.map((item) => String(item ?? '').trim()).filter(Boolean);
  } else if (typeof value === 'string' && value.trim()) {
    raw = value
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return raw.length > 0 ? raw.slice(0, maxLen) : [...fallback];
}

function normalizeDesignSettings(data?: Partial<DesignSettings> | null): DesignSettings {
  if (!data) return { ...DEFAULT_DESIGN_SETTINGS };
  return {
    ...DEFAULT_DESIGN_SETTINGS,
    ...data,
  };
}

function normalizeAppSettings(data?: Partial<AppSettings> | null): AppSettings {
  if (!data) return { ...DEFAULT_APP_SETTINGS };
  return {
    ...DEFAULT_APP_SETTINGS,
    ...data,
    organizationName:
      typeof data.organizationName === 'string' && data.organizationName.trim()
        ? data.organizationName.trim()
        : DEFAULT_APP_SETTINGS.organizationName,
    organizationFullName:
      typeof data.organizationFullName === 'string' && data.organizationFullName.trim()
        ? data.organizationFullName.trim()
        : DEFAULT_APP_SETTINGS.organizationFullName,
    availablePrefixes:
      Array.isArray(data.availablePrefixes) && data.availablePrefixes.length > 0
        ? data.availablePrefixes
        : [...DEFAULT_APP_SETTINGS.availablePrefixes],
    termsLines: normalizeLines(data.termsLines, DEFAULT_APP_SETTINGS.termsLines, 6),
    secretariatLines: normalizeLines(data.secretariatLines, DEFAULT_APP_SETTINGS.secretariatLines, 12),
  };
}

export async function fetchDesignSettings(): Promise<DesignSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'design'));
    if (!snap.exists()) return { ...DEFAULT_DESIGN_SETTINGS };
    return normalizeDesignSettings(snap.data() as Partial<DesignSettings>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/design');
  }
}

export function subscribeDesignSettings(
  onNext: (settings: DesignSettings) => void,
  onError?: (error: unknown) => void
): () => void {
  return onSnapshot(
    doc(db, 'settings', 'design'),
    (snap) => {
      onNext(snap.exists() ? normalizeDesignSettings(snap.data() as Partial<DesignSettings>) : { ...DEFAULT_DESIGN_SETTINGS });
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function saveDesignSettings(
  settings: DesignSettings,
  isReset = false
): Promise<DesignSettings> {
  const actor = currentActor();
  const payload = {
    frontBgUrl: settings.frontBgUrl.trim().slice(0, 600),
    backBgUrl: settings.backBgUrl.trim().slice(0, 600),
    frontLogoUrl: settings.frontLogoUrl.trim().slice(0, 600),
    frontWordmarkUrl: settings.frontWordmarkUrl.trim().slice(0, 600),
    backLogoUrl: settings.backLogoUrl.trim().slice(0, 600),
    backWordmarkUrl: settings.backWordmarkUrl.trim().slice(0, 600),
    borderColor: /^#[0-9a-fA-F]{6}$/.test(settings.borderColor)
      ? settings.borderColor
      : DEFAULT_DESIGN_SETTINGS.borderColor,
    showWatermark: Boolean(settings.showWatermark),
    photoX: Number(settings.photoX),
    photoY: Number(settings.photoY),
    photoW: Number(settings.photoW),
    photoH: Number(settings.photoH),
    barcodeX: Number(settings.barcodeX),
    barcodeY: Number(settings.barcodeY),
    barcodeW: Number(settings.barcodeW),
    barcodeH: Number(settings.barcodeH),
    textX: Number(settings.textX),
    textY: Number(settings.textY),
    textScale: Number(settings.textScale),
    frontLogoX: Number(settings.frontLogoX),
    frontLogoY: Number(settings.frontLogoY),
    frontLogoSize: Number(settings.frontLogoSize),
    frontWordmarkX: Number(settings.frontWordmarkX),
    frontWordmarkY: Number(settings.frontWordmarkY),
    frontWordmarkW: Number(settings.frontWordmarkW),
    backLogoX: Number(settings.backLogoX),
    backLogoY: Number(settings.backLogoY),
    backLogoSize: Number(settings.backLogoSize),
    backWordmarkX: Number(settings.backWordmarkX),
    backWordmarkY: Number(settings.backWordmarkY),
    backWordmarkW: Number(settings.backWordmarkW),
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  };

  try {
    await setDoc(doc(db, 'settings', 'design'), payload);
    await logAuditEvent({
      action: isReset ? 'RESET_DESIGN' : 'UPDATE_DESIGN',
      targetType: 'settings',
      targetId: 'design',
      description: isReset
        ? 'Mengembalikan desain KTA ke konfigurasi default.'
        : 'Menyimpan perubahan konfigurasi Template Designer KTA.',
    });
    return { ...settings, updatedBy: actor.uid };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/design');
  }
}

export async function fetchAppSettings(): Promise<AppSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'app'));
    if (!snap.exists()) return { ...DEFAULT_APP_SETTINGS };
    return normalizeAppSettings(snap.data() as Partial<AppSettings>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/app');
  }
}

export function subscribeAppSettings(
  onNext: (settings: AppSettings) => void,
  onError?: (error: unknown) => void
): () => void {
  return onSnapshot(
    doc(db, 'settings', 'app'),
    (snap) => {
      onNext(snap.exists() ? normalizeAppSettings(snap.data() as Partial<AppSettings>) : { ...DEFAULT_APP_SETTINGS });
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function saveAppSettings(settings: AppSettings): Promise<AppSettings> {
  const actor = currentActor();
  const cleanPrefixes = Array.from(
    new Set(
      settings.availablePrefixes
        .map((p) => p.trim().toUpperCase())
        .filter((p) => isValidPrefixFormat(p))
    )
  ).slice(0, 50);

  if (cleanPrefixes.length === 0) {
    throw new Error('Minimal satu prefix valid wajib tersedia.');
  }

  const defaultPrefix = isValidPrefixFormat(settings.defaultPrefix)
    ? settings.defaultPrefix.trim().toUpperCase()
    : cleanPrefixes[0];

  const termsLines = settings.termsLines
    .map((l) => l.trim().slice(0, 180))
    .filter(Boolean);
  const secretariatLines = settings.secretariatLines
    .map((l) => l.trim().slice(0, 180))
    .filter(Boolean);

  if (termsLines.length === 0) {
    throw new Error('Minimal satu baris ketentuan kepemilikan kartu wajib diisi.');
  }
  if (termsLines.length > 6) {
    throw new Error('Ketentuan kepemilikan kartu maksimal 6 baris.');
  }
  if (secretariatLines.length === 0) {
    throw new Error('Minimal satu baris alamat sekretariat wajib diisi.');
  }
  if (secretariatLines.length > 12) {
    throw new Error('Alamat sekretariat pusat maksimal 12 baris.');
  }

  const payload = {
    organizationName: sanitizeText(settings.organizationName || 'FORKOPAS INDONESIA', 80),
    organizationFullName: sanitizeText(
      settings.organizationFullName || 'FORUM KOMUNIKASI OPERATOR AIRSOFT SPRING INDONESIA',
      160
    ),
    defaultPrefix,
    availablePrefixes: cleanPrefixes,
    termsLines,
    secretariatLines,
    cardPrintPreset: settings.cardPrintPreset === 'id1' ? 'id1' : 'reference',
    cloudinaryCloudName: sanitizeText(settings.cloudinaryCloudName || '', 100),
    cloudinaryUploadPreset: sanitizeText(settings.cloudinaryUploadPreset || '', 100),
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  };

  try {
    await setDoc(doc(db, 'settings', 'app'), payload);
    await logAuditEvent({
      action: 'UPDATE_APP_SETTINGS',
      targetType: 'settings',
      targetId: 'app',
      description: 'Memperbarui pengaturan aplikasi, prefix, dan integrasi Cloudinary.',
    });
    return {
      ...payload,
      updatedAt: null,
    } as AppSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/app');
  }
}

export async function fetchAdmins(): Promise<AdminUser[]> {
  try {
    const q = query(collection(db, 'admins'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as AdminUser), uid: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function upsertAdminUser(params: {
  uid: string;
  email: string;
  displayName: string;
  active: boolean;
}): Promise<void> {
  const actor = currentActor();
  const uid = params.uid.trim();
  if (!/^[a-zA-Z0-9_-]{4,128}$/.test(uid)) {
    throw new Error('Firebase Auth UID tidak valid.');
  }
  const email = sanitizeText(params.email, 200);
  const displayName = sanitizeText(params.displayName, 120);
  if (!email.includes('@')) throw new Error('Email admin tidak valid.');
  if (!displayName) throw new Error('Nama admin wajib diisi.');

  try {
    await setDoc(doc(db, 'admins', uid), {
      uid,
      email,
      displayName,
      role: 'super_admin',
      active: params.active,
      createdAt: serverTimestamp(),
      createdBy: actor.uid,
    });
    await logAuditEvent({
      action: 'ADD_ADMIN',
      targetType: 'admin',
      targetId: uid,
      description: `Menambahkan Admin Pusat ${displayName} (${email}).`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admins/${uid}`);
  }
}

export async function toggleAdminActive(admin: AdminUser, active: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'admins', admin.uid), {
      displayName: admin.displayName,
      active,
    });
    await logAuditEvent({
      action: active ? 'ADD_ADMIN' : 'REMOVE_ADMIN',
      targetType: 'admin',
      targetId: admin.uid,
      description: `${active ? 'Mengaktifkan' : 'Menonaktifkan'} akses Admin Pusat ${admin.email}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `admins/${admin.uid}`);
  }
}
