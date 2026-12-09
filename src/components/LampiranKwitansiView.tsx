import { useEffect, useState } from 'react';
import {
  CalendarDays,
  Coins,
  FileImage,
  Printer,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BpoppState,
  BpoppTransaction,
  HonorMember,
  MonthlyAttendanceSheet,
  NotaAttachment,
  SchoolProfile,
} from '../types/bpopp';
import {
  getUnifiedPeriodHeading,
  isPelunasanPinjamTx,
  matchesPeriod,
  sortTransactionsChronological,
} from '../utils/bpoppCalculations';
import { formatRupiah, formatTanggalShort } from '../utils/formatters';
import { ReportAttendanceHonor } from './ReportAttendanceHonor';

interface PrintableNotasSectionProps {
  transactions: BpoppTransaction[];
  notas: NotaAttachment[];
  profile: SchoolProfile;
  selectedPeriod: string;
}

export function PrintableNotasSection({
  transactions,
  notas,
  profile,
  selectedPeriod,
}: PrintableNotasSectionProps) {
  const expenses = sortTransactionsChronological(transactions).filter(
    (t) =>
      t.jenis === 'pengeluaran' &&
      !isPelunasanPinjamTx(t) &&
      matchesPeriod(t.tanggal, selectedPeriod)
  );

  const attachedPairs = expenses
    .map((tx) => ({
      tx,
      nota: notas.find((n) => n.transactionId === tx.id),
    }))
    .filter(
      (pair): pair is { tx: BpoppTransaction; nota: NotaAttachment } =>
        !!pair.nota
    );

  if (attachedPairs.length === 0) return null;

  const pages: { tx: BpoppTransaction; nota: NotaAttachment }[][] = [];
  for (let i = 0; i < attachedPairs.length; i += 2) {
    pages.push(attachedPairs.slice(i, i + 2));
  }

  return (
    <div className="space-y-8 print:space-y-0">
      {pages.map((pairList, pIdx) => {
        const isLast = pIdx === pages.length - 1;
        return (
          <article
            key={pairList.map((p) => p.tx.id).join('-')}
            className={`sheet-calibri bg-white border border-slate-300 shadow-sm print-reset p-8 sm:p-10 max-w-[820px] min-h-[1040px] mx-auto text-[11px] text-black flex flex-col gap-5 ${
              isLast ? '' : 'print-page-break mb-8 print:mb-0'
            }`}
          >
            <div className="border-b-2 border-black pb-1.5 flex items-center justify-between font-bold text-[12px] uppercase">
              <span>LAMPIRAN NOTA / BUKTI TRANSAKSI</span>
              <span>{profile.namaSekolah}</span>
            </div>

            <div className="flex-1 flex flex-col gap-5">
              {pairList.map(({ tx, nota }) => (
                <div
                  key={tx.id}
                  className="border border-black p-3 flex flex-col gap-2 print-avoid-break"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-1.5 text-[10.5px]">
                    <div className="font-bold">
                      No. Bukti: {tx.nomorBku} · {formatTanggalShort(tx.tanggal)}{' '}
                      — {tx.uraian}
                    </div>
                    <div className="font-bold tabular-nums">
                      {formatRupiah(tx.nominal, false)}
                    </div>
                  </div>
                  <div className="flex items-center justify-center bg-slate-50/40 min-h-[340px] max-h-[395px] overflow-hidden">
                    <img
                      src={nota.dataUrl}
                      alt={nota.fileName}
                      className="max-h-[385px] w-auto object-contain"
                    />
                  </div>
                </div>
              ))}
            </div>
          </article>
        );
      })}
    </div>
  );
}

interface LampiranKwitansiViewProps {
  state: BpoppState;
  selectedPeriod: string;
  initialSubTab?: 'hadir' | 'honor' | 'nota';
  notas: NotaAttachment[];
  onUploadNota: (txId: string, file: File) => Promise<void>;
  onDeleteNota: (notaId: string) => Promise<void>;
  onUpdateMembers: (members: HonorMember[]) => void;
  onUpdateMonthlySheet: (monthKey: string, sheet: MonthlyAttendanceSheet) => void;
  onUpdateHolidays: (holidays: string[]) => void;
  onSyncHonorMonthToLedger: (
    year: number,
    monthStr: string,
    pttTotal: number,
    pttCount: number,
    ekstraTotal: number,
    ekstraCount: number
  ) => void;
}

export function LampiranKwitansiView({
  state,
  selectedPeriod,
  initialSubTab = 'hadir',
  notas,
  onUploadNota,
  onDeleteNota,
  onUpdateMembers,
  onUpdateMonthlySheet,
  onUpdateHolidays,
  onSyncHonorMonthToLedger,
}: LampiranKwitansiViewProps) {
  const [subTab, setSubTab] = useState<'hadir' | 'honor' | 'nota'>(
    initialSubTab
  );

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const heading = getUnifiedPeriodHeading(
    selectedPeriod,
    state.profile.tahunAnggaran
  );

  const expenses = sortTransactionsChronological(state.transactions).filter(
    (t) =>
      t.jenis === 'pengeluaran' &&
      !isPelunasanPinjamTx(t) &&
      matchesPeriod(t.tanggal, selectedPeriod)
  );

  const uploadedNotaCount = expenses.filter((t) =>
    notas.some((n) => n.transactionId === t.id)
  ).length;

  return (
    <div className="space-y-5">
      {/* Sub-navigation for Lampiran Kwitansi */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('hadir')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
              subTab === 'hadir'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            Daftar Hadir
          </button>
          <button
            type="button"
            onClick={() => setSubTab('honor')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
              subTab === 'honor'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            Tanda Terima Honor
          </button>
          <button
            type="button"
            onClick={() => setSubTab('nota')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
              subTab === 'nota'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <FileImage className="w-3.5 h-3.5" />
            Nota Pembelian ({uploadedNotaCount}/{expenses.length})
          </button>
        </div>
      </div>

      {subTab === 'hadir' && (
        <ReportAttendanceHonor
          mode="hadir"
          state={state}
          selectedPeriod={selectedPeriod}
          onUpdateMembers={onUpdateMembers}
          onUpdateMonthlySheet={onUpdateMonthlySheet}
          onUpdateHolidays={onUpdateHolidays}
          onSyncHonorMonthToLedger={onSyncHonorMonthToLedger}
        />
      )}

      {subTab === 'honor' && (
        <ReportAttendanceHonor
          mode="honor"
          state={state}
          selectedPeriod={selectedPeriod}
          onUpdateMembers={onUpdateMembers}
          onUpdateMonthlySheet={onUpdateMonthlySheet}
          onUpdateHolidays={onUpdateHolidays}
          onSyncHonorMonthToLedger={onSyncHonorMonthToLedger}
        />
      )}

      {subTab === 'nota' && (
        <div className="space-y-6">
          <div className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Unggah Nota / Struk Belanja ({heading.line1} · {heading.line2})
                </h2>
              </div>
              <button
                type="button"
                disabled={uploadedNotaCount === 0}
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Lampiran Nota {heading.line1} ({uploadedNotaCount})
              </button>
            </div>

            {expenses.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Belum ada transaksi pengeluaran pada periode ini.
              </p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3 text-left">Tanggal</th>
                      <th className="py-2 px-3 text-left">No. Bukti</th>
                      <th className="py-2 px-3 text-left">Uraian Pengeluaran</th>
                      <th className="py-2 px-3 text-right">Nominal</th>
                      <th className="py-2 px-3 text-center">File Nota</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {expenses.map((tx) => {
                      const existingNota = notas.find(
                        (n) => n.transactionId === tx.id
                      );
                      return (
                        <tr key={tx.id} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 font-mono whitespace-nowrap text-slate-600">
                            {formatTanggalShort(tx.tanggal)}
                          </td>
                          <td className="py-2 px-3 font-mono whitespace-nowrap font-medium text-slate-800">
                            {tx.nomorBku}
                          </td>
                          <td className="py-2 px-3 text-slate-900">{tx.uraian}</td>
                          <td className="py-2 px-3 text-right font-mono whitespace-nowrap font-semibold text-slate-900">
                            {formatRupiah(tx.nominal, false)}
                          </td>
                          <td className="py-2 px-3 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <label className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-teal-50 text-teal-800 border border-teal-200 rounded hover:bg-teal-100 cursor-pointer">
                                <Upload className="w-3 h-3" />
                                {existingNota ? 'Ganti Nota' : 'Unggah Nota'}
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) void onUploadNota(tx.id, file);
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                              {existingNota && (
                                <button
                                  type="button"
                                  onClick={() => void onDeleteNota(existingNota.id)}
                                  className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                  title="Hapus Nota"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <PrintableNotasSection
            transactions={state.transactions}
            notas={notas}
            profile={state.profile}
            selectedPeriod={selectedPeriod}
          />
        </div>
      )}
    </div>
  );
}
