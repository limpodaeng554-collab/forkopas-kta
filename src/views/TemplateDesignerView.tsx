import React, { useEffect, useState } from 'react';
import { Save, RotateCcw, Upload, X } from 'lucide-react';
import { KtaCanvasPreview } from '../components/KtaCanvasPreview';
import { ConfirmModal } from '../components/ConfirmModal';
import { DEFAULT_DESIGN_SETTINGS } from '../lib/defaults';
import { uploadImageToCloudinary, validateImageFile } from '../services/cloudinaryService';
import type { AppSettings, DesignSettings, Member } from '../types';

interface TemplateDesignerViewProps {
  design: DesignSettings;
  appSettings: AppSettings;
  sampleMember: Member | null;
  onSaveDesign: (next: DesignSettings, isReset?: boolean) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

type AssetKey =
  | 'frontLogoUrl'
  | 'frontWordmarkUrl'
  | 'backLogoUrl'
  | 'backWordmarkUrl'
  | 'frontBgUrl'
  | 'backBgUrl';

const ASSET_SLOTS: { key: AssetKey; label: string; hint: string; maxMb: number }[] = [
  { key: 'frontLogoUrl', label: 'Logo Bulat Depan (Lambang Utama)', hint: 'Kosong = logo asli template · Upload untuk mengganti (Maks. 3 MB)', maxMb: 3 },
  { key: 'frontWordmarkUrl', label: 'Logo Tulisan Depan', hint: 'Kosong = tulisan asli template · Upload untuk mengganti (Maks. 3 MB)', maxMb: 3 },
  { key: 'backLogoUrl', label: 'Logo Bulat Belakang', hint: 'PNG transparan · Maks. 3 MB', maxMb: 3 },
  { key: 'backWordmarkUrl', label: 'Logo Tulisan Belakang', hint: 'PNG transparan · Maks. 3 MB', maxMb: 3 },
  { key: 'frontBgUrl', label: 'Background Depan', hint: 'Kosong = template asli FORKOPAS · 1125×675 px (Maks. 5 MB)', maxMb: 5 },
  { key: 'backBgUrl', label: 'Background Belakang', hint: 'Kosong = template bersih tanpa teks agar teks Pengaturan Aplikasi dinamis · Maks. 5 MB', maxMb: 5 },
];

interface SliderNumberFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
}

function normalizeNumericValue(raw: number, min: number, max: number, step: number): number {
  const clamped = Math.min(max, Math.max(min, raw));
  if (Number.isInteger(step)) {
    return Math.round(clamped);
  }
  const decimals = (step.toString().split('.')[1] || '').length;
  return Number(clamped.toFixed(Math.max(2, decimals)));
}

function SliderNumberField({
  label,
  value,
  min,
  max,
  step = 1,
  unit = 'px',
  onChange,
}: SliderNumberFieldProps) {
  const safeValue = Number.isFinite(value)
    ? normalizeNumericValue(value, min, max, step)
    : min;

  const [inputText, setInputText] = useState<string>(() => String(safeValue));
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setInputText(String(safeValue));
    }
  }, [safeValue, isFocused]);

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const parsed = parseFloat(e.target.value);
    if (!Number.isFinite(parsed)) return;
    const normalized = normalizeNumericValue(parsed, min, max, step);
    setInputText(String(normalized));
    onChange(normalized);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setInputText(raw);
    if (raw.trim() === '') return;

    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    if (parsed >= min && parsed <= max) {
      const normalized = Number.isInteger(step)
        ? Math.round(parsed)
        : Number(parsed.toFixed(Math.max(2, (step.toString().split('.')[1] || '').length)));
      onChange(normalized);
    }
  };

  const commitInput = () => {
    const trimmed = inputText.trim();
    if (trimmed === '') {
      setInputText(String(safeValue));
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setInputText(String(safeValue));
      return;
    }
    const normalized = normalizeNumericValue(parsed, min, max, step);
    setInputText(String(normalized));
    onChange(normalized);
  };

  const handleBlur = () => {
    setIsFocused(false);
    commitInput();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitInput();
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setInputText(String(safeValue));
      e.currentTarget.blur();
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="text-neutral-300">{label}</span>
        <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
          {min}–{max}
          {unit}
        </span>
      </div>
      <div className="flex items-center gap-2.5">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={safeValue}
          onChange={handleSliderChange}
          aria-label={label}
          className="flex-1 min-w-0 accent-red-600 cursor-pointer"
        />
        <div className="flex items-center shrink-0 bg-neutral-950 border border-neutral-800 focus-within:border-red-600 rounded px-2 py-1 transition-colors">
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={inputText}
            onFocus={() => setIsFocused(true)}
            onChange={handleInputChange}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            aria-label={`${label} (input angka)`}
            className="w-14 bg-transparent text-right font-mono text-xs text-neutral-100 tabular-nums focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
          {unit && (
            <span className="text-[11px] font-mono text-neutral-500 ml-1 select-none">
              {unit}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function TemplateDesignerView({
  design,
  appSettings,
  sampleMember,
  onSaveDesign,
  onNotify,
}: TemplateDesignerViewProps) {
  const [draft, setDraft] = useState<DesignSettings>(design);
  const [activeTab, setActiveTab] = useState<'assets' | 'front' | 'back'>('assets');
  const [uploadingKey, setUploadingKey] = useState<AssetKey | null>(null);
  const [saving, setSaving] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => {
    setDraft(design);
  }, [design]);

  const setNum = (key: keyof DesignSettings, value: number, min: number, max: number) => {
    if (!Number.isFinite(value)) return;
    const clamped = Math.min(max, Math.max(min, value));
    setDraft((prev) => ({ ...prev, [key]: clamped }));
  };

  const handleAssetUpload = async (
    key: AssetKey,
    e: React.ChangeEvent<HTMLInputElement>,
    maxMb: number
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      validateImageFile(file, maxMb);
      setUploadingKey(key);
      const uploaded = await uploadImageToCloudinary({
        file,
        cloudName: appSettings.cloudinaryCloudName,
        uploadPreset: appSettings.cloudinaryUploadPreset,
        folder: 'forkopas/templates',
        maxSizeMb: maxMb,
      });
      setDraft((prev) => ({ ...prev, [key]: uploaded.secureUrl }));
      onNotify('success', 'Aset berhasil diunggah ke Cloudinary. Klik "Simpan Desain" untuk menerapkan.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengunggah aset.');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveDesign(draft, false);
    } finally {
      setSaving(false);
    }
  };

  const handleResetConfirm = async () => {
    setSaving(true);
    try {
      const defaults = { ...DEFAULT_DESIGN_SETTINGS };
      setDraft(defaults);
      await onSaveDesign(defaults, true);
      setResetOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const previewMember = sampleMember
    ? {
        ktaNumber: sampleMember.ktaNumber,
        fullName: sampleMember.fullName,
        nickname: sampleMember.nickname,
        position: sampleMember.position,
        contact: sampleMember.contact,
        unit: sampleMember.unit,
        photoUrl: sampleMember.photoUrl,
      }
    : {
        ktaNumber: 'BGR-01000',
        fullName: 'CONTOH ANGGOTA',
        nickname: 'OPERATOR',
        position: 'MEMBER',
        contact: '+62 812-0000-0000',
        unit: 'M416 Mod DMR',
        photoUrl: '',
      };

  const sliderField = (
    label: string,
    key: keyof DesignSettings,
    min: number,
    max: number,
    step = 1,
    unit = 'px'
  ) => (
    <SliderNumberField
      key={key}
      label={label}
      value={Number(draft[key])}
      min={min}
      max={max}
      step={step}
      unit={unit}
      onChange={(val) => setNum(key, val, min, max)}
    />
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-neutral-800 pb-6">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
            Template Designer
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            Ganti logo, tulisan, background, warna bingkai, serta atur posisi elemen kartu tanpa merusak template asli.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => setResetOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-medium rounded-md transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Default
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-4 py-2 bg-green-700 hover:bg-green-600 disabled:opacity-60 text-white text-xs font-medium rounded-md transition-colors cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Menyimpan...' : 'Simpan Desain'}
          </button>
        </div>
      </div>

      {/* Live Preview Top */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-lg font-bold text-white tracking-wide">
            Preview Langsung (Depan &amp; Belakang)
          </h2>
          <span className="text-xs text-neutral-400">
            Perubahan belum tersimpan ke database sampai Anda menekan Simpan Desain.
          </span>
        </div>
        <KtaCanvasPreview
          side="both"
          input={{ member: previewMember, design: draft, appSettings }}
        />
      </div>

      {/* Designer Controls Tabs */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-lg overflow-hidden">
        <div className="flex items-center gap-1 p-2 border-b border-neutral-800 bg-neutral-950/40 overflow-x-auto">
          {(
            [
              ['assets', 'Aset Logo & Background'],
              ['front', 'Posisi Elemen Depan'],
              ['back', 'Posisi Elemen Belakang'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-4 py-2 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === id ? 'bg-red-600 text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-6">
          {activeTab === 'assets' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {ASSET_SLOTS.map((slot) => (
                <div
                  key={slot.key}
                  className="bg-neutral-950 border border-neutral-800 rounded-md p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-white">{slot.label}</p>
                      <p className="text-xs text-neutral-500">{slot.hint}</p>
                    </div>
                    {draft[slot.key] && (
                      <button
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, [slot.key]: '' }))}
                        title="Kembali ke aset default"
                        className="text-neutral-400 hover:text-red-400 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-100 text-xs font-medium rounded cursor-pointer whitespace-nowrap">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingKey === slot.key ? 'Mengunggah...' : 'Upload Cloudinary'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        disabled={uploadingKey !== null}
                        onChange={(e) => handleAssetUpload(slot.key, e, slot.maxMb)}
                      />
                    </label>
                    <input
                      type="url"
                      value={draft[slot.key]}
                      onChange={(e) => setDraft((prev) => ({ ...prev, [slot.key]: e.target.value }))}
                      placeholder="Kosong = aset default"
                      className="flex-1 min-w-0 bg-neutral-900 border border-neutral-800 focus:border-red-600 focus:outline-none rounded px-2.5 py-1.5 text-xs text-white placeholder:text-neutral-600"
                    />
                  </div>
                </div>
              ))}

              <div className="bg-neutral-950 border border-neutral-800 rounded-md p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-white">Warna Bingkai Kartu</p>
                  <p className="text-xs text-neutral-500">Default hijau khas FORKOPAS (#148f00)</p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draft.borderColor}
                    onChange={(e) => setDraft((prev) => ({ ...prev, borderColor: e.target.value }))}
                    className="w-9 h-9 bg-transparent border border-neutral-700 rounded cursor-pointer"
                  />
                  <span className="font-mono text-xs text-neutral-300">{draft.borderColor}</span>
                </div>
              </div>

              <div className="bg-neutral-950 border border-neutral-800 rounded-md p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-white">Watermark Emblem Kiri (Depan)</p>
                  <p className="text-xs text-neutral-500">Menampilkan logo bulat samar di latar kiri kartu depan</p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.showWatermark}
                  onChange={(e) => setDraft((prev) => ({ ...prev, showWatermark: e.target.checked }))}
                  className="w-5 h-5 accent-green-600 cursor-pointer"
                />
              </div>
            </div>
          )}

          {activeTab === 'front' && (
            <div className="space-y-5">
              {!draft.frontBgUrl.trim() && (
                <p className="text-xs text-neutral-400 bg-neutral-950 border border-neutral-800 rounded-md px-3.5 py-2.5">
                  Sedang menggunakan template depan asli FORKOPAS. Bingkai hijau, watermark, logo bulat, dan tulisan bawah dipertahankan dari desain asli agar tidak bertumpuk (akan mengikuti slider jika Anda mengunggah aset/background pengganti).
                </p>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-white pb-2 border-b border-neutral-800">
                  Foto Anggota
                </h3>
                {sliderField('Posisi X', 'photoX', 40, 500)}
                {sliderField('Posisi Y', 'photoY', 40, 400)}
                {sliderField('Lebar Foto', 'photoW', 120, 400)}
                {sliderField('Tinggi Foto', 'photoH', 140, 440)}
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-white pb-2 border-b border-neutral-800">
                  Barcode Code 128
                </h3>
                {sliderField('Posisi X', 'barcodeX', 40, 500)}
                {sliderField('Posisi Y', 'barcodeY', 250, 560)}
                {sliderField('Lebar Barcode', 'barcodeW', 160, 500)}
                {sliderField('Tinggi Barcode', 'barcodeH', 55, 180)}
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-white pb-2 border-b border-neutral-800">
                  Teks Informasi Anggota
                </h3>
                {sliderField('Posisi X', 'textX', 260, 720)}
                {sliderField('Posisi Y', 'textY', 50, 260)}
                {sliderField('Skala Huruf', 'textScale', 0.65, 1.35, 0.02, '×')}
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-white pb-2 border-b border-neutral-800">
                  Logo Bulat Depan (Lambang Utama)
                </h3>
                {sliderField('Posisi X', 'frontLogoX', 500, 980)}
                {sliderField('Posisi Y', 'frontLogoY', 80, 520)}
                {sliderField('Ukuran Logo', 'frontLogoSize', 80, 300)}
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-white pb-2 border-b border-neutral-800">
                  Logo Tulisan Depan
                </h3>
                {sliderField('Posisi X', 'frontWordmarkX', 400, 900)}
                {sliderField('Posisi Y', 'frontWordmarkY', 420, 620)}
                {sliderField('Lebar Tulisan', 'frontWordmarkW', 160, 540)}
              </div>
              </div>
            </div>
          )}

          {activeTab === 'back' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-2xl">
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-white pb-2 border-b border-neutral-800">
                  Logo Bulat Belakang
                </h3>
                {sliderField('Posisi X', 'backLogoX', 250, 650)}
                {sliderField('Posisi Y', 'backLogoY', 80, 380)}
                {sliderField('Ukuran Logo', 'backLogoSize', 100, 320)}
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-white pb-2 border-b border-neutral-800">
                  Logo Tulisan Belakang
                </h3>
                {sliderField('Posisi X', 'backWordmarkX', 150, 550)}
                {sliderField('Posisi Y', 'backWordmarkY', 260, 520)}
                {sliderField('Lebar Tulisan', 'backWordmarkW', 180, 600)}
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={resetOpen}
        title="Kembalikan Desain Default?"
        description="Seluruh kustomisasi logo, background, warna bingkai, dan posisi elemen akan dikembalikan ke desain referensi FORKOPAS awal."
        confirmLabel="Ya, Reset Default"
        danger
        loading={saving}
        onConfirm={handleResetConfirm}
        onCancel={() => setResetOpen(false)}
      />
    </div>
  );
}
