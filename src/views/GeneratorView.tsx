import { useEffect, useRef, useState } from 'react';
import { Download, Printer, FileText, Image as ImageIcon, Layers } from 'lucide-react';
import { KtaCanvasPreview } from '../components/KtaCanvasPreview';
import {
  CARD_DIMENSIONS_MM,
  CARD_HEIGHT,
  CARD_WIDTH,
} from '../lib/defaults';
import {
  downloadCardPdf,
  downloadCardPng,
  renderBackCard,
  renderFrontCard,
} from '../services/cardRenderer';
import { logAuditEvent } from '../services/firestoreService';
import type { AppSettings, CardPrintPreset, DesignSettings, Member } from '../types';

interface GeneratorViewProps {
  members: Member[];
  selectedMember: Member | null;
  onSelectMember: (member: Member) => void;
  design: DesignSettings;
  appSettings: AppSettings;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function GeneratorView({
  members,
  selectedMember,
  onSelectMember,
  design,
  appSettings,
  onNotify,
}: GeneratorViewProps) {
  const [previewSide, setPreviewSide] = useState<'both' | 'front' | 'back'>('both');
  const [printPreset, setPrintPreset] = useState<CardPrintPreset>(appSettings.cardPrintPreset);
  const [busy, setBusy] = useState<string | null>(null);
  const printFrontRef = useRef<HTMLCanvasElement | null>(null);
  const printBackRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setPrintPreset(appSettings.cardPrintPreset);
  }, [appSettings.cardPrintPreset]);

  const activeMember: Member | null = selectedMember || members[0] || null;

  const renderInput = activeMember
    ? {
        member: {
          ktaNumber: activeMember.ktaNumber,
          fullName: activeMember.fullName,
          nickname: activeMember.nickname,
          position: activeMember.position,
          contact: activeMember.contact,
          unit: activeMember.unit,
          photoUrl: activeMember.photoUrl,
        },
        design,
        appSettings,
      }
    : null;

  // Keep hidden print canvases crisp
  useEffect(() => {
    if (!renderInput) return;
    if (printFrontRef.current) {
      void renderFrontCard(printFrontRef.current, renderInput, 2);
    }
    if (printBackRef.current) {
      void renderBackCard(printBackRef.current, renderInput, 2);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMember?.id, activeMember?.updatedAt, design, appSettings]);

  const handlePng = async (side: 'front' | 'back' | 'both') => {
    if (!renderInput || !activeMember) return;
    setBusy(`png-${side}`);
    try {
      await downloadCardPng(side, renderInput);
      void logAuditEvent({
        action: 'EXPORT_PNG',
        targetType: 'member',
        targetId: activeMember.id,
        ktaNumber: activeMember.ktaNumber,
        description: `Mengunduh PNG KTA (${side}) untuk ${activeMember.fullName}.`,
      });
      onNotify(
        'success',
        `PNG KTA ${activeMember.ktaNumber} (${side === 'front' ? 'Depan' : side === 'back' ? 'Belakang' : 'Gabungan'}) berhasil diunduh.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengekspor PNG.');
    } finally {
      setBusy(null);
    }
  };

  const handlePdf = async (mode: 'exact-pages' | 'a4-sheet') => {
    if (!renderInput || !activeMember) return;
    setBusy(`pdf-${mode}`);
    try {
      await downloadCardPdf(renderInput, printPreset, mode);
      void logAuditEvent({
        action: 'EXPORT_PDF',
        targetType: 'member',
        targetId: activeMember.id,
        ktaNumber: activeMember.ktaNumber,
        description: `Mengunduh PDF KTA (${mode}, ${printPreset}) untuk ${activeMember.fullName}.`,
      });
      onNotify('success', `PDF KTA ${activeMember.ktaNumber} berhasil dibuat.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membuat PDF.');
    } finally {
      setBusy(null);
    }
  };

  const handlePrint = async () => {
    if (!renderInput || !activeMember) return;
    setBusy('print');
    try {
      if (printFrontRef.current) await renderFrontCard(printFrontRef.current, renderInput, 2.5);
      if (printBackRef.current) await renderBackCard(printBackRef.current, renderInput, 2.5);
      void logAuditEvent({
        action: 'PRINT_CARD',
        targetType: 'member',
        targetId: activeMember.id,
        ktaNumber: activeMember.ktaNumber,
        description: `Mencetak KTA ${activeMember.ktaNumber} (${activeMember.fullName}).`,
      });
      window.print();
    } finally {
      setBusy(null);
    }
  };

  const dims = CARD_DIMENSIONS_MM[printPreset];

  return (
    <div className="space-y-6">
      <div className="border-b border-neutral-800 pb-6">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
          Buat &amp; Cetak KTA
        </h1>
        <p className="text-sm text-neutral-400 mt-1">
          Pratinjau beresolusi tinggi, barcode Code 128 otomatis, unduh PNG, PDF, atau cetak langsung.
        </p>
      </div>

      {!activeMember || !renderInput ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-10 text-center">
          <p className="text-sm text-neutral-400">
            Belum ada anggota tersimpan di database. Tambahkan anggota terlebih dahulu untuk membuat KTA.
          </p>
        </div>
      ) : (
        <>
          {/* Controls Bar */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-5">
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Pilih Anggota
              </label>
              <select
                value={activeMember.id}
                onChange={(e) => {
                  const found = members.find((m) => m.id === e.target.value);
                  if (found) onSelectMember(found);
                }}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2.5 text-sm text-white"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.ktaNumber} — {m.fullName} ({m.status === 'active' ? 'Aktif' : 'Nonaktif'})
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-4">
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Ukuran Cetak PDF
              </label>
              <select
                value={printPreset}
                onChange={(e) => setPrintPreset(e.target.value as CardPrintPreset)}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2.5 text-sm text-white"
              >
                <option value="reference">{CARD_DIMENSIONS_MM.reference.label}</option>
                <option value="id1">{CARD_DIMENSIONS_MM.id1.label}</option>
              </select>
            </div>

            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Mode Preview
              </label>
              <div className="flex items-center gap-1 p-1 bg-neutral-950 border border-neutral-800 rounded-md">
                {(['both', 'front', 'back'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setPreviewSide(s)}
                    className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                      previewSide === s
                        ? 'bg-neutral-800 text-white'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    {s === 'both' ? 'Gabungan' : s === 'front' ? 'Depan' : 'Belakang'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Preview Canvas */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-white tracking-wide">
                  {activeMember.fullName}
                </h2>
                <p className="text-xs text-neutral-400 font-mono">
                  {activeMember.ktaNumber} · {activeMember.position} · {activeMember.unit} · LIFE TIME
                </p>
              </div>
              <p className="text-xs text-neutral-500">
                Rasio asli: {CARD_WIDTH} × {CARD_HEIGHT} px · Cetak: {dims.width} × {dims.height} mm
              </p>
            </div>

            <KtaCanvasPreview side={previewSide} input={renderInput} />
          </div>

          {/* Export / Print Buttons */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handlePng('front')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-60 text-white text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <ImageIcon className="w-4 h-4" />
              {busy === 'png-front' ? 'Memproses...' : 'Download PNG Depan'}
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handlePng('back')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-60 text-white text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              {busy === 'png-back' ? 'Memproses...' : 'Download PNG Belakang'}
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handlePng('both')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-60 text-white text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-4 h-4" />
              {busy === 'png-both' ? 'Memproses...' : 'Download PNG Gabungan'}
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handlePdf('exact-pages')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              {busy === 'pdf-exact-pages' ? 'Membuat PDF...' : 'Download PDF Kartu'}
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handlePdf('a4-sheet')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-60 text-white text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              {busy === 'pdf-a4-sheet' ? 'Membuat PDF...' : 'PDF Lembar A4'}
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-green-700 hover:bg-green-600 disabled:opacity-60 text-white text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Cetak Kartu
            </button>
          </div>

          {/* Dedicated Print Surface (visible only in @media print) */}
          <div id="kta-print-area" className="hidden print:flex flex-col items-center gap-6">
            <canvas
              ref={printFrontRef}
              style={{ width: `${dims.width}mm`, height: `${dims.height}mm` }}
            />
            <canvas
              ref={printBackRef}
              style={{ width: `${dims.width}mm`, height: `${dims.height}mm` }}
            />
          </div>
        </>
      )}
    </div>
  );
}
