import React, { useEffect, useRef, useState } from 'react';
import { Upload, Trash2, Save, ArrowLeft, Crop, CheckCircle2, AlertCircle } from 'lucide-react';
import { KtaCanvasPreview } from '../components/KtaCanvasPreview';
import { PhotoCropModal } from '../components/PhotoCropModal';
import {
  formatKtaNumber,
  isValidPrefixFormat,
  todayIsoDate,
} from '../lib/defaults';
import { uploadImageToCloudinary, validateImageFile } from '../services/cloudinaryService';
import type {
  AppSettings,
  DesignSettings,
  Member,
  MemberFormInput,
  MemberStatus,
} from '../types';

interface AddMemberViewProps {
  nextSequence: number;
  editingMember: Member | null;
  design: DesignSettings;
  appSettings: AppSettings;
  onCancelEdit: () => void;
  onCreateMember: (input: MemberFormInput) => Promise<void>;
  onUpdateMember: (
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
  ) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function AddMemberView({
  nextSequence,
  editingMember,
  design,
  appSettings,
  onCancelEdit,
  onCreateMember,
  onUpdateMember,
  onNotify,
}: AddMemberViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [prefix, setPrefix] = useState(appSettings.defaultPrefix || 'BGR');
  const [customPrefix, setCustomPrefix] = useState('');
  const [fullName, setFullName] = useState('');
  const [nickname, setNickname] = useState('');
  const [position, setPosition] = useState('MEMBER');
  const [contact, setContact] = useState('');
  const [unit, setUnit] = useState('');
  const [issuedDate, setIssuedDate] = useState(todayIsoDate());
  const [status, setStatus] = useState<MemberStatus>('active');
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoPublicId, setPhotoPublicId] = useState('');
  const [croppedBlob, setCroppedBlob] = useState<Blob | null>(null);
  const [croppedDataUrl, setCroppedDataUrl] = useState<string | null>(null);

  const [cropOpen, setCropOpen] = useState(false);
  const [rawFileUrl, setRawFileUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (editingMember) {
      setPrefix(editingMember.prefix);
      setCustomPrefix('');
      setFullName(editingMember.fullName);
      setNickname(editingMember.nickname);
      setPosition(editingMember.position);
      setContact(editingMember.contact);
      setUnit(editingMember.unit);
      setIssuedDate(editingMember.issuedDate);
      setStatus(editingMember.status);
      setPhotoUrl(editingMember.photoUrl);
      setPhotoPublicId(editingMember.photoPublicId);
      setCroppedBlob(null);
      setCroppedDataUrl(null);
    } else {
      setPrefix(appSettings.defaultPrefix || 'BGR');
      setCustomPrefix('');
      setFullName('');
      setNickname('');
      setPosition('MEMBER');
      setContact('');
      setUnit('');
      setIssuedDate(todayIsoDate());
      setStatus('active');
      setPhotoUrl('');
      setPhotoPublicId('');
      setCroppedBlob(null);
      setCroppedDataUrl(null);
    }
    setFormError(null);
  }, [editingMember, appSettings.defaultPrefix]);

  useEffect(() => {
    return () => {
      if (rawFileUrl) URL.revokeObjectURL(rawFileUrl);
    };
  }, [rawFileUrl]);

  const effectivePrefix = (customPrefix.trim() || prefix || 'BGR').toUpperCase();
  const previewKtaNumber = editingMember
    ? editingMember.ktaNumber
    : isValidPrefixFormat(effectivePrefix)
      ? formatKtaNumber(effectivePrefix, nextSequence)
      : `???-${String(nextSequence).padStart(5, '0')}`;

  const cloudinaryReady = Boolean(
    appSettings.cloudinaryCloudName.trim() && appSettings.cloudinaryUploadPreset.trim()
  );

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      validateImageFile(file, 5);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'File foto tidak valid.';
      setFormError(msg);
      onNotify('error', msg);
      return;
    }
    if (rawFileUrl) URL.revokeObjectURL(rawFileUrl);
    const url = URL.createObjectURL(file);
    setRawFileUrl(url);
    setCropOpen(true);
  };

  const handleCropConfirm = (result: { blob: Blob; dataUrl: string }) => {
    setCroppedBlob(result.blob);
    setCroppedDataUrl(result.dataUrl);
    setCropOpen(false);
    onNotify('info', 'Foto berhasil dipotong dan ditampilkan pada preview kartu.');
  };

  const handleRemovePhoto = () => {
    setCroppedBlob(null);
    setCroppedDataUrl(null);
    setPhotoUrl('');
    setPhotoPublicId('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!editingMember && !isValidPrefixFormat(effectivePrefix)) {
      setFormError('Prefix harus 2–8 huruf kapital atau angka tanpa spasi (contoh: BGR, JKT, BDG).');
      return;
    }
    if (!fullName.trim()) {
      setFormError('Nama lengkap anggota wajib diisi.');
      return;
    }
    if (!position.trim()) {
      setFormError('Position / Jabatan wajib diisi.');
      return;
    }
    if (!contact.trim()) {
      setFormError('Contact anggota wajib diisi.');
      return;
    }
    if (!unit.trim()) {
      setFormError('Unit airsoft wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      let finalPhotoUrl = photoUrl.trim();
      let finalPhotoPublicId = photoPublicId.trim();

      if (croppedBlob) {
        if (!cloudinaryReady) {
          throw new Error(
            'Anda memilih foto lokal baru, tetapi Cloudinary Cloud Name / Upload Preset belum dikonfigurasi di menu Pengaturan Aplikasi. Atur Cloudinary terlebih dahulu atau gunakan URL foto HTTPS.'
          );
        }
        setUploadingPhoto(true);
        const uploaded = await uploadImageToCloudinary({
          file: croppedBlob,
          cloudName: appSettings.cloudinaryCloudName,
          uploadPreset: appSettings.cloudinaryUploadPreset,
          folder: 'forkopas/members',
          maxSizeMb: 5,
          fileName: `member-${effectivePrefix}-${Date.now()}.jpg`,
        });
        finalPhotoUrl = uploaded.secureUrl;
        finalPhotoPublicId = uploaded.publicId;
        setUploadingPhoto(false);
      }

      if (editingMember) {
        await onUpdateMember(editingMember, {
          fullName: fullName.trim(),
          nickname: nickname.trim(),
          position: position.trim(),
          contact: contact.trim(),
          unit: unit.trim(),
          photoUrl: finalPhotoUrl,
          photoPublicId: finalPhotoPublicId,
          status,
        });
      } else {
        await onCreateMember({
          prefix: effectivePrefix,
          fullName: fullName.trim(),
          nickname: nickname.trim(),
          position: position.trim(),
          contact: contact.trim(),
          unit: unit.trim(),
          photoUrl: finalPhotoUrl,
          photoPublicId: finalPhotoPublicId,
          issuedDate,
          status,
        });
      }
    } catch (err) {
      setUploadingPhoto(false);
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan data anggota.';
      setFormError(msg);
      onNotify('error', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-neutral-800 pb-6">
        <div>
          {editingMember && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white mb-2 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Kembali ke Database Anggota
            </button>
          )}
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
            {editingMember ? 'Edit Data Anggota' : 'Tambah Anggota & Terbitkan KTA'}
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            {editingMember
              ? `Nomor KTA ${editingMember.ktaNumber} terkunci permanen dan tidak berubah saat diedit.`
              : 'Nomor urut 5 digit diterbitkan secara atomik melalui transaksi database Firestore.'}
          </p>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-md px-4 py-2.5 text-right shrink-0">
          <p className="text-xs text-neutral-400">
            {editingMember ? 'Nomor KTA Tetap' : 'Preview Nomor KTA Berikutnya'}
          </p>
          <p className="font-mono text-xl font-bold text-green-400 tabular-nums tracking-wider">
            {previewKtaNumber}
          </p>
        </div>
      </div>

      {formError && (
        <div className="flex items-start gap-2.5 bg-red-950/60 border border-red-800/80 rounded-md p-3.5 text-sm text-red-200">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <p>{formError}</p>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Form column */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-6 bg-neutral-900 border border-neutral-800 rounded-lg p-6 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Prefix Wilayah
              </label>
              <select
                value={prefix}
                disabled={Boolean(editingMember)}
                onChange={(e) => {
                  setPrefix(e.target.value);
                  setCustomPrefix('');
                }}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none disabled:opacity-60 rounded-md px-3 py-2.5 text-sm text-white"
              >
                {appSettings.availablePrefixes.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Atau Prefix Kustom
              </label>
              <input
                type="text"
                maxLength={8}
                disabled={Boolean(editingMember)}
                value={customPrefix}
                onChange={(e) => setCustomPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="mis. BDG / SBY"
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none disabled:opacity-60 rounded-md px-3 py-2.5 text-sm font-mono text-white placeholder:text-neutral-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Nama Lengkap <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nama sesuai KTP / anggota"
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2.5 text-sm text-white placeholder:text-neutral-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Nama Panggilan / Callsign
              </label>
              <input
                type="text"
                maxLength={60}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Opsional, tampil dalam kurung"
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2.5 text-sm text-white placeholder:text-neutral-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Position / Jabatan <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder="mis. MEMBER / KOORDINATOR"
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2.5 text-sm text-white placeholder:text-neutral-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Contact / Telepon <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="+62 8XX-XXXX-XXXX"
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2.5 text-sm text-white placeholder:text-neutral-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-300 mb-1.5">
              Unit Airsoft <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="mis. M416 Mod DMR"
              className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2.5 text-sm text-white placeholder:text-neutral-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Tanggal Penerbitan
              </label>
              <input
                type="date"
                disabled={Boolean(editingMember)}
                value={issuedDate}
                onChange={(e) => setIssuedDate(e.target.value)}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none disabled:opacity-60 rounded-md px-3 py-2.5 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Masa Berlaku
              </label>
              <input
                type="text"
                value="LIFE TIME"
                readOnly
                className="w-full bg-neutral-950/60 border border-neutral-800 rounded-md px-3 py-2.5 text-sm font-mono text-green-400 cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Status Anggota
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as MemberStatus)}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2.5 text-sm text-white"
              >
                <option value="active">Aktif</option>
                <option value="inactive">Nonaktif</option>
              </select>
            </div>
          </div>

          {/* Photo upload */}
          <div className="pt-4 border-t border-neutral-800 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-neutral-300">
                Foto Anggota (JPG / PNG / WebP · Maks. 5 MB)
              </label>
              {cloudinaryReady ? (
                <span className="inline-flex items-center gap-1 text-xs text-green-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Cloudinary siap
                </span>
              ) : (
                <span className="text-xs text-amber-400">Cloudinary belum diatur</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileSelect}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-100 text-xs font-medium rounded-md transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {croppedDataUrl || photoUrl ? 'Ganti Foto' : 'Unggah Foto'}
              </button>

              {rawFileUrl && (
                <button
                  type="button"
                  onClick={() => setCropOpen(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-medium rounded-md transition-colors cursor-pointer"
                >
                  <Crop className="w-3.5 h-3.5" />
                  Potong Ulang
                </button>
              )}

              {(croppedDataUrl || photoUrl) && (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-neutral-950 hover:bg-red-950/60 border border-neutral-800 text-red-400 text-xs font-medium rounded-md transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus Foto
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs text-neutral-400 mb-1">
                Atau masukkan URL foto HTTPS (mis. URL Cloudinary)
              </label>
              <input
                type="url"
                value={photoUrl}
                onChange={(e) => {
                  setPhotoUrl(e.target.value);
                  if (e.target.value) {
                    setCroppedBlob(null);
                    setCroppedDataUrl(null);
                  }
                }}
                placeholder="https://res.cloudinary.com/..."
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2 text-xs text-white placeholder:text-neutral-600"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-800">
            {editingMember && (
              <button
                type="button"
                onClick={onCancelEdit}
                disabled={saving}
                className="px-4 py-2.5 text-sm font-medium text-neutral-300 bg-neutral-800 hover:bg-neutral-700 rounded-md transition-colors cursor-pointer"
              >
                Batal
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-green-700 hover:bg-green-600 disabled:opacity-60 text-white text-sm font-medium rounded-md transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {uploadingPhoto
                ? 'Mengunggah Foto...'
                : saving
                  ? 'Menyimpan...'
                  : editingMember
                    ? 'Simpan Perubahan'
                    : 'Simpan & Terbitkan KTA'}
            </button>
          </div>
        </form>

        {/* Live Preview column */}
        <div className="xl:col-span-6 space-y-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-lg font-bold text-white tracking-wide">
                Live Preview KTA Depan
              </h2>
              <span className="font-mono text-xs text-neutral-400 tabular-nums">
                {previewKtaNumber}
              </span>
            </div>
            <KtaCanvasPreview
              side="front"
              input={{
                member: {
                  ktaNumber: previewKtaNumber.replace(/\?/g, '0'),
                  fullName: fullName || 'NAMA ANGGOTA',
                  nickname,
                  position: position || 'MEMBER',
                  contact: contact || '+62 8XX-XXXX-XXXX',
                  unit: unit || 'UNIT AIRSOFT',
                  photoUrl,
                },
                photoOverrideDataUrl: croppedDataUrl,
                design,
                appSettings,
              }}
            />
            <p className="text-xs text-neutral-500 mt-3 leading-relaxed">
              Barcode Code 128 otomatis dibuat dari nomor KTA lengkap. Masa berlaku selalu dicetak <span className="text-neutral-300 font-medium">LIFE TIME</span>.
            </p>
          </div>
        </div>
      </div>

      <PhotoCropModal
        open={cropOpen}
        fileUrl={rawFileUrl}
        aspectRatio={design.photoW / design.photoH}
        onCancel={() => setCropOpen(false)}
        onConfirm={handleCropConfirm}
      />
    </div>
  );
}
