import { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CalendarX2,
  Cloud,
  Copy,
  Download,
  FileSpreadsheet,
  LogIn,
  LogOut,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { AccountCode, BpoppState, SchoolProfile } from '../types/bpopp';
import { WorkspaceMemberRecord } from '../utils/firestoreSync';

interface SettingsViewProps {
  state: BpoppState;
  currentUser: User | null;
  activeWorkspaceId: string;
  workspaceMembers: WorkspaceMemberRecord[];
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onSwitchWorkspaceId: (nextWorkspaceId: string) => void;
  onAddWorkspaceMember: (
    uid: string,
    email: string,
    role: 'admin' | 'editor' | 'viewer'
  ) => Promise<void>;
  onRemoveWorkspaceMember: (uid: string) => Promise<void>;
  onUpdateProfile: (profile: SchoolProfile) => void;
  onUpdateAccountCodes: (codes: AccountCode[]) => void;
  onUpdateHolidays: (holidays: string[]) => void;
  onRestoreBackupState: (nextState: BpoppState) => void;
  onExportExcel: () => void;
  onResetToDefault: () => void;
}

export function SettingsView({
  state,
  currentUser,
  activeWorkspaceId,
  workspaceMembers,
  onSignInGoogle,
  onSignOutGoogle,
  onSwitchWorkspaceId,
  onAddWorkspaceMember,
  onRemoveWorkspaceMember,
  onUpdateProfile,
  onUpdateAccountCodes,
  onUpdateHolidays,
  onRestoreBackupState,
  onExportExcel,
  onResetToDefault,
}: SettingsViewProps) {
  const backupFileRef = useRef<HTMLInputElement | null>(null);
  const [profile, setProfile] = useState<SchoolProfile>(state.profile);
  const [codes, setCodes] = useState<AccountCode[]>(state.accountCodes);
  const [newKode, setNewKode] = useState('');
  const [newUraian, setNewUraian] = useState('');
  const [newPagu, setNewPagu] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const [newHoliday, setNewHoliday] = useState('');
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);

  const [workspaceInput, setWorkspaceInput] = useState(activeWorkspaceId);
  const [memberUidInput, setMemberUidInput] = useState('');
  const [memberEmailInput, setMemberEmailInput] = useState('');
  const [memberRoleInput, setMemberRoleInput] = useState<'admin' | 'editor' | 'viewer'>(
    'editor'
  );
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);

  useEffect(() => {
    setProfile(state.profile);
  }, [state.profile]);

  useEffect(() => {
    setCodes(state.accountCodes);
  }, [state.accountCodes]);

  useEffect(() => {
    setWorkspaceInput(activeWorkspaceId);
  }, [activeWorkspaceId]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(profile);
    onUpdateAccountCodes(codes);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleAddCode = () => {
    if (!newKode.trim() || !newUraian.trim()) return;
    const updated: AccountCode[] = [
      ...codes,
      {
        kode: newKode.trim(),
        uraian: newUraian.trim(),
        komponenBpopp: newUraian.trim(),
        paguAnggaran: Math.round(parseFloat(newPagu) || 0),
      },
    ];
    setCodes(updated);
    onUpdateAccountCodes(updated);
    setNewKode('');
    setNewUraian('');
    setNewPagu('');
  };

  const handleRemoveCode = (kode: string) => {
    const updated = codes.filter((c) => c.kode !== kode);
    setCodes(updated);
    onUpdateAccountCodes(updated);
  };

  const handlePaguChange = (kode: string, pagu: number) => {
    setCodes(codes.map((c) => (c.kode === kode ? { ...c, paguAnggaran: pagu } : c)));
  };

  const handleDownloadBackupJson = () => {
    const payload = {
      app: 'BPOPP_SMAMIO_TERINTEGRASI',
      exportedAt: new Date().toISOString(),
      data: state,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Backup_BPOPP_SMAMIO_${state.profile.tahunAnggaran}_${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice('File backup JSON lengkap berhasil diunduh.');
    setBackupError(null);
  };

  const handleRestoreJsonFile = async (file: File) => {
    setBackupNotice(null);
    setBackupError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { data?: BpoppState } & Partial<BpoppState>;
      const candidate = (parsed.data || parsed) as Partial<BpoppState>;
      if (
        !candidate ||
        !candidate.profile ||
        !Array.isArray(candidate.transactions) ||
        !Array.isArray(candidate.honorMembers)
      ) {
        setBackupError(
          'Format file JSON tidak dikenali sebagai backup BPOPP SMAMIO yang valid.'
        );
        return;
      }
      const restored: BpoppState = {
        profile: { ...state.profile, ...candidate.profile },
        accountCodes:
          Array.isArray(candidate.accountCodes) && candidate.accountCodes.length > 0
            ? candidate.accountCodes
            : state.accountCodes,
        transactions: candidate.transactions,
        honorMembers: candidate.honorMembers,
        monthlyAttendance: candidate.monthlyAttendance || {},
        cashCount: { ...state.cashCount, ...(candidate.cashCount || {}) },
        holidays: Array.isArray(candidate.holidays)
          ? candidate.holidays
          : state.holidays || [],
      };
      onRestoreBackupState(restored);
      setBackupNotice(
        `Backup berhasil dipulihkan (${restored.transactions.length} transaksi & ${restored.honorMembers.length} personil honor).`
      );
    } catch {
      setBackupError('Gagal membaca file JSON. Pastikan file tidak rusak.');
    }
  };

  const handleAddHoliday = () => {
    if (!newHoliday) return;
    if ((state.holidays || []).includes(newHoliday)) return;
    onUpdateHolidays([...(state.holidays || []), newHoliday].sort());
    setNewHoliday('');
  };

  const handleAddMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberUidInput.trim() || !memberEmailInput.trim()) return;
    await onAddWorkspaceMember(memberUidInput, memberEmailInput, memberRoleInput);
    setMemberUidInput('');
    setMemberEmailInput('');
    setCloudNotice('Anggota tim berhasil ditambahkan ke workspace cloud.');
    setTimeout(() => setCloudNotice(null), 4000);
  };

  return (
    <div className="space-y-8 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Pengaturan Sekolah, Cloud Sync &amp; Backup Data
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Kelola identitas sekolah, sinkronisasi multi-perangkat Google Cloud, jadwal hari
            libur, serta backup/restore JSON lengkap.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Unduh 15 Sheet (.xlsx)
          </button>
          <button
            type="button"
            onClick={onResetToDefault}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Data Awal SMAMIO
          </button>
        </div>
      </div>

      {/* Cloud Sync & Multi-Device Workspace Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-teal-50 text-teal-700 rounded-lg shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Sinkronisasi Cloud Multi-Perangkat (Firebase Firestore)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Masuk dengan Google agar BKU, Kwitansi, Daftar Hadir &amp; Honor tersimpan di
                cloud dan dapat diakses dari laptop bendahara maupun kepala sekolah secara
                real-time.
              </p>
            </div>
          </div>

          {currentUser ? (
            <button
              type="button"
              onClick={onSignOutGoogle}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar ({currentUser.email})
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignInGoogle}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              Masuk dengan Google
            </button>
          )}
        </div>

        {cloudNotice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-lg">
            {cloudNotice}
          </div>
        )}

        {currentUser ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1.5">
                <p className="font-semibold text-slate-700">Akun Terhubung &amp; UID Anda</p>
                <p className="text-slate-600">{currentUser.email}</p>
                <div className="flex items-center gap-2 pt-1">
                  <code className="flex-1 font-mono text-[11px] bg-white border border-slate-200 px-2 py-1 rounded truncate">
                    {currentUser.uid}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(currentUser.uid);
                      setCopiedUid(true);
                      setTimeout(() => setCopiedUid(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedUid ? 'Tersalin' : 'Salin UID'}
                  </button>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2">
                <p className="font-semibold text-slate-700">ID Workspace Cloud Aktif</p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={workspaceInput}
                    onChange={(e) => setWorkspaceInput(e.target.value)}
                    placeholder="cth: smamio_shared"
                    className="flex-1 px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-md"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (workspaceInput.trim()) {
                        onSwitchWorkspaceId(workspaceInput.trim());
                        setCloudNotice(`Beralih ke workspace "${workspaceInput.trim()}".`);
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
                  >
                    Hubungkan
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Admin sekolah (<span className="font-mono">smam10gkb@gmail.com</span>) otomatis
                  terhubung ke <span className="font-mono">smamio_shared</span>.
                </p>
              </div>
            </div>

            {/* Collaborators Manager */}
            <div className="border-t border-slate-100 pt-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <Users className="w-4 h-4 text-teal-700" />
                <span>Akses Kolaborator Workspace ({workspaceMembers.length})</span>
              </div>

              {workspaceMembers.length > 0 && (
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2 px-3 text-left">Email</th>
                        <th className="py-2 px-3 text-left">UID</th>
                        <th className="py-2 px-3 text-left">Peran</th>
                        <th className="py-2 px-3 text-right">Hapus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {workspaceMembers.map((m) => (
                        <tr key={m.uid}>
                          <td className="py-2 px-3 font-medium text-slate-900">{m.email}</td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-500">
                            {m.uid}
                          </td>
                          <td className="py-2 px-3 text-slate-700 uppercase font-mono text-[11px]">
                            {m.role}
                          </td>
                          <td className="py-2 px-3 text-right">
                            {m.uid !== currentUser.uid && (
                              <button
                                type="button"
                                onClick={() => onRemoveWorkspaceMember(m.uid)}
                                className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                title="Cabut Akses"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <form
                onSubmit={handleAddMemberSubmit}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2"
              >
                <input
                  type="text"
                  required
                  value={memberUidInput}
                  onChange={(e) => setMemberUidInput(e.target.value)}
                  placeholder="UID Google Rekan Kerja"
                  className="sm:col-span-4 px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
                <input
                  type="email"
                  required
                  value={memberEmailInput}
                  onChange={(e) => setMemberEmailInput(e.target.value)}
                  placeholder="Email Google Rekan Kerja"
                  className="sm:col-span-4 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <select
                  value={memberRoleInput}
                  onChange={(e) =>
                    setMemberRoleInput(e.target.value as 'admin' | 'editor' | 'viewer')
                  }
                  className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="editor">Editor</option>
                  <option value="viewer">Viewer</option>
                  <option value="admin">Admin</option>
                </select>
                <button
                  type="submit"
                  className="sm:col-span-2 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  Tambah Akses
                </button>
              </form>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
            Saat ini aplikasi berjalan dalam mode penyimpanan lokal browser. Klik{' '}
            <strong>Masuk dengan Google</strong> di kanan atas kartu ini untuk mengaktifkan
            cadangan cloud otomatis dan sinkronisasi antar perangkat.
          </p>
        )}
      </div>

      {/* Backup & Restore JSON Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Backup &amp; Restore Lengkap (.json)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unduh seluruh data (profil, kode rekening, semua transaksi, daftar hadir &amp; honor,
              register kas, serta hari libur) sebagai arsip JSON atau pulihkan kapan saja.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadBackupJson}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-300 rounded-lg hover:bg-teal-100 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Backup (.json)
            </button>
            <button
              type="button"
              onClick={() => backupFileRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Pulihkan dari Backup (.json)
            </button>
            <input
              ref={backupFileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleRestoreJsonFile(file);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {backupNotice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-lg">
            {backupNotice}
          </div>
        )}
        {backupError && (
          <div className="bg-red-50 border border-red-200 text-red-800 text-xs px-4 py-2.5 rounded-lg">
            {backupError}
          </div>
        )}
      </div>

      {/* Holidays Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <CalendarX2 className="w-5 h-5 text-slate-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Kalender Hari Libur Nasional &amp; Sekolah ({(state.holidays || []).length} tanggal)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tanggal libur otomatis ditandai abu-abu pada Daftar Hadir dan dikeluarkan dari
                perhitungan hari efektif bulanan.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={newHoliday}
              onChange={(e) => setNewHoliday(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={handleAddHoliday}
              disabled={!newHoliday}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Libur
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(state.holidays || []).map((iso) => (
            <span
              key={iso}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-md text-xs font-mono text-slate-700"
            >
              {iso}
              <button
                type="button"
                onClick={() =>
                  onUpdateHolidays((state.holidays || []).filter((h) => h !== iso))
                }
                className="text-slate-400 hover:text-red-600 cursor-pointer"
                aria-label={`Hapus tanggal libur ${iso}`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* Identity Form */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-base font-semibold text-slate-900">
            Identitas Lembaga, Kop Surat &amp; Pejabat Penandatangan
          </h2>
          {savedNotice && (
            <span className="text-xs font-medium text-emerald-700">
              Pengaturan tersimpan ke semua 15 laporan
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Sekolah
            </label>
            <input
              type="text"
              value={profile.namaSekolah}
              onChange={(e) => setProfile({ ...profile, namaSekolah: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Motto / Subjudul Kop
            </label>
            <input
              type="text"
              value={profile.motto}
              onChange={(e) => setProfile({ ...profile, motto: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Status Sekolah (Cover)
            </label>
            <input
              type="text"
              value={profile.statusSekolah}
              onChange={(e) => setProfile({ ...profile, statusSekolah: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Alamat Lengkap &amp; Telepon
            </label>
            <input
              type="text"
              value={profile.alamat}
              onChange={(e) => setProfile({ ...profile, alamat: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Kecamatan
            </label>
            <input
              type="text"
              value={profile.kecamatan}
              onChange={(e) => setProfile({ ...profile, kecamatan: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Kabupaten / Kota
            </label>
            <input
              type="text"
              value={profile.kabupaten}
              onChange={(e) =>
                setProfile({ ...profile, kabupaten: e.target.value, kota: e.target.value })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Provinsi</label>
            <input
              type="text"
              value={profile.provinsi}
              onChange={(e) => setProfile({ ...profile, provinsi: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">NSS</label>
            <input
              type="text"
              value={profile.nss}
              onChange={(e) => setProfile({ ...profile, nss: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">NPSN</label>
            <input
              type="text"
              value={profile.npsn}
              onChange={(e) => setProfile({ ...profile, npsn: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Triwulan Laporan
            </label>
            <input
              type="text"
              value={profile.triwulan}
              onChange={(e) => setProfile({ ...profile, triwulan: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tahun Anggaran
            </label>
            <input
              type="text"
              value={profile.tahunAnggaran}
              onChange={(e) => setProfile({ ...profile, tahunAnggaran: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nomor Surat Pengantar
            </label>
            <input
              type="text"
              value={profile.nomorPengantar}
              onChange={(e) => setProfile({ ...profile, nomorPengantar: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Kepala Sekolah / KPA
            </label>
            <input
              type="text"
              value={profile.kepalaSekolah}
              onChange={(e) => setProfile({ ...profile, kepalaSekolah: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Bendahara BPOPP
            </label>
            <input
              type="text"
              value={profile.bendahara}
              onChange={(e) => setProfile({ ...profile, bendahara: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Kepala Cabang Dinas Pendidikan
            </label>
            <input
              type="text"
              value={profile.kepalaCabdin}
              onChange={(e) => setProfile({ ...profile, kepalaCabdin: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              NIP Kepala Cabang Dinas
            </label>
            <input
              type="text"
              value={profile.nipKepalaCabdin}
              onChange={(e) => setProfile({ ...profile, nipKepalaCabdin: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              SK Gubernur Rekonsiliasi
            </label>
            <input
              type="text"
              value={profile.skGubernurRekon}
              onChange={(e) => setProfile({ ...profile, skGubernurRekon: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Simpan Pengaturan Sekolah
          </button>
        </div>
      </form>

      {/* Master Kode Rekening */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Master Kode Rekening &amp; Pagu Anggaran BPOPP
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-3">Kode Rekening</th>
                <th className="py-2.5 px-3">Uraian Rekening</th>
                <th className="py-2.5 px-3 text-right">Pagu Anggaran (Rp)</th>
                <th className="py-2.5 px-3 text-right">Hapus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {codes.map((c) => (
                <tr key={c.kode}>
                  <td className="py-2.5 px-3 font-mono text-xs font-medium text-slate-800 whitespace-nowrap">
                    {c.kode}
                  </td>
                  <td className="py-2.5 px-3 text-slate-800">{c.uraian}</td>
                  <td className="py-2.5 px-3 text-right">
                    <input
                      type="number"
                      min={0}
                      value={c.paguAnggaran}
                      onChange={(e) =>
                        handlePaguChange(c.kode, Math.round(parseFloat(e.target.value) || 0))
                      }
                      className="w-36 px-2.5 py-1 text-right text-xs font-mono border border-slate-300 rounded"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleRemoveCode(c.kode)}
                      aria-label={`Hapus ${c.kode}`}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-3 border-t border-slate-100">
          <input
            type="text"
            value={newKode}
            onChange={(e) => setNewKode(e.target.value)}
            placeholder="Kode (cth: 5.2.2.05.01)"
            className="sm:col-span-3 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
          />
          <input
            type="text"
            value={newUraian}
            onChange={(e) => setNewUraian(e.target.value)}
            placeholder="Uraian jenis belanja"
            className="sm:col-span-5 px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <input
            type="number"
            min={0}
            value={newPagu}
            onChange={(e) => setNewPagu(e.target.value)}
            placeholder="Pagu (Rp)"
            className="sm:col-span-2 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
          />
          <button
            type="button"
            onClick={handleAddCode}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah
          </button>
        </div>
      </div>
    </div>
  );
}
