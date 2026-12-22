import React from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';
import { extractFriendlyFirestoreError } from '../lib/firebase';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): State {
    return {
      hasError: true,
      message: extractFriendlyFirestoreError(error),
    };
  }

  componentDidCatch(error: unknown): void {
    console.error('Unhandled UI Error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-neutral-950 text-neutral-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-neutral-900 border border-neutral-800 rounded-lg p-8 text-center">
            <ShieldAlert className="w-10 h-10 text-red-500 mx-auto mb-4" />
            <h1 className="font-display text-2xl font-bold tracking-wide text-white mb-2">
              Terjadi Gangguan Aplikasi
            </h1>
            <p className="text-sm text-neutral-400 mb-6">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-md transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
