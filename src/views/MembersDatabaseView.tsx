import { useMemo, useState } from 'react';
import {
  Search,
  Printer,
  Edit3,
  Trash2,
  Power,
  Eye,
  X,
  UserPlus,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import type { AppSettings, Member, MemberStatus } from '../types';

interface MembersDatabaseViewProps {
  members: Member[];
  appSettings: AppSettings;
  loading: boolean;
  onAddNew: () => void;
  onEdit: (member: Member) => void;
  onGenerate: (member: Member) => void;
  onToggleStatus: (member: Member, nextStatus: MemberStatus) => Promise<void>;
  onDelete: (member: Member) => Promise<void>;
}

export function MembersDatabaseView({
  members,
  appSettings,
  loading,
  onAddNew,
  onEdit,
  onGenerate,
  onToggleStatus,
  onDelete,
}: MembersDatabaseViewProps) {
  const [search, setSearch] = useState('');
  const [prefixFilter, setPrefixFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [detailMember, setDetailMember] = useState<Member | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const prefixOptions = useMemo(() => {
    const set = new Set<string>(appSettings.availablePrefixes);
    members.forEach((m) => set.add(m.prefix));
    return Array.from(set).sort();
  }, [appSettings.availablePrefixes, members]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (prefixFilter !== 'ALL' && m.prefix !== prefixFilter) return false;
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.nickname.toLowerCase().includes(q) ||
        m.ktaNumber.toLowerCase().includes(q) ||
        m.unit.toLowerCase().includes(q) ||
        m.contact.toLowerCase().includes(q)
      );
    });
  }, [members, search, prefixFilter, statusFilter]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await onDelete(deleteTarget);
      if (detailMember?.id === deleteTarget.id) setDetailMember(null);
      setDeleteTarget(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusToggle = async (member: Member) => {
    setBusyId(member.id);
    try {
      const next: MemberStatus = member.status === 'active' ? 'inactive' : 'active';
      await onToggleStatus(member, next);
      if (detailMember?.id === member.id) {
        setDetailMember({ ...detailMember, status: next });
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-neutral-800 pb-6">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
            Database Anggota
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            Cari, filter, kelola status, dan cetak ulang KTA resmi anggota FORKOPAS.
          </p>
        </div>

        <button
          type="button"
          onClick={onAddNew}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          Tambah Anggota
        </button>
      </div>

      {/* Filters bar */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-4 flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, panggilan, nomor KTA, atau unit..."
            className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md pl-9 pr-3 py-2 text-sm text-white placeholder:text-neutral-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={prefixFilter}
            onChange={(e) => setPrefixFilter(e.target.value)}
            aria-label="Filter prefix"
            className="bg-neutral-950 border border-neutral-800 focus:border-red-600 focus:outline-none rounded-md px-3 py-2 text-sm text-white"
          >
            <option value="ALL">Semua Prefix</option>
            {prefixOptions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-neutral-950 border border-neutral-800 rounded-md">
            {(['all', 'active', 'inactive'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === s
                    ? 'bg-neutral-800 text-white'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {s === 'all' ? 'Semua' : s === 'active' ? 'Aktif' : 'Nonaktif'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Results count */}
      <p className="text-xs text-neutral-400 tabular-nums">
        Menampilkan <span className="text-white font-medium">{filtered.length}</span> dari{' '}
        <span className="text-white font-medium">{members.length}</span> anggota tersimpan
      </p>

      {/* Table */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-8 text-sm text-neutral-400">Memuat database anggota...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-neutral-400 mb-4">
              {members.length === 0
                ? 'Database anggota masih kosong.'
                : 'Tidak ada anggota yang cocok dengan pencarian atau filter.'}
            </p>
            {members.length === 0 && (
              <button
                type="button"
                onClick={onAddNew}
                className="inline-flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-medium rounded-md transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Tambah Anggota Pertama
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-neutral-400 border-b border-neutral-800 bg-neutral-950/50">
                <tr>
                  <th className="px-4 py-3 font-medium">Nomor KTA</th>
                  <th className="px-4 py-3 font-medium">Anggota</th>
                  <th className="px-4 py-3 font-medium hidden md:table-cell">Position</th>
                  <th className="px-4 py-3 font-medium hidden lg:table-cell">Unit</th>
                  <th className="px-4 py-3 font-medium hidden xl:table-cell">Contact</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80">
                {filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-neutral-800/40 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-white whitespace-nowrap tabular-nums">
                      {m.ktaNumber}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {m.photoUrl ? (
                          <img
                            src={m.photoUrl}
                            alt={m.fullName}
                            referrerPolicy="no-referrer"
                            className="w-9 h-10 object-cover rounded-sm border border-neutral-700 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-10 rounded-sm bg-neutral-800 border border-neutral-700 flex items-center justify-center text-[10px] text-neutral-500 shrink-0">
                            N/A
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-medium text-white truncate max-w-[200px]">
                            {m.fullName}
                          </div>
                          <div className="text-xs text-neutral-500 truncate">
                            {m.nickname || m.prefix} · {m.expiryDate}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-neutral-300 hidden md:table-cell">
                      {m.position}
                    </td>
                    <td className="px-4 py-3 text-xs text-neutral-300 hidden lg:table-cell">
                      {m.unit}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-neutral-300 hidden xl:table-cell tabular-nums">
                      {m.contact}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <span
                        className={
                          m.status === 'active'
                            ? 'text-green-400 font-medium'
                            : 'text-neutral-500'
                        }
                      >
                        {m.status === 'active' ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailMember(m)}
                          title="Lihat detail"
                          aria-label={`Detail ${m.fullName}`}
                          className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded transition-colors cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onGenerate(m)}
                          title="Cetak / Download KTA"
                          aria-label={`Cetak KTA ${m.fullName}`}
                          className="p-1.5 text-green-400 hover:text-green-300 hover:bg-neutral-800 rounded transition-colors cursor-pointer"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEdit(m)}
                          title="Edit anggota"
                          aria-label={`Edit ${m.fullName}`}
                          className="p-1.5 text-neutral-300 hover:text-white hover:bg-neutral-800 rounded transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() => handleStatusToggle(m)}
                          title={m.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}
                          aria-label={m.status === 'active' ? `Nonaktifkan ${m.fullName}` : `Aktifkan ${m.fullName}`}
                          className="p-1.5 text-amber-400 hover:text-amber-300 hover:bg-neutral-800 rounded transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Power className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() => setDeleteTarget(m)}
                          title="Hapus anggota"
                          aria-label={`Hapus ${m.fullName}`}
                          className="p-1.5 text-red-400 hover:text-red-300 hover:bg-neutral-800 rounded transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Member Detail Modal */}
      {detailMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-neutral-900 border border-neutral-800 rounded-lg p-6">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <p className="font-mono text-xs text-green-400 tabular-nums">
                  {detailMember.ktaNumber}
                </p>
                <h2 className="font-display text-2xl font-bold text-white tracking-wide mt-0.5">
                  {detailMember.fullName}
                </h2>
                {detailMember.nickname && (
                  <p className="text-xs text-neutral-400">({detailMember.nickname})</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailMember(null)}
                aria-label="Tutup detail"
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-5 mb-6">
              {detailMember.photoUrl ? (
                <img
                  src={detailMember.photoUrl}
                  alt={detailMember.fullName}
                  referrerPolicy="no-referrer"
                  className="w-32 h-38 object-cover rounded-sm border-2 border-white shrink-0"
                />
              ) : (
                <div className="w-32 h-38 bg-neutral-800 border border-neutral-700 rounded-sm flex items-center justify-center text-xs text-neutral-500 shrink-0">
                  Tanpa Foto
                </div>
              )}

              <dl className="grid grid-cols-1 gap-2.5 text-xs flex-1">
                <div>
                  <dt className="text-neutral-500">Position / Jabatan</dt>
                  <dd className="text-neutral-100 font-medium">{detailMember.position}</dd>
                </div>
                <div>
                  <dt className="text-neutral-500">Contact</dt>
                  <dd className="text-neutral-100 font-mono">{detailMember.contact}</dd>
                </div>
                <div>
                  <dt className="text-neutral-500">Unit</dt>
                  <dd className="text-neutral-100 font-medium">{detailMember.unit}</dd>
                </div>
                <div>
                  <dt className="text-neutral-500">Tanggal Terbit · Masa Berlaku</dt>
                  <dd className="text-neutral-100 tabular-nums">
                    {detailMember.issuedDate} · LIFE TIME
                  </dd>
                </div>
                <div>
                  <dt className="text-neutral-500">Status</dt>
                  <dd
                    className={
                      detailMember.status === 'active'
                        ? 'text-green-400 font-medium'
                        : 'text-neutral-400 font-medium'
                    }
                  >
                    {detailMember.status === 'active' ? 'Aktif' : 'Nonaktif'}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-neutral-800">
              <button
                type="button"
                onClick={() => {
                  const m = detailMember;
                  setDetailMember(null);
                  onEdit(m);
                }}
                className="px-3.5 py-2 text-xs font-medium bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-md cursor-pointer"
              >
                Edit Data
              </button>
              <button
                type="button"
                onClick={() => {
                  const m = detailMember;
                  setDetailMember(null);
                  onGenerate(m);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-green-700 hover:bg-green-600 text-white rounded-md cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Buka Generator KTA
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Data Anggota?"
        description={
          deleteTarget
            ? `Data ${deleteTarget.fullName} (${deleteTarget.ktaNumber}) akan dihapus dari daftar aktif. Nomor KTA ${deleteTarget.ktaNumber} TETAP terkunci di riwayat permanen dan counter global TIDAK berkurang.`
            : ''
        }
        confirmLabel="Ya, Hapus Anggota"
        danger
        loading={Boolean(busyId)}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
