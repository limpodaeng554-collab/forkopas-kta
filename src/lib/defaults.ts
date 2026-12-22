import type { AppSettings, DesignSettings } from '../types';

export const CARD_WIDTH = 1125;
export const CARD_HEIGHT = 675;

export const FIRST_KTA_NUMBER = 1000;
export const MAX_KTA_NUMBER = 99999;

export const BOOTSTRAP_ADMIN_EMAIL = 'limpodaeng554@gmail.com';

export function assetPath(relativePath: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const normalizedPath = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
  return `${normalizedBase}${normalizedPath}`;
}

export const DEFAULT_ASSET_PATHS = {
  frontBg: 'assets/forkopas-front-bg.jpg',
  backBg: 'assets/forkopas-back-bg.jpg',
  logo: 'assets/forkopas-logo.png',
  frontWordmark: 'assets/forkopas-wordmark-light.png',
  backWordmark: 'assets/forkopas-wordmark-dark.png',
};

export const DEFAULT_DESIGN_SETTINGS: DesignSettings = {
  frontBgUrl: '',
  backBgUrl: '',
  frontLogoUrl: '',
  frontWordmarkUrl: '',
  backLogoUrl: '',
  backWordmarkUrl: '',
  borderColor: '#148f00',
  showWatermark: true,
  photoX: 118,
  photoY: 108,
  photoW: 258,
  photoH: 306,
  barcodeX: 70,
  barcodeY: 432,
  barcodeW: 344,
  barcodeH: 104,
  textX: 452,
  textY: 102,
  textScale: 1,
  frontLogoX: 848,
  frontLogoY: 342,
  frontLogoSize: 196,
  frontWordmarkX: 676,
  frontWordmarkY: 562,
  frontWordmarkW: 382,
  backLogoX: 460,
  backLogoY: 162,
  backLogoSize: 205,
  backWordmarkX: 368,
  backWordmarkY: 382,
  backWordmarkW: 388,
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  organizationName: 'FORKOPAS INDONESIA',
  organizationFullName: 'FORUM KOMUNIKASI OPERATOR AIRSOFT SPRING INDONESIA',
  defaultPrefix: 'BGR',
  availablePrefixes: ['BGR', 'BDG', 'JKT', 'SBY', 'SMG', 'YGY', 'DPK', 'BKS', 'TGR', 'MDN', 'MKS', 'DPS'],
  termsLines: [
    '1. Kartu Tanda Member ini adalah milik Forum',
    '2. Kartu Tanda Member ini tidak dapat dipindahtangankan',
    '3. Kartu Tanda Member ini berlaku selamanya',
  ],
  secretariatLines: [
    'Sekretariat Pusat:',
    'Jl. Cikuda Ds. Sukaluyu No.48 Rt.002 Rw.012',
    'Kelurahan Pasir Biru',
    'Kecamatan Cibiru',
    'Kotamadya Bandung 40615',
    'CS. 088222161076',
    'email : forkopas.indonesia@gmail.com',
  ],
  cardPrintPreset: 'reference',
  cloudinaryCloudName: (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string) || '',
  cloudinaryUploadPreset: (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string) || '',
};

export const CARD_DIMENSIONS_MM = {
  reference: { width: 90, height: 54, label: 'Rasio Referensi 5:3 (90 × 54 mm)' },
  id1: { width: 85.6, height: 53.98, label: 'Standar ID-1 / CR80 (85,60 × 53,98 mm)' },
} as const;

export function formatSequence(seq: number): string {
  return String(seq).padStart(5, '0');
}

export function formatKtaNumber(prefix: string, seq: number): string {
  return `${prefix.trim().toUpperCase()}-${formatSequence(seq)}`;
}

export function formatKtaSpaced(ktaNumber: string): string {
  return ktaNumber.split('').join(' ');
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidPrefixFormat(prefix: string): boolean {
  return /^[A-Z0-9]{2,8}$/.test(prefix.trim().toUpperCase());
}

export function isValidHttpsUrl(url: string): boolean {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
