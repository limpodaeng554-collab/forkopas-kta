import { useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import type { AuditLog, IssuedNumber } from '../types';

interface HistoryViewProps {
  issuedNumbers: IssuedNumber[];
  auditLogs: AuditLog[];
  loading: boolean;
  onRefresh: () => Promise<void>;
}

const ACTION_LABELS: Record<string, string> = {
  CREATE_MEMBER: 'Penerbitan KTA Baru',
  UPDATE_MEMBER: 'Edit Data Anggota',
  DEACTIVATE_MEMBER: 'Nonaktifkan Anggota',
  ACTIVATE_MEMBER: 'Aktifkan Anggota',
  DELETE_MEMBER: 'Hapus Anggota (Nomor Terkunci)',
  PRINT_CARD: 'Cetak Kartu KTA',
  EXPORT_PNG: 'Download PNG KTA',
  EXPORT_PDF: 'Download PDF KTA',
  UPDATE_DESIGN: 'Simpan Template Designer',
  RESET_DESIGN: 'Reset Desain Default',
  UPDATE_APP_SETTINGS: 'Update Pengaturan Aplikasi',
  ADMIN_LOGIN: 'Login Admin Pusat',
  ADD_ADMIN: 'Tambah / Aktifkan Admin',
  REMOVE_ADMIN: 'Nonaktifkan Admin',
};

function formatDateTime(ts: AuditLog['createdAt'] | IssuedNumber['issuedAt']): string {
  if (!ts) return '-';
  try {
    return ts.toDate().toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
}

export function HistoryView({ issuedNumbers, auditLogs, loading, onRefresh }: HistoryViewProps) {
  const [tab, setTab] = useState<'issued' | 'audit'>('issued');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const filteredIssued = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return issuedNumbers;
    return issuedNumbers.filter(
      (i) =>
        i.code.toLowerCase().includes(q) ||
        i.memberName.toLowerCase().includes(q) ||
        i.prefix.toLowerCase().includes(q)
    );
  }, [issuedNumbers, search]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.description.toLowerCase().includes(q) ||
        l.ktaNumber.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q) ||
        (ACTION_LABELS[l.action] || l.action).toLowerCase().includes(q)
    );
  }, [auditLogs, search]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-neutral-800 pb-6">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
            Riwayat Penerbitan &amp; Audit
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            Buku besar permanen seluruh nomor KTA yang pernah terbit dan log aktivitas administrator.
          </p>
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={handleRefresh}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-100 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Muat Ulang
        </button>
      </div>

      {/* Tabs & search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-neutral-900 border border-neutral-800 rounded-md w-fit">
          <button
            type="button"
            onClick={() => setTab('issued')}
            className={`px-4 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'issued' ? 'bg-red-600 text-white' : 'text-neutral-400 hover:text-white'
            }`}
          >
            Nomor KTA Terbit ({issuedNumbers.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`px-4 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'audit' ? 'bg-red-600 text-white' : 'text-neutral-400 hover:text-white'
            }`}
          >
            Log Aktivitas Admin ({auditLogs.length})
          </button>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tab === 'issued' ? 'Cari nomor atau nama...' : 'Cari aktivitas atau admin...'}
            className="w-full bg-neutral-900 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md pl-9 pr-3 py-2 text-xs text-white placeholder:text-neutral-600"
          />
        </div>
      </div>

      {/* Table Content */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-8 text-sm text-neutral-400">Memuat riwayat...</div>
        ) : tab === 'issued' ? (
          filteredIssued.length === 0 ? (
            <div className="p-8 text-center text-sm text-neutral-500">
              Belum ada nomor KTA yang tercatat.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-neutral-400 border-b border-neutral-800 bg-neutral-950/50">
                  <tr>
                    <th className="px-4 py-3 font-medium">Urut</th>
                    <th className="px-4 py-3 font-medium">Nomor KTA</th>
                    <th className="px-4 py-3 font-medium">Prefix</th>
                    <th className="px-4 py-3 font-medium">Pemegang</th>
                    <th className="px-4 py-3 font-medium">Status Nomor</th>
                    <th className="px-4 py-3 font-medium text-right">Diterbitkan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/80">
                  {filteredIssued.map((row) => (
                    <tr key={row.id} className="hover:bg-neutral-800/40 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs text-neutral-400 tabular-nums">
                        {row.id}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-white tabular-nums">
                        {row.code}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-neutral-300">
                        {row.prefix}
                      </td>
                      <td className="px-4 py-3 text-xs text-neutral-200">{row.memberName}</td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <span
                          className={
                            row.status === 'active'
                              ? 'text-green-400 font-medium'
                              : row.status === 'inactive'
                                ? 'text-amber-400'
                                : 'text-red-400'
                          }
                        >
                          {row.status === 'active'
                            ? 'Aktif'
                            : row.status === 'inactive'
                              ? 'Nonaktif'
                              : 'Dihapus (Terkunci)'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-neutral-400 text-right tabular-nums whitespace-nowrap">
                        {formatDateTime(row.issuedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-500">
            Belum ada log aktivitas yang tercatat.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-neutral-400 border-b border-neutral-800 bg-neutral-950/50">
                <tr>
                  <th className="px-4 py-3 font-medium">Waktu</th>
                  <th className="px-4 py-3 font-medium">Aksi</th>
                  <th className="px-4 py-3 font-medium">KTA</th>
                  <th className="px-4 py-3 font-medium">Keterangan</th>
                  <th className="px-4 py-3 font-medium text-right">Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-neutral-800/40 transition-colors">
                    <td className="px-4 py-3 text-xs text-neutral-400 tabular-nums whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-neutral-100 whitespace-nowrap">
                      {ACTION_LABELS[log.action] || log.action}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-neutral-300 tabular-nums whitespace-nowrap">
                      {log.ktaNumber || '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-neutral-300 min-w-[220px]">
                      {log.description}
                    </td>
                    <td className="px-4 py-3 text-xs text-neutral-500 text-right whitespace-nowrap">
                      {log.actorEmail || log.actorUid.slice(0, 8)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
