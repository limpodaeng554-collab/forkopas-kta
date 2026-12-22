import { ArrowRight, Printer, UserPlus, Database, History } from 'lucide-react';
import { formatKtaNumber } from '../lib/defaults';
import type { AuditLog, Member, NavSection } from '../types';

interface DashboardViewProps {
  stats: {
    totalMembers: number;
    activeMembers: number;
    inactiveMembers: number;
    totalIssued: number;
    nextSequence: number;
    lastIssuedCode: string | null;
  };
  defaultPrefix: string;
  recentMembers: Member[];
  recentLogs: AuditLog[];
  loading: boolean;
  onNavigate: (section: NavSection) => void;
  onOpenGenerator: (member: Member) => void;
}

const ACTION_LABELS: Record<string, string> = {
  CREATE_MEMBER: 'Penerbitan KTA',
  UPDATE_MEMBER: 'Edit Anggota',
  DEACTIVATE_MEMBER: 'Nonaktifkan',
  ACTIVATE_MEMBER: 'Aktifkan',
  DELETE_MEMBER: 'Hapus Anggota',
  PRINT_CARD: 'Cetak Kartu',
  EXPORT_PNG: 'Unduh PNG',
  EXPORT_PDF: 'Unduh PDF',
  UPDATE_DESIGN: 'Update Desain',
  RESET_DESIGN: 'Reset Desain',
  UPDATE_APP_SETTINGS: 'Pengaturan',
  ADMIN_LOGIN: 'Login Admin',
  ADD_ADMIN: 'Tambah Admin',
  REMOVE_ADMIN: 'Nonaktif Admin',
};

function formatDateTime(ts: AuditLog['createdAt']): string {
  if (!ts) return '-';
  try {
    return ts.toDate().toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
}

export function DashboardView({
  stats,
  defaultPrefix,
  recentMembers,
  recentLogs,
  loading,
  onNavigate,
  onOpenGenerator,
}: DashboardViewProps) {
  const nextCode = formatKtaNumber(defaultPrefix || 'BGR', stats.nextSequence);

  const metricCards = [
    { label: 'Total Anggota', value: stats.totalMembers, accent: 'text-white' },
    { label: 'Total KTA Diterbitkan', value: stats.totalIssued, accent: 'text-red-500' },
    { label: 'Anggota Aktif', value: stats.activeMembers, accent: 'text-green-500' },
    { label: 'Anggota Nonaktif', value: stats.inactiveMembers, accent: 'text-neutral-400' },
  ];

  return (
    <div className="space-y-8">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-neutral-800 pb-6">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
            Dashboard Admin Pusat
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            Ringkasan keanggotaan dan penomoran KTA global FORKOPAS Indonesia.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('add-member')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          Tambah Anggota Baru
        </button>
      </div>

      {/* 4 KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {metricCards.map((m) => (
          <div
            key={m.label}
            className="bg-neutral-900 border border-neutral-800 rounded-lg p-5"
          >
            <p className="text-xs text-neutral-400 mb-2">{m.label}</p>
            <p className={`font-display text-4xl font-bold tabular-nums leading-none ${m.accent}`}>
              {loading ? '—' : m.value.toLocaleString('id-ID')}
            </p>
          </div>
        ))}
      </div>

      {/* Next Global Number Strip + Quick Actions */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <p className="text-xs text-neutral-400 mb-1">Nomor KTA Global Berikutnya</p>
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums tracking-wider">
              {loading ? '—' : nextCode}
            </span>
            <span className="text-xs text-neutral-400">
              Terakhir diterbitkan:{' '}
              <span className="font-mono text-neutral-200">
                {stats.lastIssuedCode || 'Belum ada (mulai dari 01000)'}
              </span>
            </span>
          </div>
          <p className="text-xs text-neutral-500 mt-1.5">
            Counter atomik lintas seluruh prefix · Rentang 01000 s.d. 99999 · Nomor tidak pernah digunakan ulang.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('members')}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Database className="w-3.5 h-3.5" />
            Database Anggota
          </button>
          <button
            type="button"
            onClick={() => onNavigate('generator')}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Buat KTA
          </button>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <History className="w-3.5 h-3.5" />
            Riwayat
          </button>
        </div>
      </div>

      {/* Two column recent tables */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Recent Members */}
        <section className="xl:col-span-7 bg-neutral-900 border border-neutral-800 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-800">
            <h2 className="font-display text-lg font-bold text-white tracking-wide">
              Anggota Terbaru
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('members')}
              className="inline-flex items-center gap-1 text-xs text-neutral-400 hover:text-white transition-colors cursor-pointer"
            >
              Lihat semua
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {loading ? (
            <div className="p-6 text-sm text-neutral-500">Memuat data anggota...</div>
          ) : recentMembers.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-neutral-400 mb-4">
                Belum ada data anggota tersimpan. Nomor KTA pertama akan dimulai dari{' '}
                <span className="font-mono text-white">01000</span>.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('add-member')}
                className="inline-flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-medium rounded-md transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Daftarkan Anggota Pertama
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-neutral-400 border-b border-neutral-800 bg-neutral-950/40">
                  <tr>
                    <th className="px-5 py-3 font-medium">Nomor KTA</th>
                    <th className="px-4 py-3 font-medium">Nama</th>
                    <th className="px-4 py-3 font-medium hidden sm:table-cell">Unit</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/80">
                  {recentMembers.slice(0, 5).map((m) => (
                    <tr key={m.id} className="hover:bg-neutral-800/40 transition-colors">
                      <td className="px-5 py-3 font-mono text-xs text-white whitespace-nowrap tabular-nums">
                        {m.ktaNumber}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-neutral-100 truncate max-w-[180px]">
                          {m.fullName}
                        </div>
                        {m.nickname && (
                          <div className="text-xs text-neutral-500">{m.nickname}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-neutral-300 text-xs hidden sm:table-cell">
                        {m.unit}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <span
                          className={
                            m.status === 'active' ? 'text-green-400 font-medium' : 'text-neutral-500'
                          }
                        >
                          {m.status === 'active' ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenGenerator(m)}
                          className="text-xs font-medium text-red-400 hover:text-red-300 transition-colors cursor-pointer"
                        >
                          Buat KTA
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent Activity Logs */}
        <section className="xl:col-span-5 bg-neutral-900 border border-neutral-800 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-800">
            <h2 className="font-display text-lg font-bold text-white tracking-wide">
              Aktivitas Terakhir
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex items-center gap-1 text-xs text-neutral-400 hover:text-white transition-colors cursor-pointer"
            >
              Riwayat
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {loading ? (
            <div className="p-6 text-sm text-neutral-500">Memuat riwayat aktivitas...</div>
          ) : recentLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-neutral-500">
              Belum ada aktivitas yang tercatat.
            </div>
          ) : (
            <ul className="divide-y divide-neutral-800/80">
              {recentLogs.slice(0, 6).map((log) => (
                <li key={log.id} className="px-5 py-3.5">
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <span className="font-medium text-neutral-200">
                      {ACTION_LABELS[log.action] || log.action}
                      {log.ktaNumber ? (
                        <span className="text-neutral-400 font-mono"> · {log.ktaNumber}</span>
                      ) : null}
                    </span>
                    <span className="text-neutral-500 tabular-nums whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-400 leading-snug">{log.description}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
