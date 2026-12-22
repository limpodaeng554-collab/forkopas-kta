import React, { useEffect, useMemo, useState } from 'react';
import { Save, Plus, X, ShieldCheck, Cloud } from 'lucide-react';
import { KtaCanvasPreview } from '../components/KtaCanvasPreview';
import { CARD_DIMENSIONS_MM, isValidPrefixFormat } from '../lib/defaults';
import type { AdminUser, AppSettings, CardPrintPreset, DesignSettings } from '../types';

interface SettingsViewProps {
  appSettings: AppSettings;
  design: DesignSettings;
  admins: AdminUser[];
  currentUid: string;
  onSaveAppSettings: (next: AppSettings) => Promise<void>;
  onAddAdmin: (params: { uid: string; email: string; displayName: string }) => Promise<void>;
  onToggleAdmin: (admin: AdminUser, active: boolean) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function SettingsView({
  appSettings,
  design,
  admins,
  onSaveAppSettings,
  onNotify,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<AppSettings>(appSettings);
  const [termsText, setTermsText] = useState(appSettings.termsLines.join('\n'));
  const [secretariatText, setSecretariatText] = useState(appSettings.secretariatLines.join('\n'));
  const [newPrefix, setNewPrefix] = useState('');
  const [saving, setSaving] = useState(false);

  const settingsSyncKey = useMemo(
    () =>
      JSON.stringify({
        organizationName: appSettings.organizationName,
        organizationFullName: appSettings.organizationFullName,
        defaultPrefix: appSettings.defaultPrefix,
        availablePrefixes: appSettings.availablePrefixes,
        termsLines: appSettings.termsLines,
        secretariatLines: appSettings.secretariatLines,
        cardPrintPreset: appSettings.cardPrintPreset,
        cloudinaryCloudName: appSettings.cloudinaryCloudName,
        cloudinaryUploadPreset: appSettings.cloudinaryUploadPreset,
      }),
    [appSettings]
  );

  useEffect(() => {
    setDraft(appSettings);
    setTermsText(appSettings.termsLines.join('\n'));
    setSecretariatText(appSettings.secretariatLines.join('\n'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsSyncKey]);

  const parsedTermsLines = useMemo(
    () =>
      termsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    [termsText]
  );

  const parsedSecretariatLines = useMemo(
    () =>
      secretariatText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    [secretariatText]
  );

  const previewAppSettings: AppSettings = useMemo(
    () => ({
      ...draft,
      termsLines: parsedTermsLines,
      secretariatLines: parsedSecretariatLines,
    }),
    [draft, parsedTermsLines, parsedSecretariatLines]
  );

  const handleAddPrefix = () => {
    const clean = newPrefix.trim().toUpperCase();
    if (!isValidPrefixFormat(clean)) {
      onNotify('error', 'Prefix harus 2–8 huruf kapital atau angka tanpa spasi.');
      return;
    }
    if (draft.availablePrefixes.includes(clean)) {
      setNewPrefix('');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      availablePrefixes: [...prev.availablePrefixes, clean],
    }));
    setNewPrefix('');
  };

  const handleRemovePrefix = (prefix: string) => {
    if (draft.availablePrefixes.length <= 1) {
      onNotify('error', 'Minimal satu prefix harus tetap tersedia.');
      return;
    }
    setDraft((prev) => {
      const next = prev.availablePrefixes.filter((p) => p !== prefix);
      return {
        ...prev,
        availablePrefixes: next,
        defaultPrefix: prev.defaultPrefix === prefix ? next[0] : prev.defaultPrefix,
      };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedTermsLines.length === 0) {
      onNotify('error', 'Minimal satu baris ketentuan kepemilikan kartu wajib diisi.');
      return;
    }
    if (parsedTermsLines.length > 6) {
      onNotify('error', 'Ketentuan kepemilikan kartu maksimal 6 baris.');
      return;
    }
    if (parsedSecretariatLines.length === 0) {
      onNotify('error', 'Minimal satu baris alamat sekretariat pusat wajib diisi.');
      return;
    }
    if (parsedSecretariatLines.length > 12) {
      onNotify('error', 'Alamat sekretariat pusat maksimal 12 baris.');
      return;
    }
    setSaving(true);
    try {
      await onSaveAppSettings({
        ...draft,
        termsLines: parsedTermsLines,
        secretariatLines: parsedSecretariatLines,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-neutral-800 pb-6">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
          Pengaturan Aplikasi
        </h1>
        <p className="text-sm text-neutral-400 mt-1">
          Identitas organisasi, daftar prefix wilayah, Cloudinary upload, ukuran cetak, dan akun Admin Pusat.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Org identity & print preset */}
        <section className="bg-neutral-900 border border-neutral-800 rounded-lg p-6 space-y-5">
          <h2 className="font-display text-xl font-bold text-white tracking-wide">
            Identitas Organisasi &amp; Kartu Belakang
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Nama Singkat Organisasi
              </label>
              <input
                type="text"
                maxLength={80}
                value={draft.organizationName}
                onChange={(e) => setDraft((p) => ({ ...p, organizationName: e.target.value }))}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2.5 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Ukuran Cetak Default
              </label>
              <select
                value={draft.cardPrintPreset}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, cardPrintPreset: e.target.value as CardPrintPreset }))
                }
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2.5 text-sm text-white"
              >
                <option value="reference">{CARD_DIMENSIONS_MM.reference.label}</option>
                <option value="id1">{CARD_DIMENSIONS_MM.id1.label}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-300 mb-1.5">
              Nama Lengkap Organisasi
            </label>
            <input
              type="text"
              maxLength={160}
              value={draft.organizationFullName}
              onChange={(e) => setDraft((p) => ({ ...p, organizationFullName: e.target.value }))}
              className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2.5 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-neutral-300">
                  Ketentuan Kepemilikan Kartu (satu baris per poin)
                </label>
                <span
                  className={`text-[11px] font-mono tabular-nums ${
                    parsedTermsLines.length > 6 ? 'text-red-400' : 'text-neutral-500'
                  }`}
                >
                  {parsedTermsLines.length}/6 baris
                </span>
              </div>
              <textarea
                rows={4}
                value={termsText}
                onChange={(e) => setTermsText(e.target.value)}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2.5 text-xs text-white leading-relaxed"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-neutral-300">
                  Alamat Sekretariat Pusat (satu baris per entri)
                </label>
                <span
                  className={`text-[11px] font-mono tabular-nums ${
                    parsedSecretariatLines.length > 12 ? 'text-red-400' : 'text-neutral-500'
                  }`}
                >
                  {parsedSecretariatLines.length}/12 baris
                </span>
              </div>
              <textarea
                rows={6}
                value={secretariatText}
                onChange={(e) => setSecretariatText(e.target.value)}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2.5 text-xs text-white leading-relaxed"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-neutral-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-neutral-300">
                Preview Langsung KTA Belakang
              </p>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 bg-green-700 hover:bg-green-600 disabled:opacity-60 text-white text-xs font-medium rounded-md transition-colors cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Pengaturan Aplikasi'}
              </button>
            </div>
            <div className="max-w-2xl">
              <KtaCanvasPreview
                side="back"
                input={{
                  member: {
                    ktaNumber: 'BGR-01000',
                    fullName: 'CONTOH ANGGOTA',
                    nickname: '',
                    position: 'MEMBER',
                    contact: '-',
                    unit: '-',
                    photoUrl: '',
                  },
                  design,
                  appSettings: previewAppSettings,
                }}
              />
            </div>
            <p className="text-[11px] text-neutral-500">
              Preview langsung mengikuti teks di atas. Klik <strong className="text-neutral-300">Simpan Pengaturan Aplikasi</strong> agar perubahan tersimpan ke Firestore dan diterapkan ke seluruh halaman, PNG, PDF, dan cetak.
            </p>
          </div>
        </section>

        {/* Prefix Management */}
        <section className="bg-neutral-900 border border-neutral-800 rounded-lg p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-white tracking-wide">
                Daftar Prefix Nomor KTA
              </h2>
              <p className="text-xs text-neutral-400">
                Mengganti prefix tidak pernah mereset urutan angka global (tetap lanjut 01000, 01001, ...).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-neutral-400 whitespace-nowrap">Default:</span>
              <select
                value={draft.defaultPrefix}
                onChange={(e) => setDraft((p) => ({ ...p, defaultPrefix: e.target.value }))}
                className="bg-neutral-950 border border-neutral-800 rounded-md px-2.5 py-1.5 text-xs font-mono text-white"
              >
                {draft.availablePrefixes.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {draft.availablePrefixes.map((p) => (
              <span
                key={p}
                className="inline-flex items-center gap-1.5 bg-neutral-950 border border-neutral-800 rounded px-2.5 py-1 text-xs font-mono text-neutral-200"
              >
                {p}
                <button
                  type="button"
                  onClick={() => handleRemovePrefix(p)}
                  aria-label={`Hapus prefix ${p}`}
                  className="text-neutral-500 hover:text-red-400 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2 max-w-xs">
            <input
              type="text"
              maxLength={8}
              value={newPrefix}
              onChange={(e) => setNewPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              placeholder="Tambah prefix (mis. PLG)"
              className="flex-1 bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2 text-xs font-mono text-white"
            />
            <button
              type="button"
              onClick={handleAddPrefix}
              className="inline-flex items-center gap-1 px-3 py-2 bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-medium rounded-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah
            </button>
          </div>
        </section>

        {/* Cloudinary Free Config */}
        <section className="bg-neutral-900 border border-neutral-800 rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Cloud className="w-5 h-5 text-red-500" />
            <h2 className="font-display text-xl font-bold text-white tracking-wide">
              Integrasi Cloudinary Free (Unsigned Upload)
            </h2>
          </div>
          <p className="text-xs text-neutral-400 leading-relaxed">
            Hanya gunakan <strong>Cloud Name</strong> dan <strong>Unsigned Upload Preset</strong> (aman di browser, tanpa API Secret). Di dashboard Cloudinary, batasi format ke JPG/PNG/WebP dan ukuran maksimum 5 MB.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Cloudinary Cloud Name
              </label>
              <input
                type="text"
                maxLength={100}
                value={draft.cloudinaryCloudName}
                onChange={(e) => setDraft((p) => ({ ...p, cloudinaryCloudName: e.target.value }))}
                placeholder="mis. forkopas-id"
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2.5 text-sm font-mono text-white placeholder:text-neutral-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Unsigned Upload Preset
              </label>
              <input
                type="text"
                maxLength={100}
                value={draft.cloudinaryUploadPreset}
                onChange={(e) => setDraft((p) => ({ ...p, cloudinaryUploadPreset: e.target.value }))}
                placeholder="mis. forkopas_kta_unsigned"
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2.5 text-sm font-mono text-white placeholder:text-neutral-600"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-green-700 hover:bg-green-600 disabled:opacity-60 text-white text-sm font-medium rounded-md transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan Aplikasi'}
            </button>
          </div>
        </section>
      </form>

      {/* Central Admin Info (Single Admin Pusat managed via Firebase Console) */}
      <section className="bg-neutral-900 border border-neutral-800 rounded-lg p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-green-500" />
          <h2 className="font-display text-xl font-bold text-white tracking-wide">
            Akun Admin Pusat (Tunggal)
          </h2>
        </div>

        <p className="text-xs text-neutral-400 leading-relaxed">
          Sistem dibatasi untuk <strong className="text-neutral-200">satu akun Admin Pusat</strong> (<span className="font-mono text-neutral-200">cepotlebay41@gmail.com</span>) dengan email terverifikasi dan UID terdaftar di koleksi Firestore <span className="font-mono text-neutral-200">/admins/{'{uid}'}</span>. Tidak tersedia pendaftaran atau penambahan admin dari antarmuka web — seluruh perubahan otorisasi admin dikunci hanya melalui <strong className="text-neutral-200">Firebase Console</strong>.
        </p>

        <div className="border-t border-neutral-800 pt-4">
          {admins.length === 0 ? (
            <p className="text-xs text-neutral-500">
              Belum ada dokumen otorisasi pada koleksi /admins.
            </p>
          ) : (
            <div className="divide-y divide-neutral-800">
              {admins.map((adm) => (
                <div key={adm.uid} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-medium text-white">
                      {adm.displayName}{' '}
                      <span className="text-xs text-neutral-400">· {adm.email}</span>
                    </p>
                    <p className="text-xs font-mono text-neutral-500">UID: {adm.uid}</p>
                  </div>
                  <span
                    className={`text-xs font-medium ${adm.active ? 'text-green-400' : 'text-neutral-500'}`}
                  >
                    {adm.active ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
