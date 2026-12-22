import { Timestamp } from 'firebase/firestore';

export type MemberStatus = 'active' | 'inactive';
export type IssuedNumberStatus = 'active' | 'inactive' | 'deleted';
export type CardPrintPreset = 'reference' | 'id1';

export type AuditAction =
  | 'CREATE_MEMBER'
  | 'UPDATE_MEMBER'
  | 'DEACTIVATE_MEMBER'
  | 'ACTIVATE_MEMBER'
  | 'DELETE_MEMBER'
  | 'PRINT_CARD'
  | 'EXPORT_PNG'
  | 'EXPORT_PDF'
  | 'UPDATE_DESIGN'
  | 'RESET_DESIGN'
  | 'UPDATE_APP_SETTINGS'
  | 'ADMIN_LOGIN'
  | 'ADD_ADMIN'
  | 'REMOVE_ADMIN';

export type NavSection =
  | 'dashboard'
  | 'add-member'
  | 'members'
  | 'generator'
  | 'history'
  | 'designer'
  | 'settings';

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  role: 'super_admin';
  active: boolean;
  createdAt?: Timestamp | null;
  createdBy: string;
}

export interface KtaCounter {
  currentNumber: number;
  maxNumber: number;
  totalIssued: number;
  lastIssuedCode: string;
  lastPrefix: string;
  updatedAt?: Timestamp | null;
  updatedBy: string;
}

export interface IssuedNumber {
  id: string; // 5-digit padded sequence e.g. '01000'
  sequence: number;
  code: string;
  prefix: string;
  memberId: string;
  memberName: string;
  issuedBy: string;
  issuedAt?: Timestamp | null;
  status: IssuedNumberStatus;
}

export interface Member {
  id: string;
  ktaNumber: string;
  sequence: number;
  prefix: string;
  fullName: string;
  nickname: string;
  position: string;
  contact: string;
  unit: string;
  photoUrl: string;
  photoPublicId: string;
  issuedDate: string; // YYYY-MM-DD
  expiryDate: 'LIFE TIME';
  status: MemberStatus;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export interface MemberFormInput {
  prefix: string;
  fullName: string;
  nickname: string;
  position: string;
  contact: string;
  unit: string;
  photoUrl: string;
  photoPublicId: string;
  issuedDate: string;
  status: MemberStatus;
}

export interface DesignSettings {
  frontBgUrl: string;
  backBgUrl: string;
  frontLogoUrl: string;
  frontWordmarkUrl: string;
  backLogoUrl: string;
  backWordmarkUrl: string;
  borderColor: string;
  showWatermark: boolean;
  photoX: number;
  photoY: number;
  photoW: number;
  photoH: number;
  barcodeX: number;
  barcodeY: number;
  barcodeW: number;
  barcodeH: number;
  textX: number;
  textY: number;
  textScale: number;
  frontLogoX: number;
  frontLogoY: number;
  frontLogoSize: number;
  frontWordmarkX: number;
  frontWordmarkY: number;
  frontWordmarkW: number;
  backLogoX: number;
  backLogoY: number;
  backLogoSize: number;
  backWordmarkX: number;
  backWordmarkY: number;
  backWordmarkW: number;
  updatedAt?: Timestamp | null;
  updatedBy?: string;
}

export interface AppSettings {
  organizationName: string;
  organizationFullName: string;
  defaultPrefix: string;
  availablePrefixes: string[];
  termsLines: string[];
  secretariatLines: string[];
  cardPrintPreset: CardPrintPreset;
  cloudinaryCloudName: string;
  cloudinaryUploadPreset: string;
  updatedAt?: Timestamp | null;
  updatedBy?: string;
}

export interface AuditLog {
  id: string;
  action: AuditAction;
  targetType: string;
  targetId: string;
  ktaNumber: string;
  description: string;
  actorUid: string;
  actorEmail: string;
  createdAt?: Timestamp | null;
}
