import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  AlertTriangle,
  Banknote,
  BarChart3,
  BookOpen,
  BookOpenCheck,
  ClipboardCheck,
  Cloud,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Landmark,
  Layers,
  LayoutDashboard,
  ListOrdered,
  LogIn,
  LogOut,
  Mail,
  Menu,
  Package,
  Paperclip,
  Printer,
  ReceiptText,
  Scale,
  Settings,
  Wallet,
  X,
} from 'lucide-react';
import { DashboardView } from './components/DashboardView';
import { InputHubView } from './components/InputHubView';
import { KwitansiSheetView } from './components/KwitansiSheetView';
import { LampiranKwitansiView } from './components/LampiranKwitansiView';
import { ReportBundlePrintView } from './components/ReportBundlePrintView';
import { ReportClosingSheets } from './components/ReportClosingSheets';
import { ReportCoverPengantar } from './components/ReportCoverPengantar';
import { ReportLedgerSheets } from './components/ReportLedgerSheets';
import { ReportRekapRealisasi } from './components/ReportRekapRealisasi';
import { SettingsView } from './components/SettingsView';
import {
  DEFAULT_BPOPP_STATE,
  loadBpoppState,
  saveBpoppState,
} from './data/defaultBpoppData';
import { auth, googleProvider } from './firebase';
import {
  AccountCode,
  ActiveTab,
  BpoppState,
  BpoppTransaction,
  CashCountState,
  HonorMember,
  ImportedWorkbook,
  MonthlyAttendanceSheet,
  NotaAttachment,
  SchoolProfile,
} from './types/bpopp';
import {
  compressImageFile,
  deleteNotaAttachment,
  loadAllNotas,
  saveNotaAttachment,
} from './utils/attachmentStorage';
import { computeAccountingAlerts } from './utils/bpoppCalculations';
import { exportIntegratedWorkbook } from './utils/excelEngine';
import {
  addWorkspaceMemberToCloud,
  bootstrapWorkspaceIfMissing,
  deleteTransactionFromCloud,
  ensureUserDocument,
  getDefaultWorkspaceIdForUser,
  removeWorkspaceMemberFromCloud,
  replaceFullWorkspaceInCloud,
  sanitizeDocId,
  saveMonthlyAttendanceToCloud,
  saveWorkspaceMetaToCloud,
  subscribeWorkspace,
  syncAccountCodesToCloud,
  syncHonorMembersToCloud,
  syncTransactionSetToCloud,
  upsertTransactionToCloud,
  WorkspaceMemberRecord,
} from './utils/firestoreSync';
import { getLastDayOfMonthIso, getMonthLabel } from './utils/formatters';

interface NavItem {
  id: ActiveTab;
  label: string;
  section: 'utama' | 'laporan' | 'lampiran' | 'sistem';
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Ringkasan', section: 'utama', icon: LayoutDashboard },
  { id: 'transaksi', label: 'Input Data & Transaksi', section: 'utama', icon: ListOrdered },

  { id: 'cover', label: '1. Cover', section: 'laporan', icon: BookOpen },
  { id: 'pengantar', label: '2. Pengantar', section: 'laporan', icon: Mail },
  { id: 'rekonsiliasi', label: '3. Rekonsiliasi', section: 'laporan', icon: Scale },
  { id: 'register', label: '4. Register Kas', section: 'laporan', icon: FileCheck2 },
  { id: 'pemeriksaan', label: '5. Pemeriksaan Kas', section: 'laporan', icon: ClipboardCheck },
  { id: 'bku', label: '6. BKU', section: 'laporan', icon: BookOpenCheck },
  { id: 'kas', label: '7. Pembantu Kas', section: 'laporan', icon: Wallet },
  { id: 'pajak', label: '8. Pajak', section: 'laporan', icon: Landmark },
  { id: 'bank', label: '9. Bank', section: 'laporan', icon: Banknote },
  { id: 'inventaris', label: '10. Inventaris', section: 'laporan', icon: Package },
  { id: 'realisasi', label: '11. Realisasi', section: 'laporan', icon: FileText },
  { id: 'rekap', label: '12. Rekapitulasi', section: 'laporan', icon: BarChart3 },
  { id: 'kwitansi', label: '13. Kwitansi', section: 'laporan', icon: ReceiptText },
  { id: 'cetak_semua', label: 'Cetak Keseluruhan', section: 'laporan', icon: Layers },

  { id: 'lampiran', label: 'Lampiran (Hadir, Honor, Nota)', section: 'lampiran', icon: Paperclip },

  { id: 'pengaturan', label: 'Pengaturan & Cloud', section: 'sistem', icon: Settings },
];

export default function App() {
  const [state, setState] = useState<BpoppState>(() => loadBpoppState());
  const stateRef = useRef(state);
  stateRef.current = state;

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('tw1');
  const [selectedKwitansiId, setSelectedKwitansiId] = useState<string | null>(
    () => loadBpoppState().transactions.find((t) => t.jenis === 'pengeluaran')?.id || null
  );
  const [newTxModalOpen, setNewTxModalOpen] = useState(false);
  const [importedWorkbook, setImportedWorkbook] = useState<ImportedWorkbook | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // IndexedDB attachments (Notas)
  const [notas, setNotas] = useState<NotaAttachment[]>([]);

  // Firebase Auth & Firestore Sync State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('smamio_shared');
  const [workspaceMembers, setWorkspaceMembers] = useState<WorkspaceMemberRecord[]>([]);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);

  const accountingAlerts = computeAccountingAlerts(state, selectedPeriod);

  useEffect(() => {
    void loadAllNotas().then(setNotas);
  }, []);

  useEffect(() => {
    saveBpoppState(state);
  }, [state]);

  useEffect(() => {
    let unsubFirestore: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubFirestore) {
        unsubFirestore();
        unsubFirestore = null;
      }
      setCurrentUser(user);
      setCloudSyncError(null);

      if (!user) {
        setWorkspaceMembers([]);
        return;
      }

      try {
        const wsId = await ensureUserDocument(user);
        setActiveWorkspaceId(wsId);
        await bootstrapWorkspaceIfMissing(user, wsId, stateRef.current);

        unsubFirestore = subscribeWorkspace(
          wsId,
          DEFAULT_BPOPP_STATE,
          (remoteState, members) => {
            setState(remoteState);
            setWorkspaceMembers(members);
          },
          (err) => {
            setCloudSyncError(err.message);
          }
        );
      } catch (err) {
        setCloudSyncError(err instanceof Error ? err.message : String(err));
      }
    });

    return () => {
      unsubAuth();
      if (unsubFirestore) unsubFirestore();
    };
  }, []);

  const reportCloudError = (err: unknown) => {
    const raw = err instanceof Error ? err.message : String(err);
    try {
      const parsed = JSON.parse(raw) as { error?: string; operationType?: string };
      if (parsed?.error) {
        setCloudSyncError(
          `Sinkronisasi Cloud (${parsed.operationType || 'tulis'}): ${parsed.error}`
        );
        return;
      }
    } catch {
      // plain error string
    }
    setCloudSyncError(raw);
  };

  const handleSignInGoogle = async () => {
    setCloudSyncError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      reportCloudError(err);
    }
  };

  const handleSignOutGoogle = async () => {
    try {
      await signOut(auth);
      setActiveWorkspaceId('smamio_shared');
    } catch (err) {
      reportCloudError(err);
    }
  };

  const handleSwitchWorkspaceId = async (nextWsRaw: string) => {
    if (!currentUser) return;
    const nextWsId = sanitizeDocId(nextWsRaw);
    setCloudSyncError(null);
    try {
      await ensureUserDocument(currentUser, nextWsId);
      setActiveWorkspaceId(nextWsId);
      if (nextWsId === getDefaultWorkspaceIdForUser(currentUser)) {
        await bootstrapWorkspaceIfMissing(currentUser, nextWsId, stateRef.current);
      }
      window.location.reload();
    } catch (err) {
      reportCloudError(err);
    }
  };

  const handleAddWorkspaceMember = async (
    uid: string,
    email: string,
    role: 'admin' | 'editor' | 'viewer'
  ) => {
    if (!currentUser) return;
    try {
      await addWorkspaceMemberToCloud(activeWorkspaceId, currentUser.uid, uid, email, role);
    } catch (err) {
      reportCloudError(err);
    }
  };

  const handleRemoveWorkspaceMember = async (uid: string) => {
    if (!currentUser) return;
    try {
      await removeWorkspaceMemberFromCloud(activeWorkspaceId, uid);
    } catch (err) {
      reportCloudError(err);
    }
  };

  const handleAddTransaction = (tx: BpoppTransaction) => {
    setState((prev) => ({
      ...prev,
      transactions: [...prev.transactions, tx],
    }));
    if (tx.jenis === 'pengeluaran') {
      setSelectedKwitansiId(tx.id);
    }
    if (currentUser) {
      void upsertTransactionToCloud(activeWorkspaceId, tx).catch(reportCloudError);
    }
  };

  const handleUpdateTransaction = (updated: BpoppTransaction) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => (t.id === updated.id ? updated : t)),
    }));
    if (currentUser) {
      void upsertTransactionToCloud(activeWorkspaceId, updated).catch(reportCloudError);
    }
  };

  const handleDeleteTransaction = (id: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
    if (currentUser) {
      void deleteTransactionFromCloud(activeWorkspaceId, id).catch(reportCloudError);
    }
  };

  const handleToggleTaxPaid = (txId: string) => {
    let updatedTx: BpoppTransaction | null = null;
    setState((prev) => {
      const nextTxs = prev.transactions.map((t) => {
        if (t.id !== txId) return t;
        updatedTx = {
          ...t,
          pajak: {
            ...t.pajak,
            sudahDisetor: !t.pajak.sudahDisetor,
          },
        };
        return updatedTx;
      });
      return { ...prev, transactions: nextTxs };
    });
    if (currentUser && updatedTx) {
      void upsertTransactionToCloud(activeWorkspaceId, updatedTx).catch(reportCloudError);
    }
  };

  const handleImportTransactions = (
    incoming: BpoppTransaction[],
    replaceAll: boolean
  ) => {
    setState((prev) => ({
      ...prev,
      transactions: replaceAll ? incoming : [...prev.transactions, ...incoming],
    }));
    const firstExpense = incoming.find((t) => t.jenis === 'pengeluaran');
    if (firstExpense) {
      setSelectedKwitansiId(firstExpense.id);
    }
    if (currentUser) {
      void syncTransactionSetToCloud(activeWorkspaceId, incoming, replaceAll).catch(
        reportCloudError
      );
    }
  };

  const handleUpdateMembers = (honorMembers: HonorMember[]) => {
    setState((prev) => ({ ...prev, honorMembers }));
    if (currentUser) {
      void syncHonorMembersToCloud(activeWorkspaceId, honorMembers).catch(reportCloudError);
    }
  };

  const handleUpdateMonthlySheet = (
    monthKey: string,
    sheet: MonthlyAttendanceSheet
  ) => {
    setState((prev) => ({
      ...prev,
      monthlyAttendance: {
        ...prev.monthlyAttendance,
        [monthKey]: sheet,
      },
    }));
    if (currentUser) {
      void saveMonthlyAttendanceToCloud(activeWorkspaceId, monthKey, sheet).catch(
        reportCloudError
      );
    }
  };

  const handleSyncHonorMonthToLedger = (
    year: number,
    monthStr: string,
    pttTotal: number,
    pttCount: number,
    ekstraTotal: number,
    ekstraCount: number
  ) => {
    const monthInt = parseInt(monthStr, 10) || 1;
    const tanggal = getLastDayOfMonthIso(year, monthInt);
    const monthName = getMonthLabel(monthStr);
    const ekstraTxId =
      year === 2026 && monthStr === '01'
        ? 'tx-17'
        : `tx-honor-ekstra-${year}-${monthStr}`;
    const pttTxId =
      year === 2026 && monthStr === '01'
        ? 'tx-18'
        : `tx-honor-ptt-${year}-${monthStr}`;

    const syncedDocs: BpoppTransaction[] = [];

    setState((prev) => {
      const nextTxs = [...prev.transactions];

      const upsert = (
        id: string,
        uraian: string,
        penerima: string,
        nominal: number,
        defaultBku: string
      ) => {
        if (nominal <= 0) return;
        const idx = nextTxs.findIndex((t) => t.id === id);
        if (idx >= 0) {
          nextTxs[idx] = {
            ...nextTxs[idx],
            tanggal,
            uraian,
            penerima,
            nominal,
          };
          syncedDocs.push(nextTxs[idx]);
        } else {
          const created: BpoppTransaction = {
            id,
            tanggal,
            nomorBku: defaultBku,
            kodeRekening: '5.2.1.02.01',
            uraian,
            penerima,
            terimaDari: prev.profile.terimaDariDefault,
            jenis: 'pengeluaran',
            metode: 'tunai',
            nominal,
            pajak: { ppn: 0, pph21: 0, pph22: 0, pph23: 0, sudahDisetor: true },
            standarNasional: '1.7',
            komponenKolom: 9,
            jenisBelanja: 'pegawai',
            catatan: `Sinkron otomatis dari Daftar Hadir & Honor ${monthName} ${year}`,
          };
          nextTxs.push(created);
          syncedDocs.push(created);
        }
      };

      const baseNum = nextTxs.length + 1;
      upsert(
        ekstraTxId,
        `Gaji guru ekstra bulan ${monthName} ${year}`,
        `Pengajar Ekstra SMAMIO (${ekstraCount} orang)`,
        ekstraTotal,
        `${String(baseNum).padStart(3, '0')}/`
      );
      upsert(
        pttTxId,
        `Tambahan honor PTT bulan ${monthName} ${year}`,
        `Pegawai Tidak Tetap SMAMIO (${pttCount} orang)`,
        pttTotal,
        `${String(baseNum + 1).padStart(3, '0')}/`
      );

      return { ...prev, transactions: nextTxs };
    });

    if (currentUser && syncedDocs.length > 0) {
      void syncTransactionSetToCloud(activeWorkspaceId, syncedDocs, false).catch(
        reportCloudError
      );
    }
  };

  const handleUpdateCashCount = (cashCount: CashCountState) => {
    setState((prev) => {
      if (currentUser) {
        void saveWorkspaceMetaToCloud(
          activeWorkspaceId,
          currentUser.uid,
          prev.profile,
          cashCount,
          prev.holidays
        ).catch(reportCloudError);
      }
      return { ...prev, cashCount };
    });
  };

  const handleUpdateProfile = (profile: SchoolProfile) => {
    setState((prev) => {
      if (currentUser) {
        void saveWorkspaceMetaToCloud(
          activeWorkspaceId,
          currentUser.uid,
          profile,
          prev.cashCount,
          prev.holidays
        ).catch(reportCloudError);
      }
      return { ...prev, profile };
    });
  };

  const handleUpdateHolidays = (holidays: string[]) => {
    setState((prev) => {
      if (currentUser) {
        void saveWorkspaceMetaToCloud(
          activeWorkspaceId,
          currentUser.uid,
          prev.profile,
          prev.cashCount,
          holidays
        ).catch(reportCloudError);
      }
      return { ...prev, holidays };
    });
  };

  const handleUpdateAccountCodes = (accountCodes: AccountCode[]) => {
    setState((prev) => ({ ...prev, accountCodes }));
    if (currentUser) {
      void syncAccountCodesToCloud(activeWorkspaceId, accountCodes).catch(reportCloudError);
    }
  };

  const handleRestoreBackupState = (nextState: BpoppState) => {
    setState(nextState);
    if (currentUser) {
      void replaceFullWorkspaceInCloud(currentUser, activeWorkspaceId, nextState).catch(
        reportCloudError
      );
    }
  };

  const handleResetToDefault = () => {
    setState(DEFAULT_BPOPP_STATE);
    setSelectedPeriod('tw1');
    setSelectedKwitansiId('tx-01');
    if (currentUser) {
      void replaceFullWorkspaceInCloud(
        currentUser,
        activeWorkspaceId,
        DEFAULT_BPOPP_STATE
      ).catch(reportCloudError);
    }
  };

  // Nota Attachment Handlers

  const handleUploadNota = async (txId: string, file: File) => {
    const dataUrl = await compressImageFile(file, 1000, 1400, false);
    const existing = notas.find((n) => n.transactionId === txId);
    if (existing) {
      await deleteNotaAttachment(existing.id);
    }
    const item: NotaAttachment = {
      id: `nota-${txId}-${Date.now()}`,
      transactionId: txId,
      fileName: file.name,
      dataUrl,
      uploadedAt: new Date().toISOString(),
    };
    await saveNotaAttachment(item);
    setNotas((prev) => [...prev.filter((n) => n.transactionId !== txId), item]);
  };

  const handleDeleteNota = async (notaId: string) => {
    await deleteNotaAttachment(notaId);
    setNotas((prev) => prev.filter((n) => n.id !== notaId));
  };

  const handleNavigate = (tab: ActiveTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const handleOpenKwitansi = (txId: string) => {
    setSelectedKwitansiId(txId);
    setActiveTab('kwitansi');
    setMobileMenuOpen(false);
  };

  const activeNavLabel =
    NAV_ITEMS.find((n) => n.id === activeTab)?.label ||
    (activeTab === 'excel'
      ? 'Input Data & Transaksi'
      : activeTab === 'hadir' || activeTab === 'honor'
        ? 'Lampiran (Hadir, Honor, Nota)'
        : 'Ringkasan');

  const isLampiranActive =
    activeTab === 'lampiran' || activeTab === 'hadir' || activeTab === 'honor';
  const isInputActive = activeTab === 'transaksi' || activeTab === 'excel';

  const renderSectionGroup = (
    section: NavItem['section'],
    heading: string
  ) => (
    <div>
      <p className="px-3 text-[11px] font-semibold text-slate-400 tracking-wide mb-1">
        {heading}
      </p>
      <div className="space-y-0.5">
        {NAV_ITEMS.filter((i) => i.section === section).map((item) => {
          const Icon = item.icon;
          const active =
            activeTab === item.id ||
            (item.id === 'lampiran' && isLampiranActive) ||
            (item.id === 'transaksi' && isInputActive);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-[12.5px] font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-teal-50 text-teal-800'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active ? 'text-teal-700' : 'text-slate-400'
                }`}
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-4 flex items-center gap-3 border-b border-slate-200">
          <img
            src={state.profile.logoUrl || '/assets/aistudio/smamio_89bf0051.png'}
            alt="Logo SMAMIO"
            className="w-8 h-8 object-contain shrink-0"
            referrerPolicy="no-referrer"
          />
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="text-left cursor-pointer min-w-0"
          >
            <span className="block font-display text-sm font-bold tracking-tight text-slate-950 truncate">
              BPOPP SMAMIO
            </span>
            <span className="block text-[11px] text-slate-500 truncate">
              TA {state.profile.tahunAnggaran}
            </span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-3 space-y-4 overflow-y-auto">
          {renderSectionGroup('utama', 'Menu Utama')}
          {renderSectionGroup('laporan', 'Cetak Laporan')}
          {renderSectionGroup('lampiran', 'Lampiran Kwitansi')}
          {renderSectionGroup('sistem', 'Sistem')}
        </nav>

        <div className="p-3.5 border-t border-slate-200 text-xs text-slate-500 space-y-2">
          <div>
            <p className="font-medium text-slate-800 truncate">{state.profile.namaSekolah}</p>
            <p className="mt-0.5 truncate">NPSN {state.profile.npsn}</p>
          </div>
          {currentUser ? (
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleNavigate('pengaturan')}
                className="inline-flex items-center gap-1.5 text-[11px] text-teal-800 font-medium truncate cursor-pointer"
                title={`Workspace: ${activeWorkspaceId}`}
              >
                <Cloud className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{currentUser.email}</span>
              </button>
              <button
                type="button"
                onClick={handleSignOutGoogle}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                title="Keluar Cloud"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignInGoogle}
              className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              Masuk Cloud Google
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-full bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="font-display text-base font-bold text-slate-950">
                BPOPP SMAMIO
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
              {renderSectionGroup('utama', 'Menu Utama')}
              {renderSectionGroup('laporan', 'Cetak Laporan')}
              {renderSectionGroup('lampiran', 'Lampiran Kwitansi')}
              {renderSectionGroup('sistem', 'Sistem')}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-w-0">
        {/* Clean Single Top Bar */}
        <header className="no-print sticky top-0 z-20 h-14 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka navigasi"
              className="md:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 truncate">
              <span className="hidden sm:inline font-medium text-slate-800">
                BPOPP SMAMIO
              </span>
              <span className="hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              aria-label="Pilih Periode Laporan"
              className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
            >
              <option value="tw1">Triwulan 1 (Jan–Mar {state.profile.tahunAnggaran})</option>
              <option value="tw2">Triwulan 2 (Apr–Jun {state.profile.tahunAnggaran})</option>
              <option value="tw3">Triwulan 3 (Jul–Sep {state.profile.tahunAnggaran})</option>
              <option value="tw4">Triwulan 4 (Okt–Des {state.profile.tahunAnggaran})</option>
              <option value="all">Semua Bulan ({state.profile.tahunAnggaran})</option>
            </select>

            <button
              type="button"
              onClick={() => exportIntegratedWorkbook(state, selectedPeriod)}
              className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Unduh Excel
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak (A4)
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1320px] w-full mx-auto print-reset">
          {cloudSyncError && (
            <div className="no-print mb-5 bg-amber-50 border border-amber-200 text-amber-900 text-xs px-4 py-3 rounded-xl flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Pemberitahuan Sinkronisasi Cloud</p>
                  <p className="mt-0.5 text-amber-800">{cloudSyncError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCloudSyncError(null)}
                className="text-amber-700 hover:text-amber-900 cursor-pointer"
                aria-label="Tutup pemberitahuan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              state={state}
              selectedPeriod={selectedPeriod}
              alerts={accountingAlerts}
              onNavigate={handleNavigate}
              onSelectPeriod={(p) => setSelectedPeriod(p)}
              onOpenNewTransaction={() => {
                setActiveTab('transaksi');
                setNewTxModalOpen(true);
              }}
              onSelectKwitansi={handleOpenKwitansi}
              onExportExcel={() => exportIntegratedWorkbook(state, selectedPeriod)}
            />
          )}

          {(activeTab === 'transaksi' || activeTab === 'excel') && (
            <InputHubView
              state={state}
              selectedPeriod={selectedPeriod}
              initialSubTab={activeTab === 'excel' ? 'excel' : 'transaksi'}
              externalModalOpen={newTxModalOpen}
              importedWorkbook={importedWorkbook}
              onCloseExternalModal={() => setNewTxModalOpen(false)}
              onAddTransaction={handleAddTransaction}
              onUpdateTransaction={handleUpdateTransaction}
              onDeleteTransaction={handleDeleteTransaction}
              onOpenKwitansi={handleOpenKwitansi}
              onWorkbookLoaded={setImportedWorkbook}
              onImportTransactions={handleImportTransactions}
              onUpdateCashCount={handleUpdateCashCount}
              accountCodes={state.accountCodes}
            />
          )}

          {(activeTab === 'cover' || activeTab === 'pengantar') && (
            <ReportCoverPengantar
              mode={activeTab}
              state={state}
              selectedPeriod={selectedPeriod}
            />
          )}

          {(activeTab === 'bku' ||
            activeTab === 'kas' ||
            activeTab === 'bank' ||
            activeTab === 'pajak' ||
            activeTab === 'inventaris') && (
            <ReportLedgerSheets
              mode={activeTab}
              state={state}
              selectedPeriod={selectedPeriod}
              onOpenKwitansi={handleOpenKwitansi}
              onToggleTaxPaid={handleToggleTaxPaid}
            />
          )}

          {(activeTab === 'rekap' || activeTab === 'realisasi') && (
            <ReportRekapRealisasi
              mode={activeTab}
              state={state}
              selectedPeriod={selectedPeriod}
            />
          )}

          {activeTab === 'kwitansi' && (
            <KwitansiSheetView
              transactions={state.transactions}
              profile={state.profile}
              selectedPeriod={selectedPeriod}
              selectedKwitansiId={selectedKwitansiId}
              onSelectKwitansi={(id) => setSelectedKwitansiId(id)}
            />
          )}

          {(activeTab === 'rekonsiliasi' ||
            activeTab === 'pemeriksaan' ||
            activeTab === 'register') && (
            <ReportClosingSheets
              mode={activeTab}
              state={state}
              selectedPeriod={selectedPeriod}
              onUpdateCashCount={handleUpdateCashCount}
            />
          )}

          {(activeTab === 'lampiran' ||
            activeTab === 'hadir' ||
            activeTab === 'honor') && (
            <LampiranKwitansiView
              state={state}
              selectedPeriod={selectedPeriod}
              initialSubTab={
                activeTab === 'honor'
                  ? 'honor'
                  : 'hadir'
              }
              notas={notas}
              onUploadNota={handleUploadNota}
              onDeleteNota={handleDeleteNota}
              onUpdateMembers={handleUpdateMembers}
              onUpdateMonthlySheet={handleUpdateMonthlySheet}
              onUpdateHolidays={handleUpdateHolidays}
              onSyncHonorMonthToLedger={handleSyncHonorMonthToLedger}
            />
          )}

          {activeTab === 'cetak_semua' && (
            <ReportBundlePrintView
              state={state}
              selectedPeriod={selectedPeriod}
              selectedKwitansiId={selectedKwitansiId}
              notas={notas}
              onSelectKwitansi={(id) => setSelectedKwitansiId(id)}
              onOpenKwitansi={handleOpenKwitansi}
              onToggleTaxPaid={handleToggleTaxPaid}
              onUpdateCashCount={handleUpdateCashCount}
              onUpdateMembers={handleUpdateMembers}
              onUpdateMonthlySheet={handleUpdateMonthlySheet}
              onSyncHonorMonthToLedger={handleSyncHonorMonthToLedger}
            />
          )}

          {activeTab === 'pengaturan' && (
            <SettingsView
              state={state}
              currentUser={currentUser}
              activeWorkspaceId={activeWorkspaceId}
              workspaceMembers={workspaceMembers}
              onSignInGoogle={handleSignInGoogle}
              onSignOutGoogle={handleSignOutGoogle}
              onSwitchWorkspaceId={handleSwitchWorkspaceId}
              onAddWorkspaceMember={handleAddWorkspaceMember}
              onRemoveWorkspaceMember={handleRemoveWorkspaceMember}
              onUpdateProfile={handleUpdateProfile}
              onUpdateAccountCodes={handleUpdateAccountCodes}
              onUpdateHolidays={handleUpdateHolidays}
              onRestoreBackupState={handleRestoreBackupState}
              onExportExcel={() => exportIntegratedWorkbook(state, selectedPeriod)}
              onResetToDefault={handleResetToDefault}
            />
          )}
        </main>
      </div>
    </div>
  );
}
