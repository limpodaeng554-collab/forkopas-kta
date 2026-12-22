import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  UserPlus,
  Database,
  Printer,
  History,
  Palette,
  Settings,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { ToastStack, type ToastMessage } from './components/Toast';
import { DashboardView } from './views/DashboardView';
import { AddMemberView } from './views/AddMemberView';
import { MembersDatabaseView } from './views/MembersDatabaseView';
import { GeneratorView } from './views/GeneratorView';
import { HistoryView } from './views/HistoryView';
import { TemplateDesignerView } from './views/TemplateDesignerView';
import { SettingsView } from './views/SettingsView';
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_ASSET_PATHS,
  DEFAULT_DESIGN_SETTINGS,
  FIRST_KTA_NUMBER,
  assetPath,
} from './lib/defaults';
import { extractFriendlyFirestoreError } from './lib/firebase';
import {
  createMemberWithAtomicKta,
  deleteMemberKeepNumber,
  fetchAdmins,
  fetchAppSettings,
  fetchAuditLogs,
  fetchDashboardCounts,
  fetchDesignSettings,
  fetchIssuedNumbers,
  fetchMembers,
  saveAppSettings,
  saveDesignSettings,
  setMemberStatus,
  subscribeAppSettings,
  subscribeDesignSettings,
  toggleAdminActive,
  updateMemberData,
  upsertAdminUser,
} from './services/firestoreService';
import type {
  AdminUser,
  AppSettings,
  AuditLog,
  DesignSettings,
  IssuedNumber,
  Member,
  MemberFormInput,
  MemberStatus,
  NavSection,
} from './types';

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'add-member', label: 'Tambah Anggota', icon: UserPlus },
  { id: 'members', label: 'Database Anggota', icon: Database },
  { id: 'generator', label: 'Buat KTA', icon: Printer },
  { id: 'history', label: 'Riwayat Penerbitan', icon: History },
  { id: 'designer', label: 'Pengaturan Desain', icon: Palette },
  { id: 'settings', label: 'Pengaturan Aplikasi', icon: Settings },
];

function AdminShell() {
  const { user, authReady, isAuthorizedAdmin, logout } = useAuth();
  const [section, setSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [loadingData, setLoadingData] = useState(true);
  const [stats, setStats] = useState({
    totalMembers: 0,
    activeMembers: 0,
    inactiveMembers: 0,
    totalIssued: 0,
    nextSequence: FIRST_KTA_NUMBER,
    lastIssuedCode: null as string | null,
  });
  const [members, setMembers] = useState<Member[]>([]);
  const [issuedNumbers, setIssuedNumbers] = useState<IssuedNumber[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [design, setDesign] = useState<DesignSettings>(DEFAULT_DESIGN_SETTINGS);
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [admins, setAdmins] = useState<AdminUser[]>([]);

  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [selectedMemberForCard, setSelectedMemberForCard] = useState<Member | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshAll = useCallback(async () => {
    setLoadingData(true);
    try {
      const [counts, memberList, issuedList, logList, designCfg, appCfg, adminList] =
        await Promise.all([
          fetchDashboardCounts(),
          fetchMembers(250),
          fetchIssuedNumbers(300),
          fetchAuditLogs(150),
          fetchDesignSettings(),
          fetchAppSettings(),
          fetchAdmins(),
        ]);

      setStats(counts);
      setMembers(memberList);
      setIssuedNumbers(issuedList);
      setAuditLogs(logList);
      setDesign(designCfg);
      setAppSettings(appCfg);
      setAdmins(adminList);

      setSelectedMemberForCard((prev) => {
        if (!prev) return memberList[0] || null;
        return memberList.find((m) => m.id === prev.id) || memberList[0] || null;
      });
    } catch (err) {
      notify('error', extractFriendlyFirestoreError(err));
    } finally {
      setLoadingData(false);
    }
  }, [notify]);

  useEffect(() => {
    if (authReady && isAuthorizedAdmin && user) {
      void refreshAll();
    }
  }, [authReady, isAuthorizedAdmin, user, refreshAll]);

  // Keep appSettings and design synchronized with Firestore in real time
  useEffect(() => {
    if (!authReady || !isAuthorizedAdmin || !user) return;
    const unsubApp = subscribeAppSettings(
      (nextApp) => setAppSettings(nextApp),
      (err) => console.error('Realtime settings/app sync error:', err)
    );
    const unsubDesign = subscribeDesignSettings(
      (nextDesign) => setDesign(nextDesign),
      (err) => console.error('Realtime settings/design sync error:', err)
    );
    return () => {
      unsubApp();
      unsubDesign();
    };
  }, [authReady, isAuthorizedAdmin, user]);

  const navigate = (next: NavSection) => {
    if (next !== 'add-member') {
      setEditingMember(null);
    }
    setSection(next);
    setMobileMenuOpen(false);
  };

  const handleCreateMember = async (input: MemberFormInput) => {
    const created = await createMemberWithAtomicKta(input);
    notify('success', `KTA ${created.ktaNumber} berhasil diterbitkan untuk ${created.fullName}.`);
    await refreshAll();
    setSelectedMemberForCard(created);
    setSection('generator');
  };

  const handleUpdateMember = async (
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
  ) => {
    const updated = await updateMemberData(member, patch);
    notify('success', `Data ${updated.ktaNumber} (${updated.fullName}) berhasil diperbarui.`);
    setEditingMember(null);
    await refreshAll();
    setSelectedMemberForCard(updated);
    setSection('members');
  };

  const handleToggleStatus = async (member: Member, nextStatus: MemberStatus) => {
    try {
      await setMemberStatus(member, nextStatus);
      notify(
        'success',
        `Status ${member.ktaNumber} diubah menjadi ${nextStatus === 'active' ? 'Aktif' : 'Nonaktif'}.`
      );
      await refreshAll();
    } catch (err) {
      notify('error', extractFriendlyFirestoreError(err));
    }
  };

  const handleDeleteMember = async (member: Member) => {
    try {
      await deleteMemberKeepNumber(member);
      notify(
        'success',
        `Anggota ${member.fullName} dihapus. Nomor ${member.ktaNumber} tetap terkunci permanen.`
      );
      await refreshAll();
    } catch (err) {
      notify('error', extractFriendlyFirestoreError(err));
    }
  };

  const handleSaveDesign = async (next: DesignSettings, isReset = false) => {
    try {
      await saveDesignSettings(next, isReset);
      setDesign(next);
      notify(
        'success',
        isReset
          ? 'Desain KTA dikembalikan ke default referensi.'
          : 'Konfigurasi Template Designer berhasil disimpan.'
      );
      const logs = await fetchAuditLogs(150);
      setAuditLogs(logs);
    } catch (err) {
      notify('error', extractFriendlyFirestoreError(err));
    }
  };

  const handleSaveAppSettings = async (next: AppSettings) => {
    try {
      const saved = await saveAppSettings(next);
      setAppSettings(saved);
      notify('success', 'Pengaturan aplikasi berhasil disimpan.');
      const logs = await fetchAuditLogs(150);
      setAuditLogs(logs);
    } catch (err) {
      notify('error', extractFriendlyFirestoreError(err));
    }
  };

  const handleAddAdmin = async (params: { uid: string; email: string; displayName: string }) => {
    try {
      await upsertAdminUser({ ...params, active: true });
      notify('success', `Admin Pusat ${params.email} berhasil diotorisasi.`);
      const [admList, logs] = await Promise.all([fetchAdmins(), fetchAuditLogs(150)]);
      setAdmins(admList);
      setAuditLogs(logs);
    } catch (err) {
      notify('error', extractFriendlyFirestoreError(err));
    }
  };

  const handleToggleAdmin = async (admin: AdminUser, active: boolean) => {
    try {
      await toggleAdminActive(admin, active);
      notify(
        'success',
        `Akses ${admin.email} ${active ? 'diaktifkan kembali' : 'dinonaktifkan'}.`
      );
      const [admList, logs] = await Promise.all([fetchAdmins(), fetchAuditLogs(150)]);
      setAdmins(admList);
      setAuditLogs(logs);
    } catch (err) {
      notify('error', extractFriendlyFirestoreError(err));
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-neutral-950 flex items-center justify-center p-6">
        <div className="text-center">
          <img
            src={assetPath(DEFAULT_ASSET_PATHS.logo)}
            alt="FORKOPAS"
            className="w-16 h-16 mx-auto mb-4 opacity-90"
          />
          <p className="text-sm text-neutral-400">Memverifikasi sesi Admin Pusat...</p>
        </div>
      </div>
    );
  }

  if (!isAuthorizedAdmin || !user) {
    return <LoginScreen />;
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-neutral-900/70 border-r border-neutral-800 sticky top-0 h-screen">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-neutral-800">
          <img
            src={assetPath(DEFAULT_ASSET_PATHS.logo)}
            alt="Logo FORKOPAS"
            className="w-10 h-10 object-contain shrink-0"
          />
          <div className="min-w-0">
            <p className="font-display text-lg font-bold tracking-wide text-white leading-none truncate">
              FORKOPAS
            </p>
            <p className="text-[11px] text-neutral-400 mt-1 truncate">Member Card Generator</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Menu utama">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-red-600 text-white'
                    : 'text-neutral-400 hover:text-white hover:bg-neutral-800/70'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-neutral-800 space-y-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-neutral-200 truncate">
              {user.displayName || 'Admin Pusat'}
            </p>
            <p className="text-[11px] text-neutral-500 truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-neutral-300 hover:text-white bg-neutral-800 hover:bg-neutral-700 rounded-md transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-neutral-900 border-r border-neutral-800 flex flex-col h-full">
            <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-800">
              <div className="flex items-center gap-2.5">
                <img
                  src={assetPath(DEFAULT_ASSET_PATHS.logo)}
                  alt="Logo FORKOPAS"
                  className="w-9 h-9 object-contain"
                />
                <span className="font-display text-lg font-bold text-white">FORKOPAS</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-red-600 text-white'
                        : 'text-neutral-300 hover:text-white hover:bg-neutral-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-neutral-800">
              <p className="text-xs text-neutral-400 truncate mb-2.5">{user.email}</p>
              <button
                type="button"
                onClick={() => void logout()}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-neutral-200 bg-neutral-800 rounded-md cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact mobile top bar */}
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-4 px-4 py-3 bg-neutral-950/95 border-b border-neutral-800">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Buka menu navigasi"
            className="p-1.5 text-neutral-300 hover:text-white cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-display text-lg font-bold tracking-wide text-white whitespace-nowrap truncate">
            FORKOPAS KTA
          </span>
          <button
            type="button"
            onClick={() => navigate('add-member')}
            aria-label="Tambah anggota"
            className="p-1.5 text-red-400 hover:text-red-300 cursor-pointer"
          >
            <UserPlus className="w-5 h-5" />
          </button>
        </header>

        <main className="flex-1 p-5 sm:p-7 lg:p-8 max-w-[1440px] w-full mx-auto">
          {section === 'dashboard' && (
            <DashboardView
              stats={stats}
              defaultPrefix={appSettings.defaultPrefix}
              recentMembers={members}
              recentLogs={auditLogs}
              loading={loadingData}
              onNavigate={navigate}
              onOpenGenerator={(m) => {
                setSelectedMemberForCard(m);
                setSection('generator');
              }}
            />
          )}

          {section === 'add-member' && (
            <AddMemberView
              nextSequence={stats.nextSequence}
              editingMember={editingMember}
              design={design}
              appSettings={appSettings}
              onCancelEdit={() => {
                setEditingMember(null);
                setSection('members');
              }}
              onCreateMember={handleCreateMember}
              onUpdateMember={handleUpdateMember}
              onNotify={notify}
            />
          )}

          {section === 'members' && (
            <MembersDatabaseView
              members={members}
              appSettings={appSettings}
              loading={loadingData}
              onAddNew={() => {
                setEditingMember(null);
                setSection('add-member');
              }}
              onEdit={(m) => {
                setEditingMember(m);
                setSection('add-member');
              }}
              onGenerate={(m) => {
                setSelectedMemberForCard(m);
                setSection('generator');
              }}
              onToggleStatus={handleToggleStatus}
              onDelete={handleDeleteMember}
            />
          )}

          {section === 'generator' && (
            <GeneratorView
              members={members}
              selectedMember={selectedMemberForCard}
              onSelectMember={setSelectedMemberForCard}
              design={design}
              appSettings={appSettings}
              onNotify={notify}
            />
          )}

          {section === 'history' && (
            <HistoryView
              issuedNumbers={issuedNumbers}
              auditLogs={auditLogs}
              loading={loadingData}
              onRefresh={refreshAll}
            />
          )}

          {section === 'designer' && (
            <TemplateDesignerView
              design={design}
              appSettings={appSettings}
              sampleMember={selectedMemberForCard || members[0] || null}
              onSaveDesign={handleSaveDesign}
              onNotify={notify}
            />
          )}

          {section === 'settings' && (
            <SettingsView
              appSettings={appSettings}
              design={design}
              admins={admins}
              currentUid={user.uid}
              onSaveAppSettings={handleSaveAppSettings}
              onAddAdmin={handleAddAdmin}
              onToggleAdmin={handleToggleAdmin}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AdminShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
