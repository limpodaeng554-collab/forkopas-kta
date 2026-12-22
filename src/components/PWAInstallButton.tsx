import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  className?: string;
  compact?: boolean;
}

export function PWAInstallButton({ className = '', compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-md bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-100 font-medium transition-colors cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'w-full px-3 py-2 text-xs'
        } ${className}`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Install Aplikasi</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-md bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-100 font-medium transition-colors cursor-pointer ${
            compact ? 'px-2.5 py-1.5 text-xs' : 'w-full px-3 py-2 text-xs'
          } ${className}`}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Install di iOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-sm rounded-lg bg-neutral-900 border border-neutral-800 p-6 text-neutral-100">
              <div className="flex items-start justify-between gap-3 mb-3">
                <h3 className="font-display text-xl font-bold text-white">
                  Install di iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Tutup panduan install"
                  className="text-neutral-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-xs text-neutral-300 leading-relaxed list-decimal list-inside mb-5">
                <li>
                  Ketuk tombol <strong className="text-white">Share</strong> di bilah Safari.
                </li>
                <li>
                  Gulir ke bawah lalu pilih <strong className="text-white">Add to Home Screen</strong>.
                </li>
                <li>
                  Ketuk <strong className="text-white">Add</strong> untuk menambahkan ikon FORKOPAS KTA.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-md bg-red-600 hover:bg-red-700 py-2 text-xs font-medium text-white cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
