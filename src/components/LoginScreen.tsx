import React, { useState } from 'react';
import { Eye, EyeOff, Lock, AlertCircle, CheckCircle2, Mail } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DEFAULT_ASSET_PATHS, assetPath } from '../lib/defaults';

export function LoginScreen() {
  const { loginWithEmail, loginWithGoogle, sendResetPassword, authError, clearAuthError } =
    useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  const errorText = localError || authError;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setResetMessage(null);
    clearAuthError();
    setSubmitting(true);
    try {
      await loginWithEmail(email, password);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Login gagal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setLocalError(null);
    setResetMessage(null);
    clearAuthError();
    setGoogleBusy(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Login Google gagal.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleReset = async () => {
    setLocalError(null);
    setResetMessage(null);
    try {
      await sendResetPassword(email);
      setResetMessage('Tautan reset password telah dikirim ke email Anda.');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Gagal mengirim email reset password.');
    }
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 grid grid-cols-1 lg:grid-cols-12">
      {/* Left Brand Showcase */}
      <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden bg-black border-r border-neutral-800 flex-col justify-between p-12">
        <img
          src={assetPath(DEFAULT_ASSET_PATHS.frontBg)}
          alt="FORKOPAS Tactical Background"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/60" />

        <div className="relative z-10 flex items-center gap-4">
          <img
            src={assetPath(DEFAULT_ASSET_PATHS.logo)}
            alt="Logo FORKOPAS Indonesia"
            className="w-14 h-14 object-contain"
          />
          <div>
            <p className="font-display text-2xl font-bold tracking-wide text-white leading-none">
              FORKOPAS INDONESIA
            </p>
            <p className="text-xs text-neutral-300 mt-1">
              Forum Komunikasi Operator Airsoft Spring Indonesia
            </p>
          </div>
        </div>

        <div className="relative z-10 max-w-lg">
          <p className="text-xs font-medium text-green-500 mb-3">
            Akses Khusus Admin Pusat
          </p>
          <h1 className="font-display text-5xl font-bold text-white leading-[1.05] tracking-tight mb-4 text-balance">
            Member Card Generator &amp; Registry
          </h1>
          <p className="text-sm text-neutral-300 leading-relaxed mb-8">
            Sistem resmi pengelolaan database anggota, penomoran KTA global atomik berformat PREFIX-XXXXX, barcode Code 128, serta pencetakan kartu depan dan belakang beresolusi tinggi.
          </p>
          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-neutral-800">
            <div>
              <p className="font-mono text-lg font-bold text-white tabular-nums">01000</p>
              <p className="text-xs text-neutral-400 mt-0.5">Nomor awal global</p>
            </div>
            <div>
              <p className="font-mono text-lg font-bold text-white tabular-nums">CODE 128</p>
              <p className="text-xs text-neutral-400 mt-0.5">Barcode terintegrasi</p>
            </div>
            <div>
              <p className="font-mono text-lg font-bold text-white tabular-nums">LIFE TIME</p>
              <p className="text-xs text-neutral-400 mt-0.5">Masa berlaku tetap</p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-neutral-500">
          Sekretariat Pusat · Bandung 40615 · Tidak tersedia pendaftaran publik
        </p>
      </div>

      {/* Right Login Form */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="flex lg:hidden items-center gap-3 mb-8">
            <img
              src={assetPath(DEFAULT_ASSET_PATHS.logo)}
              alt="Logo FORKOPAS Indonesia"
              className="w-12 h-12 object-contain"
            />
            <div>
              <p className="font-display text-xl font-bold text-white leading-tight">
                FORKOPAS INDONESIA
              </p>
              <p className="text-xs text-neutral-400">Member Card Generator</p>
            </div>
          </div>

          <div className="mb-8">
            <h2 className="font-display text-3xl font-bold text-white tracking-wide">
              Masuk Admin Pusat
            </h2>
            <p className="text-sm text-neutral-400 mt-1.5">
              Hanya administrator pusat terotorisasi yang dapat mengakses sistem ini.
            </p>
          </div>

          {errorText && (
            <div className="flex items-start gap-2.5 bg-red-950/60 border border-red-800/80 rounded-md p-3.5 mb-5 text-sm text-red-200">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <p className="leading-snug">{errorText}</p>
            </div>
          )}

          {resetMessage && (
            <div className="flex items-start gap-2.5 bg-green-950/60 border border-green-800/80 rounded-md p-3.5 mb-5 text-sm text-green-200">
              <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0 mt-0.5" />
              <p className="leading-snug">{resetMessage}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="admin-email"
                className="block text-xs font-medium text-neutral-300 mb-1.5"
              >
                Email Admin
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@forkopas.id"
                  className="w-full bg-neutral-900 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 transition-colors"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-medium text-neutral-300"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-xs text-neutral-400 hover:text-white transition-colors cursor-pointer"
                >
                  Lupa password?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-neutral-900 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-neutral-600 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || googleBusy}
              className="w-full bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-medium text-sm py-2.5 rounded-md transition-colors cursor-pointer"
            >
              {submitting ? 'Memverifikasi...' : 'Masuk dengan Email'}
            </button>
          </form>

          <div className="relative my-6 flex items-center">
            <div className="flex-1 border-t border-neutral-800" />
            <span className="px-3 text-xs text-neutral-500">atau</span>
            <div className="flex-1 border-t border-neutral-800" />
          </div>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={submitting || googleBusy}
            className="w-full bg-white hover:bg-neutral-100 disabled:opacity-60 text-neutral-900 font-medium text-sm py-2.5 rounded-md transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            {googleBusy ? 'Membuka Google...' : 'Masuk dengan Akun Google Admin'}
          </button>

          <p className="text-xs text-neutral-500 mt-6 leading-relaxed">
            Tidak tersedia pendaftaran akun baru. Untuk login Email &amp; Password, pastikan penyedia Email/Password telah diaktifkan di Firebase Console dan UID admin terdaftar pada koleksi Firestore <code className="font-mono text-neutral-400">/admins</code>.
          </p>
        </div>
      </div>
    </div>
  );
}
