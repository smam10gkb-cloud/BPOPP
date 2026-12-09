import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  Info,
  Plus,
  Printer,
  ReceiptText,
} from 'lucide-react';
import { ActiveTab, BpoppState, BpoppTransaction } from '../types/bpopp';
import {
  AccountingAlert,
  computeAccountingAlerts,
  computeBkpBankLedger,
  computeBkpTunaiLedger,
  computeBkuLedger,
  computeQuarterlySummary,
  computeRekap14Columns,
  sortTransactionsChronological,
} from '../utils/bpoppCalculations';
import {
  formatRupiah,
  formatTanggalShort,
  getMonthLabel,
} from '../utils/formatters';

interface DashboardViewProps {
  state: BpoppState;
  selectedPeriod: string;
  alerts?: AccountingAlert[];
  onNavigate: (tab: ActiveTab) => void;
  onSelectPeriod?: (period: string) => void;
  onOpenNewTransaction: () => void;
  onSelectKwitansi: (txId: string) => void;
  onExportExcel: () => void;
}

export function DashboardView({
  state,
  selectedPeriod,
  alerts,
  onNavigate,
  onSelectPeriod,
  onOpenNewTransaction,
  onSelectKwitansi,
  onExportExcel,
}: DashboardViewProps) {
  const activeAlerts = alerts ?? computeAccountingAlerts(state, selectedPeriod);
  const bku = computeBkuLedger(state.transactions, selectedPeriod, true);
  const kas = computeBkpTunaiLedger(state.transactions, selectedPeriod);
  const bank = computeBkpBankLedger(state.transactions, selectedPeriod);
  const rekap = computeRekap14Columns(state, selectedPeriod);
  const quarters = computeQuarterlySummary(state);

  const activePct =
    rekap.penerimaanBpoppResmi > 0
      ? Math.min(
          999,
          Math.round((rekap.grandTotal / rekap.penerimaanBpoppResmi) * 1000) / 10
        )
      : 0;

  const totalTahunPenerimaan = quarters.reduce((s, q) => s + q.penerimaan, 0);
  const totalTahunPengeluaran = quarters.reduce((s, q) => s + q.pengeluaran, 0);
  const totalTahunSisa = totalTahunPenerimaan - totalTahunPengeluaran;
  const totalTahunPct =
    totalTahunPenerimaan > 0
      ? Math.min(
          999,
          Math.round((totalTahunPengeluaran / totalTahunPenerimaan) * 1000) / 10
        )
      : 0;

  const recentTransactions: BpoppTransaction[] = sortTransactionsChronological(
    state.transactions
  )
    .reverse()
    .slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
            <span>{state.profile.namaSekolah}</span>
            <span aria-hidden="true">·</span>
            <span>TA {state.profile.tahunAnggaran}</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-teal-800">{getMonthLabel(selectedPeriod)}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Ringkasan BPOPP
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Unduh Excel
          </button>
          <button
            type="button"
            onClick={() => onNavigate('cetak_semua')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-300 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak Bundel Laporan
          </button>
          <button
            type="button"
            onClick={onOpenNewTransaction}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Input Transaksi
          </button>
        </div>
      </div>

      {/* 4-Column Active Period Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Penerimaan Dana BPOPP</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatRupiah(rekap.penerimaanBpoppResmi, false)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            BKU Masuk:{' '}
            <span className="font-mono tabular-nums">
              {formatRupiah(bku.totalPenerimaanSdIni, false)}
            </span>
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Pengeluaran Periode</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatRupiah(rekap.grandTotal, false)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Pegawai {formatRupiah(rekap.belanjaPegawai, false)} · Brg/Jasa{' '}
            {formatRupiah(rekap.belanjaBarangJasa, false)}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Saldo Kas &amp; Bank</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-teal-800">
            {formatRupiah(bku.saldoAkhir, false)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Tunai <span className="font-mono tabular-nums">{formatRupiah(kas.saldoAkhir, false)}</span>{' '}
            · Bank <span className="font-mono tabular-nums">{formatRupiah(bank.saldoAkhir, false)}</span>
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Realisasi Laporan (%)</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {activePct}%
          </p>
          <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-teal-600 transition-all"
              style={{ width: `${Math.min(100, activePct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Ringkasan Triwulan 1, 2, 3, 4 */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Ringkasan Penerimaan &amp; Pengeluaran Triwulan 1–4 ({state.profile.tahunAnggaran})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4 text-left">Periode</th>
                <th className="py-2.5 px-4 text-left">Bulan</th>
                <th className="py-2.5 px-4 text-right">Penerimaan Dana</th>
                <th className="py-2.5 px-4 text-right">Pengeluaran</th>
                <th className="py-2.5 px-4 text-right">Sisa Dana</th>
                <th className="py-2.5 px-4 text-right">% Laporan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {quarters.map((q) => {
                const isSelected = selectedPeriod === q.id;
                return (
                  <tr
                    key={q.id}
                    onClick={() => onSelectPeriod?.(q.id)}
                    className={`transition-colors ${
                      onSelectPeriod ? 'cursor-pointer hover:bg-teal-50/40' : ''
                    } ${isSelected ? 'bg-teal-50/70' : ''}`}
                  >
                    <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      {q.label}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {q.monthsLabel}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-800 whitespace-nowrap">
                      {formatRupiah(q.penerimaan, false)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatRupiah(q.pengeluaran, false)}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                        q.sisa < 0 ? 'text-amber-700 font-semibold' : 'text-slate-700'
                      }`}
                    >
                      {formatRupiah(q.sisa, false)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden hidden sm:block">
                          <div
                            className="h-full bg-teal-600"
                            style={{ width: `${Math.min(100, q.persenRealisasi)}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-xs font-semibold text-slate-900 w-12 text-right">
                          {q.persenRealisasi}%
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
              <tr className="bg-slate-50 font-semibold border-t border-slate-200">
                <td colSpan={2} className="py-2.5 px-4 text-slate-900">
                  Total Tahun {state.profile.tahunAnggaran}
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-800">
                  {formatRupiah(totalTahunPenerimaan, false)}
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                  {formatRupiah(totalTahunPengeluaran, false)}
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                  {formatRupiah(totalTahunSisa, false)}
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-teal-800">
                  {totalTahunPct}%
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Notifikasi Kesesuaian (Eksklusif di Ringkasan) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            {activeAlerts.filter((a) => a.severity !== 'info').length === 0 ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <h2 className="text-sm font-semibold text-slate-900">
              Notifikasi Kesesuaian Pembukuan
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            {activeAlerts.length === 0
              ? 'Semua saldo seimbang'
              : `${activeAlerts.length} catatan pemeriksaan`}
          </span>
        </div>

        {activeAlerts.length === 0 ? (
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg px-4 py-2.5 text-xs text-emerald-900">
            Seluruh transaksi, BKU, Kas Tunai, Bank, Pajak, dan Register Penutupan Kas telah seimbang.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {activeAlerts.map((a) => (
              <div
                key={a.id}
                className={`rounded-lg border p-3 text-xs flex items-start justify-between gap-3 ${
                  a.severity === 'error'
                    ? 'bg-red-50/80 border-red-200 text-red-950'
                    : a.severity === 'warning'
                      ? 'bg-amber-50/80 border-amber-200 text-amber-950'
                      : 'bg-sky-50/80 border-sky-200 text-sky-950'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  {a.severity === 'info' ? (
                    <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        a.severity === 'error' ? 'text-red-700' : 'text-amber-700'
                      }`}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold">{a.title}</p>
                    <p className="mt-0.5 opacity-90 leading-snug">{a.description}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(a.targetTab)}
                  className="shrink-0 px-2.5 py-1 text-[11px] font-medium bg-white/90 border border-slate-300 rounded-md hover:bg-white text-slate-800 cursor-pointer whitespace-nowrap"
                >
                  Periksa →
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Transaksi Terbaru */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="text-sm font-semibold text-slate-900">Transaksi Terbaru</h2>
          <button
            type="button"
            onClick={() => onNavigate('transaksi')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Kelola Semua Transaksi
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4 whitespace-nowrap">Tanggal</th>
                <th className="py-2.5 px-4 whitespace-nowrap">No. Bukti</th>
                <th className="py-2.5 px-4 whitespace-nowrap">No. Kode</th>
                <th className="py-2.5 px-4">Uraian</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Nominal</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Kwitansi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentTransactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                    {formatTanggalShort(tx.tanggal)}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-xs font-medium text-slate-800 whitespace-nowrap">
                    {tx.nomorBku}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                    {tx.kodeRekening || '-'}
                  </td>
                  <td className="py-2.5 px-4 text-slate-900">
                    <span className="font-medium">{tx.uraian}</span>
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                      tx.jenis === 'penerimaan' ? 'text-emerald-700' : 'text-slate-900'
                    }`}
                  >
                    {tx.jenis === 'penerimaan' ? '+' : ''}
                    {formatRupiah(tx.nominal, true)}
                  </td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    {tx.jenis === 'pengeluaran' ? (
                      <button
                        type="button"
                        onClick={() => onSelectKwitansi(tx.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                      >
                        <ReceiptText className="w-3.5 h-3.5" />
                        Buka
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">Masuk</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
