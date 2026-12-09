import { useEffect, useState } from 'react';
import {
  CalendarX2,
  CheckCircle2,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  AttendanceCode,
  BpoppState,
  HonorMember,
  HonorScheme,
  MonthlyAttendanceSheet,
} from '../types/bpopp';
import {
  buildIsoDay,
  computeEffectiveDaysCount,
  computeMemberMonthStats,
  generateAutoAttendanceDays,
  getPeriodMonths,
  getUnifiedPeriodHeading,
  isNonEffectiveDay,
} from '../utils/bpoppCalculations';
import {
  formatAngka,
  formatRupiah,
  formatTanggalIndonesia,
  getDaysInMonth,
  getLastDayOfMonthIso,
  getMonthLabel,
  isSunday,
} from '../utils/formatters';
import { SchoolLetterhead } from './SchoolLetterhead';

interface ReportAttendanceHonorProps {
  mode: 'hadir' | 'honor';
  state: BpoppState;
  selectedPeriod: string;
  forcedMonthStr?: string;
  onUpdateMembers: (members: HonorMember[]) => void;
  onUpdateMonthlySheet: (monthKey: string, sheet: MonthlyAttendanceSheet) => void;
  onUpdateHolidays?: (holidays: string[]) => void;
  onSyncHonorMonthToLedger: (
    year: number,
    monthStr: string,
    pttTotal: number,
    pttCount: number,
    ekstraTotal: number,
    ekstraCount: number
  ) => void;
  hideToolbar?: boolean;
}

const NEXT_CODE: Record<AttendanceCode, AttendanceCode> = {
  '1': '0',
  '0': 'S',
  S: 'I',
  I: 'A',
  A: '1',
};

const WEEKDAY_BUTTONS: { dow: number; label: string }[] = [
  { dow: 1, label: 'Sen' },
  { dow: 2, label: 'Sel' },
  { dow: 3, label: 'Rab' },
  { dow: 4, label: 'Kam' },
  { dow: 5, label: 'Jum' },
  { dow: 6, label: 'Sab' },
];

export function ReportAttendanceHonor({
  mode,
  state,
  selectedPeriod,
  forcedMonthStr,
  onUpdateMembers,
  onUpdateMonthlySheet,
  onUpdateHolidays,
  onSyncHonorMonthToLedger,
  hideToolbar = false,
}: ReportAttendanceHonorProps) {
  const periodMonths = forcedMonthStr
    ? [forcedMonthStr]
    : getPeriodMonths(selectedPeriod);
  const selectedYearNum = parseInt(state.profile.tahunAnggaran, 10) || 2026;
  const periodHeading = getUnifiedPeriodHeading(
    selectedPeriod,
    String(selectedYearNum)
  );

  const [selectedMonthNum, setSelectedMonthNum] = useState<string>(
    periodMonths[0] || '01'
  );

  useEffect(() => {
    const validMonths = forcedMonthStr
      ? [forcedMonthStr]
      : getPeriodMonths(selectedPeriod);
    if (!validMonths.includes(selectedMonthNum)) {
      setSelectedMonthNum(validMonths[0] || '01');
    }
  }, [selectedPeriod, forcedMonthStr, selectedMonthNum]);

  // Add Member quick state
  const [newNama, setNewNama] = useState('');
  const [newStatus, setNewStatus] = useState('Ekstra');
  const [newSkema, setNewSkema] = useState<HonorScheme>('pertemuan');
  const [newNominal, setNewNominal] = useState('90000');
  const [newPertemuan, setNewPertemuan] = useState('4');
  const [newRoutineDays, setNewRoutineDays] = useState<number[]>([3, 6]);
  const [newHolidayDate, setNewHolidayDate] = useState('');

  // Print mode toggle for Honor (PTT vs Ekstra)
  const [honorPrintPart, setHonorPrintPart] = useState<'all' | 'ptt' | 'ekstra'>('all');
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const activeMonthStr = forcedMonthStr || selectedMonthNum;
  const monthInt = parseInt(activeMonthStr, 10) || 1;
  const monthKey = `${selectedYearNum}-${activeMonthStr}`;
  const monthName = getMonthLabel(activeMonthStr);
  const holidays = state.holidays || [];
  const monthHolidays = holidays.filter((h) => h.startsWith(`${monthKey}-`)).sort();
  const effectiveDaysCount = computeEffectiveDaysCount(
    selectedYearNum,
    monthInt,
    holidays
  );

  const existingSheet = state.monthlyAttendance[monthKey];

  const getOrInitRecordForMonth = (mStr: string, member: HonorMember) => {
    const mInt = parseInt(mStr, 10) || 1;
    const mKey = `${selectedYearNum}-${mStr}`;
    const sheet = state.monthlyAttendance[mKey];
    const rec = sheet?.records?.[member.id];
    if (rec) return rec;
    const mEff = computeEffectiveDaysCount(selectedYearNum, mInt, holidays);
    const target = member.skema === 'bulanan' ? mEff : member.defaultPertemuan;
    return {
      memberId: member.id,
      targetPertemuan: target,
      days: generateAutoAttendanceDays(
        selectedYearNum,
        mInt,
        target,
        member.skema,
        member.routineDays || [],
        holidays
      ),
    };
  };

  const commitSheetRecordForMonth = (
    mStr: string,
    memberId: string,
    updater: (
      prev: ReturnType<typeof getOrInitRecordForMonth>
    ) => ReturnType<typeof getOrInitRecordForMonth>
  ) => {
    const mKey = `${selectedYearNum}-${mStr}`;
    const sheet = state.monthlyAttendance[mKey];
    const currentRecords = { ...(sheet?.records || {}) };
    const member = state.honorMembers.find((m) => m.id === memberId);
    if (!member) return;
    const prevRec =
      currentRecords[memberId] || getOrInitRecordForMonth(mStr, member);
    currentRecords[memberId] = updater(prevRec);
    onUpdateMonthlySheet(mKey, {
      monthKey: mKey,
      records: currentRecords,
    });
  };

  const handleToggleDay = (mStr: string, member: HonorMember, day: number) => {
    const mInt = parseInt(mStr, 10) || 1;
    if (isNonEffectiveDay(selectedYearNum, mInt, day, holidays)) return;
    commitSheetRecordForMonth(mStr, member.id, (prev) => {
      const currentVal = prev.days[day] || '0';
      const nextVal = NEXT_CODE[currentVal];
      return {
        ...prev,
        days: { ...prev.days, [day]: nextVal },
      };
    });
  };

  const handleTargetPertemuanChange = (member: HonorMember, count: number) => {
    const cleanCount = Math.max(0, Math.min(effectiveDaysCount, count));
    commitSheetRecordForMonth(activeMonthStr, member.id, (prev) => ({
      ...prev,
      targetPertemuan: cleanCount,
      days: generateAutoAttendanceDays(
        selectedYearNum,
        monthInt,
        cleanCount,
        member.skema,
        member.routineDays || [],
        holidays
      ),
    }));
  };

  const handleToggleMemberRoutineDay = (member: HonorMember, dow: number) => {
    const current = member.routineDays || [];
    const nextRoutine = current.includes(dow)
      ? current.filter((d) => d !== dow)
      : [...current, dow].sort((a, b) => a - b);

    const updatedMember: HonorMember = { ...member, routineDays: nextRoutine };
    onUpdateMembers(
      state.honorMembers.map((m) => (m.id === member.id ? updatedMember : m))
    );

    const prevRec =
      existingSheet?.records?.[member.id] ||
      getOrInitRecordForMonth(activeMonthStr, member);
    commitSheetRecordForMonth(activeMonthStr, member.id, () => ({
      ...prevRec,
      days: generateAutoAttendanceDays(
        selectedYearNum,
        monthInt,
        prevRec.targetPertemuan,
        member.skema,
        nextRoutine,
        holidays
      ),
    }));
  };

  const handleNominalMemberChange = (memberId: string, nominal: number) => {
    const cleanNominal = Math.max(0, Math.round(nominal));
    onUpdateMembers(
      state.honorMembers.map((m) =>
        m.id === memberId ? { ...m, nominal: cleanNominal } : m
      )
    );
  };

  const handleAutoGenerateMonth = (
    mStr: string = activeMonthStr,
    customHolidays: string[] = holidays
  ) => {
    const mInt = parseInt(mStr, 10) || 1;
    const mKey = `${selectedYearNum}-${mStr}`;
    const sheet = state.monthlyAttendance[mKey];
    const eff = computeEffectiveDaysCount(selectedYearNum, mInt, customHolidays);
    const nextRecords: MonthlyAttendanceSheet['records'] = {};
    for (const m of state.honorMembers) {
      const prev = sheet?.records?.[m.id];
      const target =
        m.skema === 'bulanan'
          ? eff
          : prev?.targetPertemuan ?? m.defaultPertemuan;
      nextRecords[m.id] = {
        memberId: m.id,
        targetPertemuan: target,
        nominalOverride: prev?.nominalOverride,
        days: generateAutoAttendanceDays(
          selectedYearNum,
          mInt,
          target,
          m.skema,
          m.routineDays || [],
          customHolidays
        ),
      };
    }
    onUpdateMonthlySheet(mKey, {
      monthKey: mKey,
      records: nextRecords,
    });
  };

  const handleAddHoliday = () => {
    if (!newHolidayDate || !onUpdateHolidays) return;
    if (holidays.includes(newHolidayDate)) return;
    const next = [...holidays, newHolidayDate].sort();
    onUpdateHolidays(next);
    handleAutoGenerateMonth(activeMonthStr, next);
    setNewHolidayDate('');
  };

  const handleRemoveHoliday = (isoDate: string) => {
    if (!onUpdateHolidays) return;
    const next = holidays.filter((h) => h !== isoDate);
    onUpdateHolidays(next);
    handleAutoGenerateMonth(activeMonthStr, next);
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNama.trim()) return;
    const nominalNum = Math.max(0, Math.round(parseFloat(newNominal) || 0));
    const targetNum = Math.max(0, Math.round(parseFloat(newPertemuan) || 0));
    const newId = `m-${Date.now()}`;
    const member: HonorMember = {
      id: newId,
      nama: newNama.trim(),
      status: newStatus.trim() || (newSkema === 'bulanan' ? 'PTT' : 'Ekstra'),
      skema: newSkema,
      nominal: nominalNum,
      defaultPertemuan: newSkema === 'bulanan' ? effectiveDaysCount : targetNum,
      routineDays: newSkema === 'pertemuan' ? newRoutineDays : undefined,
    };

    const nextMembers = [...state.honorMembers, member];
    onUpdateMembers(nextMembers);

    const currentRecords = { ...(existingSheet?.records || {}) };
    currentRecords[newId] = {
      memberId: newId,
      targetPertemuan: member.defaultPertemuan,
      days: generateAutoAttendanceDays(
        selectedYearNum,
        monthInt,
        member.defaultPertemuan,
        member.skema,
        member.routineDays || [],
        holidays
      ),
    };
    onUpdateMonthlySheet(monthKey, {
      monthKey,
      records: currentRecords,
    });

    setNewNama('');
  };

  const handleDeleteMember = (id: string) => {
    onUpdateMembers(state.honorMembers.filter((m) => m.id !== id));
  };

  // Helper to compute stats for any month
  const computeMonthAllData = (mStr: string) => {
    const mInt = parseInt(mStr, 10) || 1;
    const mKey = `${selectedYearNum}-${mStr}`;
    const mName = getMonthLabel(mStr);
    const mHeading = getUnifiedPeriodHeading(mStr, String(selectedYearNum));
    const sheet = state.monthlyAttendance[mKey];
    const daysCount = getDaysInMonth(selectedYearNum, mInt);
    const lastDayLabel = formatTanggalIndonesia(
      getLastDayOfMonthIso(selectedYearNum, mInt)
    );

    const rows = state.honorMembers.map((member) => {
      const rec = sheet?.records?.[member.id];
      const stats = computeMemberMonthStats(
        member,
        rec,
        selectedYearNum,
        mInt,
        holidays
      );
      return { member, stats };
    });

    const pttRows = rows.filter((r) => r.member.skema === 'bulanan');
    const ekstraRows = rows.filter((r) => r.member.skema === 'pertemuan');
    const totalPttHonor = pttRows.reduce((s, r) => s + r.stats.jumlahTerima, 0);
    const totalEkstraHadir = ekstraRows.reduce((s, r) => s + r.stats.hadir, 0);
    const totalEkstraHonor = ekstraRows.reduce(
      (s, r) => s + r.stats.jumlahTerima,
      0
    );

    return {
      mStr,
      mInt,
      mName,
      mHeading,
      daysCount,
      lastDayLabel,
      rows,
      pttRows,
      ekstraRows,
      totalPttHonor,
      totalEkstraHadir,
      totalEkstraHonor,
    };
  };

  const activeMonthData = computeMonthAllData(activeMonthStr);
  const allMonthDatas = periodMonths.map(computeMonthAllData);

  const handleSyncToLedger = () => {
    onSyncHonorMonthToLedger(
      selectedYearNum,
      activeMonthStr,
      activeMonthData.totalPttHonor,
      activeMonthData.pttRows.length,
      activeMonthData.totalEkstraHonor,
      activeMonthData.ekstraRows.length
    );
    setSyncNotice(
      `Honor bulan ${monthName} ${selectedYearNum} (PTT ${formatRupiah(activeMonthData.totalPttHonor, false)} + Ekstra ${formatRupiah(activeMonthData.totalEkstraHonor, false)}) berhasil disinkronkan.`
    );
    setTimeout(() => setSyncNotice(null), 5000);
  };

  const effectivePrintPart = hideToolbar ? 'all' : honorPrintPart;

  return (
    <div className="space-y-5">
      {/* Control Header & Automatic Generator Bar */}
      {!hideToolbar && (
        <div className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {mode === 'hadir' ? 'Daftar Hadir' : 'Tanda Terima Honor'} ·{' '}
                {periodHeading.line1}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleAutoGenerateMonth(activeMonthStr)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 cursor-pointer whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5 text-teal-700" />
                Generate Tanggal {monthName}
              </button>
              <button
                type="button"
                onClick={handleSyncToLedger}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-300 rounded-lg hover:bg-teal-100 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Sinkronkan Honor {monthName} ke BKU
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak {mode === 'hadir' ? 'Daftar Hadir' : 'Tanda Terima Honor'}{' '}
                {periodHeading.line1} (A4)
              </button>
            </div>
          </div>

          {/* Month selector solely for editing data within the selected Triwulan */}
          {periodMonths.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
              <span className="font-semibold text-slate-700">Edit Data Bulan:</span>
              {periodMonths.map((mStr) => {
                const active = mStr === activeMonthStr;
                return (
                  <button
                    key={mStr}
                    type="button"
                    onClick={() => setSelectedMonthNum(mStr)}
                    className={`px-3 py-1 rounded-md border font-medium cursor-pointer ${
                      active
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {getMonthLabel(mStr)} {selectedYearNum}
                  </button>
                );
              })}
            </div>
          )}

          {syncNotice && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-lg flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{syncNotice}</span>
            </div>
          )}

          {/* Hari Libur Nasional / Sekolah */}
          {onUpdateHolidays && (
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                <CalendarX2 className="w-3.5 h-3.5 text-slate-500" />
                Libur {monthName} {selectedYearNum}:
              </span>
              {monthHolidays.length === 0 ? (
                <span className="text-slate-400">Tidak ada tanggal libur tambahan</span>
              ) : (
                monthHolidays.map((h) => (
                  <span
                    key={h}
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 border border-slate-300 rounded text-[11px] font-mono text-slate-700"
                  >
                    {h.slice(8, 10)}/{h.slice(5, 7)}
                    <button
                      type="button"
                      onClick={() => handleRemoveHoliday(h)}
                      className="text-slate-500 hover:text-red-600 cursor-pointer"
                      aria-label={`Hapus libur ${h}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))
              )}
              <div className="inline-flex items-center gap-1.5 ml-auto">
                <input
                  type="date"
                  value={newHolidayDate}
                  onChange={(e) => setNewHolidayDate(e.target.value)}
                  className="px-2 py-1 text-xs border border-slate-300 rounded-md"
                />
                <button
                  type="button"
                  onClick={handleAddHoliday}
                  disabled={!newHolidayDate}
                  className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  + Libur
                </button>
              </div>
            </div>
          )}

          {/* Quick Add Form */}
          <form
            onSubmit={handleAddMember}
            className="space-y-2.5 pt-3 border-t border-slate-200"
          >
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                required
                value={newNama}
                onChange={(e) => setNewNama(e.target.value)}
                placeholder="Nama Pegawai / Pengajar Ekstra"
                className="sm:col-span-3 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
                placeholder="Status / Ekstra (cth: PTT, Music)"
                className="sm:col-span-2 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <select
                value={newSkema}
                onChange={(e) => {
                  const sk = e.target.value as HonorScheme;
                  setNewSkema(sk);
                  if (sk === 'bulanan') {
                    setNewStatus('PTT');
                    setNewNominal('200000');
                    setNewPertemuan(String(effectiveDaysCount));
                  } else {
                    setNewStatus('Ekstra');
                    setNewNominal('90000');
                    setNewPertemuan('4');
                  }
                }}
                className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="pertemuan">Per Pertemuan</option>
                <option value="bulanan">Gaji Bulanan (PTT)</option>
              </select>
              <input
                type="number"
                min={0}
                value={newNominal}
                onChange={(e) => setNewNominal(e.target.value)}
                placeholder="Nominal (Rp)"
                title="Nominal per pertemuan atau per bulan"
                className="sm:col-span-2 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                min={0}
                max={31}
                value={newPertemuan}
                onChange={(e) => setNewPertemuan(e.target.value)}
                placeholder="Pertemuan"
                title="Jumlah pertemuan bulan ini"
                className="sm:col-span-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Nama
              </button>
            </div>
            {newSkema === 'pertemuan' && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-medium">Hari Rutin Ekstra Baru:</span>
                {WEEKDAY_BUTTONS.map((w) => {
                  const active = newRoutineDays.includes(w.dow);
                  return (
                    <button
                      key={w.dow}
                      type="button"
                      onClick={() =>
                        setNewRoutineDays((prev) =>
                          prev.includes(w.dow)
                            ? prev.filter((d) => d !== w.dow)
                            : [...prev, w.dow].sort((a, b) => a - b)
                        )
                      }
                      className={`px-2 py-0.5 rounded border cursor-pointer ${
                        active
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>
            )}
          </form>

          {/* Quick Interactive Meeting & Nominal Adjuster Strip */}
          <details className="pt-2">
            <summary className="text-xs font-semibold text-teal-800 cursor-pointer select-none">
              Atur Cepat Hari Rutin, Jumlah Pertemuan &amp; Nominal Bulan {monthName}{' '}
              {selectedYearNum} ({activeMonthData.rows.length} personil)
            </summary>
            <div className="mt-3 max-h-72 overflow-y-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-1.5 px-2 text-left">Nama</th>
                    <th className="py-1.5 px-2 text-left">Status / Ekstra</th>
                    <th className="py-1.5 px-2 text-left">Hari Rutin Ekstra</th>
                    <th className="py-1.5 px-2 text-center">Pertemuan</th>
                    <th className="py-1.5 px-2 text-right">Nominal (Rp)</th>
                    <th className="py-1.5 px-2 text-right">Total Terima</th>
                    <th className="py-1.5 px-2 text-center">Hapus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeMonthData.rows.map(({ member, stats }) => (
                    <tr key={member.id}>
                      <td className="py-1.5 px-2 font-medium text-slate-900">
                        {member.nama}
                      </td>
                      <td className="py-1.5 px-2 text-slate-600">{member.status}</td>
                      <td className="py-1.5 px-2">
                        {member.skema === 'bulanan' ? (
                          <span className="text-slate-400">Harian (Sen–Sab)</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {WEEKDAY_BUTTONS.map((w) => {
                              const active = (member.routineDays || []).includes(
                                w.dow
                              );
                              return (
                                <button
                                  key={w.dow}
                                  type="button"
                                  onClick={() =>
                                    handleToggleMemberRoutineDay(member, w.dow)
                                  }
                                  className={`px-1.5 py-0.5 text-[10px] rounded border cursor-pointer ${
                                    active
                                      ? 'bg-teal-700 text-white border-teal-700'
                                      : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300'
                                  }`}
                                >
                                  {w.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </td>
                      <td className="py-1.5 px-2 text-center">
                        <input
                          type="number"
                          min={0}
                          max={effectiveDaysCount}
                          value={stats.hadir}
                          onChange={(e) =>
                            handleTargetPertemuanChange(
                              member,
                              parseInt(e.target.value, 10) || 0
                            )
                          }
                          className="w-16 px-1.5 py-0.5 text-center font-mono border border-slate-300 rounded"
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        <input
                          type="number"
                          min={0}
                          step={5000}
                          value={member.nominal}
                          onChange={(e) =>
                            handleNominalMemberChange(
                              member.id,
                              parseFloat(e.target.value) || 0
                            )
                          }
                          className="w-24 px-1.5 py-0.5 text-right font-mono border border-slate-300 rounded"
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono font-semibold text-teal-800">
                        {formatRupiah(stats.jumlahTerima, false)}
                      </td>
                      <td className="py-1.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteMember(member.id)}
                          className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          title="Hapus"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>

          {mode === 'honor' && (
            <div className="flex items-center gap-2 pt-2 border-t border-slate-100 text-xs">
              <span className="text-slate-500 font-medium">Tampilkan Cetak:</span>
              {(['all', 'ptt', 'ekstra'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setHonorPrintPart(p)}
                  className={`px-3 py-1 rounded-md border cursor-pointer ${
                    honorPrintPart === p
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {p === 'all'
                    ? 'Semua (PTT + Ekstra)'
                    : p === 'ptt'
                      ? 'Hanya PTT'
                      : 'Hanya Ekstra'}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 14. DAFTAR HADIR — Semua bulan pada Triwulan terpilih */}
      {mode === 'hadir' && (
        <div className="space-y-8 print:space-y-0">
          {allMonthDatas.map((mData, mIdx) => {
            const isLast = mIdx === allMonthDatas.length - 1;
            const dayNumbers = Array.from(
              { length: mData.daysCount },
              (_, i) => i + 1
            );
            return (
              <article
                key={mData.mStr}
                className={`sheet-calibri page-landscape bg-white border border-slate-300 shadow-sm print-reset p-5 sm:p-7 max-w-[1220px] mx-auto text-black ${
                  isLast ? '' : 'print-page-break mb-8 print:mb-0'
                }`}
              >
                <div className="bg-[#1F3864] text-white px-3 py-1.5 font-bold text-[13px] tracking-wide uppercase mb-2.5">
                  DAFTAR KEHADIRAN • PTT DAN EKSTRA — {mData.mHeading.line1} ·{' '}
                  {mData.mHeading.line2}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-black text-[9.5px]">
                    <thead>
                      <tr className="bg-[#1F3864] text-white font-bold text-center">
                        <th className="border border-black py-1 px-1 w-6">No</th>
                        <th className="border border-black py-1 px-1.5 text-left min-w-[140px]">
                          Nama
                        </th>
                        <th className="border border-black py-1 px-1.5 text-left min-w-[90px]">
                          Status
                        </th>
                        <th className="border border-black py-1 px-1 w-10">
                          Efektif
                        </th>
                        {dayNumbers.map((d) => {
                          const nonEff = isNonEffectiveDay(
                            selectedYearNum,
                            mData.mInt,
                            d,
                            holidays
                          );
                          return (
                            <th
                              key={d}
                              className={`border border-black py-1 px-0.5 w-5 ${
                                nonEff ? 'bg-slate-400 text-slate-950' : ''
                              }`}
                            >
                              {d}
                            </th>
                          );
                        })}
                        <th className="border border-black py-1 px-1 w-9">Hadir</th>
                        <th className="border border-black py-1 px-1 w-6">S</th>
                        <th className="border border-black py-1 px-1 w-6">I</th>
                        <th className="border border-black py-1 px-1 w-6">A</th>
                        <th className="border border-black py-1 px-1 w-9">%</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mData.rows.map(({ member, stats }, idx) => (
                        <tr key={member.id} className="hover:bg-slate-50/70">
                          <td className="border border-black py-0.5 px-1 text-center tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="border border-black py-0.5 px-1.5 whitespace-nowrap">
                            {member.nama}
                          </td>
                          <td className="border border-black py-0.5 px-1.5 whitespace-nowrap">
                            {member.status}
                          </td>
                          <td className="border border-black py-0.5 px-1 text-center tabular-nums">
                            {stats.efektif}
                          </td>
                          {dayNumbers.map((d) => {
                            const sunday = isSunday(
                              selectedYearNum,
                              mData.mInt,
                              d
                            );
                            const isHoliday = holidays.includes(
                              buildIsoDay(selectedYearNum, mData.mInt, d)
                            );
                            const nonEff = sunday || isHoliday;
                            const val = stats.days[d] || '0';
                            return (
                              <td
                                key={d}
                                onClick={() =>
                                  handleToggleDay(mData.mStr, member, d)
                                }
                                title={
                                  sunday
                                    ? 'Hari Minggu (Non-efektif)'
                                    : isHoliday
                                      ? 'Hari Libur Nasional/Sekolah'
                                      : `Tanggal ${d} ${mData.mName} — Klik untuk ganti`
                                }
                                className={`border border-black py-0.5 px-0 text-center tabular-nums select-none ${
                                  nonEff
                                    ? 'bg-slate-300 text-slate-700'
                                    : val === '1'
                                      ? 'cursor-pointer font-bold text-black'
                                      : val !== '0'
                                        ? 'cursor-pointer font-bold bg-amber-100 text-amber-900'
                                        : 'cursor-pointer text-slate-700'
                                }`}
                              >
                                {val}
                              </td>
                            );
                          })}
                          <td className="border border-black py-0.5 px-1 text-center tabular-nums font-bold">
                            {stats.hadir}
                          </td>
                          <td className="border border-black py-0.5 px-1 text-center tabular-nums">
                            {stats.sakit}
                          </td>
                          <td className="border border-black py-0.5 px-1 text-center tabular-nums">
                            {stats.izin}
                          </td>
                          <td className="border border-black py-0.5 px-1 text-center tabular-nums">
                            {stats.alpha}
                          </td>
                          <td className="border border-black py-0.5 px-1 text-center tabular-nums">
                            {stats.pct}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-2 gap-8 text-[11px] mt-5 px-12 print-avoid-break">
                  <div>
                    <p>Mengetahui,</p>
                    <p>Kepala Sekolah</p>
                    <div className="h-14" />
                    <p className="font-bold underline underline-offset-2">
                      {state.profile.kepalaSekolah}
                    </p>
                  </div>
                  <div className="pl-24">
                    <p>
                      {state.profile.kota}, {mData.lastDayLabel}
                    </p>
                    <p>Bendahara</p>
                    <div className="h-14" />
                    <p className="font-bold underline underline-offset-2">
                      {state.profile.bendahara}
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* 15. DAFTAR HONOR — Semua bulan pada Triwulan terpilih */}
      {mode === 'honor' && (
        <div className="space-y-8 print:space-y-0">
          {allMonthDatas.map((mData, mIdx) => {
            const isLastMonth = mIdx === allMonthDatas.length - 1;
            const showPtt =
              effectivePrintPart === 'all' || effectivePrintPart === 'ptt';
            const showEkstra =
              effectivePrintPart === 'all' || effectivePrintPart === 'ekstra';

            return (
              <div key={mData.mStr} className="space-y-8 print:space-y-0">
                {/* Honor PTT */}
                {showPtt && (
                  <article
                    className={`sheet-calibri bg-white border border-slate-300 shadow-sm print-reset p-8 sm:p-11 max-w-[820px] min-h-[1040px] mx-auto flex flex-col justify-start text-[12px] text-black ${
                      showEkstra || !isLastMonth
                        ? 'print-page-break mb-8 print:mb-0'
                        : ''
                    }`}
                  >
                    <div>
                      <SchoolLetterhead profile={state.profile} />

                      <div className="text-center my-4 font-bold text-[13px] leading-snug">
                        <p>TANDA TERIMA HONOR</p>
                        <p>{state.profile.namaSekolah}</p>
                        <p>{mData.mHeading.line1}</p>
                        <p>{mData.mHeading.line2}</p>
                      </div>

                      <table className="w-full border-collapse border border-black text-[11px]">
                        <thead>
                          <tr className="font-bold text-center">
                            <th className="border border-black py-1.5 px-2 w-10">
                              No
                            </th>
                            <th className="border border-black py-1.5 px-3">
                              NAMA
                            </th>
                            <th className="border border-black py-1.5 px-2 w-20">
                              STATUS
                            </th>
                            <th className="border border-black py-1.5 px-2 w-36">
                              JUMLAH TERIMA
                            </th>
                            <th className="border border-black py-1.5 px-3 w-48">
                              TANDA TANGAN
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {mData.pttRows.map(({ member, stats }, idx) => (
                            <tr key={member.id}>
                              <td className="border border-black py-2 px-1.5 text-center tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="border border-black py-2 px-2.5">
                                {member.nama}
                              </td>
                              <td className="border border-black py-2 px-2 text-center">
                                {member.status}
                              </td>
                              <td className="border border-black py-2 px-2">
                                <div className="flex justify-between tabular-nums">
                                  <span>Rp</span>
                                  <span>
                                    {formatAngka(stats.jumlahTerima, false)}
                                  </span>
                                </div>
                              </td>
                              <td className="border border-black py-2 px-2.5 tabular-nums">
                                <span
                                  className={
                                    idx % 2 === 0
                                      ? 'block text-left'
                                      : 'block text-center'
                                  }
                                >
                                  {idx + 1}
                                </span>
                              </td>
                            </tr>
                          ))}
                          <tr className="font-bold">
                            <td
                              colSpan={3}
                              className="border border-black py-1.5 px-3 text-center"
                            >
                              TOTAL
                            </td>
                            <td className="border border-black py-1.5 px-2">
                              <div className="flex justify-between tabular-nums">
                                <span>Rp</span>
                                <span>
                                  {formatAngka(mData.totalPttHonor, false)}
                                </span>
                              </div>
                            </td>
                            <td className="border border-black py-1.5 px-3" />
                          </tr>
                        </tbody>
                      </table>

                      <div className="grid grid-cols-2 gap-8 text-[11px] mt-6 px-8 print-avoid-break">
                        <div>
                          <p>Mengetahui,</p>
                          <p>Kepala Sekolah</p>
                          <div className="h-14" />
                          <p className="font-bold underline underline-offset-2">
                            {state.profile.kepalaSekolah}
                          </p>
                        </div>
                        <div className="pl-16">
                          <p>
                            {state.profile.kota}, {mData.lastDayLabel}
                          </p>
                          <p>Bendahara</p>
                          <div className="h-14" />
                          <p className="font-bold underline underline-offset-2">
                            {state.profile.bendahara}
                          </p>
                        </div>
                      </div>
                    </div>
                  </article>
                )}

                {/* Honor Ekstra */}
                {showEkstra && (
                  <article
                    className={`sheet-calibri bg-white border border-slate-300 shadow-sm print-reset p-8 sm:p-11 max-w-[820px] min-h-[1040px] mx-auto flex flex-col justify-start text-[11.5px] text-black ${
                      !isLastMonth ? 'print-page-break mb-8 print:mb-0' : ''
                    }`}
                  >
                    <div>
                      <SchoolLetterhead profile={state.profile} />

                      <div className="text-center my-4 font-bold text-[13px] leading-snug">
                        <p>TANDA TERIMA HONOR</p>
                        <p>{state.profile.namaSekolah}</p>
                        <p>{mData.mHeading.line1}</p>
                        <p>{mData.mHeading.line2}</p>
                      </div>

                      <table className="w-full border-collapse border border-black text-[10.5px]">
                        <thead>
                          <tr className="font-bold text-center leading-tight">
                            <th className="border border-black py-1.5 px-1.5 w-10">
                              No
                            </th>
                            <th className="border border-black py-1.5 px-2">
                              NAMA
                            </th>
                            <th className="border border-black py-1.5 px-2 w-28">
                              PENGAJAR
                            </th>
                            <th className="border border-black py-1.5 px-1.5 w-14">
                              JUMLAH HADIR
                            </th>
                            <th className="border border-black py-1.5 px-2 w-20">
                              NOMINAL
                            </th>
                            <th className="border border-black py-1.5 px-2 w-24">
                              JUMLAH TERIMA
                            </th>
                            <th className="border border-black py-1.5 px-2 w-36">
                              TANDA TANGAN
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {mData.ekstraRows.map(({ member, stats }, idx) => (
                            <tr key={member.id}>
                              <td className="border border-black py-1.5 px-1 text-center tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="border border-black py-1.5 px-2">
                                {member.nama}
                              </td>
                              <td className="border border-black py-1.5 px-2 text-center">
                                {member.status}
                              </td>
                              <td className="border border-black py-1.5 px-1.5 text-center tabular-nums">
                                {stats.hadir}
                              </td>
                              <td className="border border-black py-1.5 px-2 text-right tabular-nums">
                                {formatAngka(stats.nominal, false)}
                              </td>
                              <td className="border border-black py-1.5 px-2 text-right tabular-nums">
                                {formatAngka(stats.jumlahTerima, false)}
                              </td>
                              <td className="border border-black py-1.5 px-2 tabular-nums">
                                <span
                                  className={
                                    idx % 2 === 0
                                      ? 'block text-left'
                                      : 'block text-center'
                                  }
                                >
                                  {idx + 1}
                                </span>
                              </td>
                            </tr>
                          ))}
                          <tr className="font-bold">
                            <td
                              colSpan={3}
                              className="border border-black py-1.5 px-2 text-center"
                            >
                              TOTAL
                            </td>
                            <td className="border border-black py-1.5 px-1.5 text-center tabular-nums">
                              {mData.totalEkstraHadir}
                            </td>
                            <td className="border border-black py-1.5 px-2" />
                            <td className="border border-black py-1.5 px-2 text-right tabular-nums">
                              {formatAngka(mData.totalEkstraHonor, false)}
                            </td>
                            <td className="border border-black py-1.5 px-2" />
                          </tr>
                        </tbody>
                      </table>

                      <div className="grid grid-cols-2 gap-8 text-[11px] mt-5 px-8 print-avoid-break">
                        <div>
                          <p>Mengetahui,</p>
                          <p>Kepala Sekolah</p>
                          <div className="h-14" />
                          <p className="font-bold underline underline-offset-2">
                            {state.profile.kepalaSekolah}
                          </p>
                        </div>
                        <div className="pl-16">
                          <p>
                            {state.profile.kota}, {mData.lastDayLabel}
                          </p>
                          <p>Bendahara</p>
                          <div className="h-14" />
                          <p className="font-bold underline underline-offset-2">
                            {state.profile.bendahara}
                          </p>
                        </div>
                      </div>
                    </div>
                  </article>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
