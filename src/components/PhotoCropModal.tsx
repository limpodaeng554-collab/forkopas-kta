import React, { useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCw, X, Check } from 'lucide-react';

interface PhotoCropModalProps {
  open: boolean;
  fileUrl: string | null;
  aspectRatio: number; // width / height matching card photo box
  onCancel: () => void;
  onConfirm: (result: { blob: Blob; dataUrl: string }) => void;
}

export function PhotoCropModal({
  open,
  fileUrl,
  aspectRatio,
  onCancel,
  onConfirm,
}: PhotoCropModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });

  const cropW = 360;
  const cropH = Math.round(cropW / aspectRatio);

  useEffect(() => {
    if (!open || !fileUrl) {
      setImg(null);
      return;
    }
    const image = new Image();
    image.onload = () => {
      setImg(image);
      setZoom(1);
      setRotation(0);
      setOffset({ x: 0, y: 0 });
    };
    image.src = fileUrl;
  }, [open, fileUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !img) return;
    canvas.width = cropW;
    canvas.height = cropH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#171717';
    ctx.fillRect(0, 0, cropW, cropH);

    // Compute cover base scale
    const rotated = rotation % 180 !== 0;
    const iw = rotated ? img.height : img.width;
    const ih = rotated ? img.width : img.height;
    const baseScale = Math.max(cropW / iw, cropH / ih);
    const scale = baseScale * zoom;

    ctx.save();
    ctx.translate(cropW / 2 + offset.x, cropH / 2 + offset.y);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();

    // Subtle rule-of-thirds guide lines
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cropW / 3, 0);
    ctx.lineTo(cropW / 3, cropH);
    ctx.moveTo((cropW * 2) / 3, 0);
    ctx.lineTo((cropW * 2) / 3, cropH);
    ctx.moveTo(0, cropH / 3);
    ctx.lineTo(cropW, cropH / 3);
    ctx.moveTo(0, (cropH * 2) / 3);
    ctx.lineTo(cropW, (cropH * 2) / 3);
    ctx.stroke();
    ctx.restore();
  }, [img, zoom, rotation, offset, cropW, cropH]);

  if (!open || !fileUrl) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragging) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    setOffset({ x: dragStart.current.ox + dx, y: dragStart.current.oy + dy });
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const handleApply = () => {
    if (!img) return;
    const outW = 600;
    const outH = Math.round(outW / aspectRatio);
    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    const factor = outW / cropW;
    const rotated = rotation % 180 !== 0;
    const iw = rotated ? img.height : img.width;
    const ih = rotated ? img.width : img.height;
    const baseScale = Math.max(outW / iw, outH / ih);
    const scale = baseScale * zoom;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
    ctx.save();
    ctx.translate(outW / 2 + offset.x * factor, outH / 2 + offset.y * factor);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();

    const dataUrl = out.toDataURL('image/jpeg', 0.92);
    out.toBlob(
      (blob) => {
        if (blob) {
          onConfirm({ blob, dataUrl });
        }
      },
      'image/jpeg',
      0.92
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Potong dan sesuaikan foto anggota"
    >
      <div className="w-full max-w-lg bg-neutral-900 border border-neutral-800 rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white tracking-wide">
              Potong &amp; Sesuaikan Foto
            </h2>
            <p className="text-xs text-neutral-400">
              Seret foto untuk mengatur posisi wajah tepat di tengah bingkai.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup editor foto"
            className="text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex justify-center bg-neutral-950 border border-neutral-800 rounded-md p-4 mb-4">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="max-w-full h-auto border-2 border-white rounded-sm cursor-grab active:cursor-grabbing touch-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-2 flex-1 min-w-[200px]">
            <ZoomOut className="w-4 h-4 text-neutral-400 shrink-0" />
            <input
              type="range"
              min={1}
              max={3}
              step={0.02}
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              aria-label="Zoom foto"
              className="flex-1 accent-red-600 cursor-pointer"
            />
            <ZoomIn className="w-4 h-4 text-neutral-400 shrink-0" />
          </div>

          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Putar 90°
          </button>
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-neutral-300 bg-neutral-800 hover:bg-neutral-700 rounded-md transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-green-700 hover:bg-green-600 rounded-md transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            Gunakan Foto
          </button>
        </div>
      </div>
    </div>
  );
}
