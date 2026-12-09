import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Printer,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { AccountCode, BpoppTransaction, ImportedWorkbook } from '../types/bpopp';
import {
  isPelunasanPinjamTx,
  isPencairanBankTx,
  isPinjamMajelisTx,
} from '../utils/bpoppCalculations';
import {
  detectDuplicateBku,
  downloadImportTemplateWorkbook,
  downloadSimpleImportTemplateWorkbook,
  extractTransactionsFromWorkbook,
  parseExcelOrCsvFile,
} from '../utils/excelEngine';
import { formatRupiah, formatTanggalShort } from '../utils/formatters';

interface ExcelWorkbookViewProps {
  workbook: ImportedWorkbook | null;
  existingTransactions: BpoppTransaction[];
  accountCodes: AccountCode[];
  onWorkbookLoaded: (wb: ImportedWorkbook) => void;
  onImportTransactions: (txs: BpoppTransaction[], replaceAll: boolean) => void;
}

export function ExcelWorkbookView({
  workbook,
  existingTransactions,
  accountCodes,
  onWorkbookLoaded,
  onImportTransactions,
}: ExcelWorkbookViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileProcess = async (file: File) => {
    setIsLoading(true);
    setErrorMsg(null);
    setSyncNotice(null);
    try {
      const parsed = await parseExcelOrCsvFile(file);
      if (parsed.sheets.length === 0) {
        setErrorMsg('File tidak memiliki sheet yang dapat dibaca.');
      } else {
        onWorkbookLoaded(parsed);
        setActiveSheetIdx(0);
      }
    } catch {
      setErrorMsg(
        'Gagal membaca file. Pastikan file berformat .xlsx, .xls, atau .csv yang valid.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadAttachedCsv = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    setSyncNotice(null);
    try {
      const res = await fetch(
        '/assets/aistudio/Laporan_BPOPP_SMAMIO_Terintegrasi_45b7c145.csv'
      );
      if (!res.ok) throw new Error('File lampiran tidak ditemukan');
      const blob = await res.blob();
      const file = new File([blob], 'Laporan_BPOPP_SMAMIO_Terintegrasi_45b7c145.csv', {
        type: 'text/csv',
      });
      const parsed = await parseExcelOrCsvFile(file);
      onWorkbookLoaded(parsed);
      setActiveSheetIdx(0);
    } catch {
      setErrorMsg('Tidak dapat memuat file CSV terlampir.');
    } finally {
      setIsLoading(false);
    }
  };

  const detectedTransactions = workbook
    ? extractTransactionsFromWorkbook(workbook, existingTransactions)
    : [];
  const { uniqueTransactions, duplicateTransactions } = detectDuplicateBku(
    detectedTransactions,
    existingTransactions
  );
  const activeSheet = workbook?.sheets[activeSheetIdx] || workbook?.sheets[0];

  const stats = detectedTransactions.reduce(
    (acc, t) => {
      if (isPinjamMajelisTx(t)) acc.pinjam += 1;
      else if (isPelunasanPinjamTx(t)) acc.lunas += 1;
      else if (t.jenis === 'tarik_tunai') acc.tarik += 1;
      else if (isPencairanBankTx(t)) acc.cair += 1;
      else if (t.jenis === 'pengeluaran' && t.metode === 'bank') acc.belanjaBank += 1;
      else if (t.jenis === 'pengeluaran') acc.belanjaTunai += 1;
      if (t.inventaris?.isInventaris) acc.inventaris += 1;
      return acc;
    },
    { cair: 0, tarik: 0, belanjaTunai: 0, belanjaBank: 0, pinjam: 0, lunas: 0, inventaris: 0 }
  );

  const hasAnyPencairan =
    detectedTransactions.some(isPencairanBankTx) ||
    existingTransactions.some(isPencairanBankTx);
  const hasImportedExpenses = stats.belanjaTunai + stats.belanjaBank > 0;

  const handleSync = (mode: 'unique' | 'all' | 'replace') => {
    if (detectedTransactions.length === 0) return;
    if (mode === 'unique') {
      if (uniqueTransactions.length === 0) return;
      onImportTransactions(uniqueTransactions, false);
      setSyncNotice(
        `${uniqueTransactions.length} transaksi baru berhasil ditambahkan & disesuaikan otomatis (${duplicateTransactions.length} No. BKU ganda dilewati).`
      );
    } else if (mode === 'all') {
      onImportTransactions(detectedTransactions, false);
      setSyncNotice(
        `${detectedTransactions.length} transaksi dari Excel berhasil disesuaikan otomatis ke 15 laporan BPOPP.`
      );
    } else {
      onImportTransactions(detectedTransactions, true);
      setSyncNotice(
        `${detectedTransactions.length} transaksi dari Excel berhasil menggantikan data ledger & disesuaikan otomatis.`
      );
    }
  };

  const getBadgeText = (t: BpoppTransaction) => {
    if (isPinjamMajelisTx(t)) return 'Pinjam Majelis';
    if (isPelunasanPinjamTx(t)) return 'Pelunasan Pinjam';
    if (t.jenis === 'tarik_tunai') return 'Ambil dari Bank';
    if (isPencairanBankTx(t)) return 'Pencairan Bank';
    if (t.jenis === 'penerimaan') return 'Kas Masuk';
    return t.metode === 'bank' ? 'Belanja Bank' : 'Belanja Tunai';
  };

  return (
    <div className="space-y-6">
      {/* Header & Upload Trigger */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Impor Data Transaksi Masuk &amp; Keluar (.xlsx / .csv)
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={downloadSimpleImportTemplateWorkbook}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-300 rounded-lg hover:bg-teal-100 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Template Masuk &amp; Keluar
          </button>
          <button
            type="button"
            onClick={() => downloadImportTemplateWorkbook(accountCodes)}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Template Lengkap
          </button>
          <button
            type="button"
            onClick={handleLoadAttachedCsv}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Muat CSV Awal
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Pilih File Excel
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.xlsm,.ods,.csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileProcess(file);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) handleFileProcess(file);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`no-print border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
          isDragging
            ? 'border-teal-600 bg-teal-50/50'
            : 'border-slate-300 bg-white hover:border-slate-400'
        }`}
      >
        <FileSpreadsheet className="w-8 h-8 text-teal-700 mx-auto mb-2" />
        <p className="text-sm font-semibold text-slate-800">
          {isLoading
            ? 'Membaca file...'
            : 'Tarik & letakkan file Excel (.xlsx / .xls / .csv) di sini, atau klik untuk memilih'}
        </p>
      </div>

      {errorMsg && (
        <div className="no-print bg-red-50 border border-red-200 text-red-800 text-xs px-4 py-3 rounded-lg">
          {errorMsg}
        </div>
      )}

      {syncNotice && (
        <div className="no-print bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-3 rounded-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{syncNotice}</span>
        </div>
      )}

      {/* Loaded Workbook Viewer */}
      {workbook && activeSheet && (
        <div className="space-y-4">
          {/* Workbook metadata & detected sync bar */}
          <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="text-xs text-slate-600">
              <p className="font-semibold text-slate-900 text-sm">{workbook.fileName}</p>
              <p className="mt-0.5">
                {workbook.sheets.length} sheet ditemukan ·{' '}
                {detectedTransactions.length > 0
                  ? `${detectedTransactions.length} transaksi terdeteksi (${uniqueTransactions.length} baru, ${duplicateTransactions.length} No. BKU sama)`
                  : 'Mode pratinjau tata letak sheet'}
              </p>
              {detectedTransactions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                  {stats.cair > 0 && (
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {stats.cair} Pencairan Bank
                    </span>
                  )}
                  {stats.tarik > 0 && (
                    <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200">
                      {stats.tarik} Tarik Tunai
                    </span>
                  )}
                  {stats.belanjaTunai > 0 && (
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
                      {stats.belanjaTunai} Belanja Tunai
                    </span>
                  )}
                  {stats.belanjaBank > 0 && (
                    <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                      {stats.belanjaBank} Belanja Bank
                    </span>
                  )}
                  {stats.inventaris > 0 && (
                    <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200">
                      {stats.inventaris} Masuk Inventaris
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {detectedTransactions.length > 0 && (
                <>
                  {duplicateTransactions.length > 0 ? (
                    <>
                      <button
                        type="button"
                        disabled={uniqueTransactions.length === 0}
                        onClick={() => handleSync('unique')}
                        className="px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        Tambah Baru Saja ({uniqueTransactions.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSync('all')}
                        className="px-3.5 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                      >
                        Tambahkan Semua ({detectedTransactions.length})
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSync('all')}
                      className="px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-300 rounded-lg hover:bg-teal-100 cursor-pointer whitespace-nowrap"
                    >
                      Tambahkan ke Ledger ({detectedTransactions.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSync('replace')}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    Ganti Ledger dengan Data Ini
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Sheet Ini
              </button>
            </div>
          </div>

          {hasImportedExpenses && !hasAnyPencairan && (
            <div className="no-print bg-sky-50 border border-sky-200 rounded-xl p-4 text-xs text-sky-900 flex items-start gap-3">
              <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Belum Ada Catatan Pencairan BPOPP (Bank) — Penyesuaian Otomatis Aktif
                </p>
                <p className="mt-0.5 text-sky-800">
                  Selama belum ada baris transaksi masuk Pencairan Bank, <strong>BKU akan tercatat NIHIL</strong> dan <strong>Buku Kas Tunai otomatis menalangi belanja tunai dengan Pinjam Majelis awal bulan</strong>. Begitu Anda menambahkan Pencairan &amp; Tarik Tunai Bank, BKU otomatis memindah tanggal transaksi menjadi H+1 pengambilan bank dan Buku Kas Tunai melunasi Pinjam Majelis.
                </p>
              </div>
            </div>
          )}

          {duplicateTransactions.length > 0 && (
            <div className="no-print bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900 flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Terdeteksi {duplicateTransactions.length} Nomor BKU yang sudah ada di ledger
                </p>
                <p className="mt-0.5 text-amber-800">
                  No. BKU ganda:{' '}
                  <span className="font-mono">
                    {duplicateTransactions
                      .slice(0, 8)
                      .map((d) => d.nomorBku)
                      .join(', ')}
                    {duplicateTransactions.length > 8 ? ', ...' : ''}
                  </span>
                  . Pilih <strong>Tambah Baru Saja</strong> untuk melewati duplikat, atau{' '}
                  <strong>Ganti Ledger</strong> jika ingin menimpa seluruh data lama.
                </p>
              </div>
            </div>
          )}

          {/* Detected transactions preview strip */}
          {detectedTransactions.length > 0 && (
            <div className="no-print bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-semibold text-slate-800 mb-2">
                Pratinjau Penyesuaian Otomatis Transaksi ({detectedTransactions.length} baris):
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto">
                {detectedTransactions.map((t) => {
                  const isDup = duplicateTransactions.some((d) => d.id === t.id);
                  return (
                    <div
                      key={t.id}
                      className={`border rounded-lg p-2.5 text-xs ${
                        isDup
                          ? 'border-amber-300 bg-amber-50/70'
                          : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-slate-500">
                        <span>
                          {formatTanggalShort(t.tanggal)} · {t.nomorBku}
                          {isDup ? ' · Ganda' : ''}
                        </span>
                        <span className="font-sans text-[10px] font-medium px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                          {getBadgeText(t)}
                        </span>
                      </div>
                      <p className="font-medium text-slate-900 truncate mt-1">{t.uraian}</p>
                      <div className="flex items-center justify-between mt-1">
                        <span
                          className={`font-mono font-semibold ${
                            t.jenis === 'penerimaan'
                              ? 'text-emerald-700'
                              : t.jenis === 'tarik_tunai'
                                ? 'text-sky-700'
                                : 'text-teal-800'
                          }`}
                        >
                          {t.jenis === 'penerimaan' ? '+' : ''}
                          {formatRupiah(t.nominal, true)}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">
                          {t.kodeRekening || '-'}
                          {t.standarNasional ? ` · SNP ${t.standarNasional}/K${t.komponenKolom}` : ''}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sheet Tabs */}
          <div className="no-print flex items-center gap-1.5 overflow-x-auto pb-1">
            {workbook.sheets.map((sheet, idx) => (
              <button
                key={sheet.name}
                type="button"
                onClick={() => setActiveSheetIdx(idx)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSheetIdx === idx
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {sheet.name}
              </button>
            ))}
          </div>

          {/* Exact Sheet Grid Render (Preserves merges & alignment) */}
          <div className="sheet-paper bg-white border border-slate-300 shadow-sm print-reset p-4 sm:p-6 overflow-x-auto">
            <div className="no-print text-[11px] text-slate-400 mb-3">
              Sheet aktif: <strong className="text-slate-700">{activeSheet.name}</strong> (
              {activeSheet.totalRows} baris × {activeSheet.totalCols} kolom)
            </div>

            {activeSheet.rows.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Sheet ini kosong.
              </p>
            ) : (
              <table className="border-collapse text-[12px] text-slate-950 w-full">
                <tbody>
                  {activeSheet.rows.map((row, rIdx) => {
                    const rowHasContent = row.some(
                      (c) => !c.hidden && c.formatted.trim() !== ''
                    );
                    return (
                      <tr key={rIdx} className={rowHasContent ? '' : 'h-4'}>
                        {row.map((cell, cIdx) => {
                          if (cell.hidden) return null;
                          const hasText = cell.formatted.trim().length > 0;
                          return (
                            <td
                              key={cIdx}
                              rowSpan={cell.rowSpan}
                              colSpan={cell.colSpan}
                              style={{
                                minWidth: activeSheet.colWidths[cIdx]
                                  ? `${Math.min(activeSheet.colWidths[cIdx], 180)}px`
                                  : undefined,
                              }}
                              className={`px-2 py-1 align-middle whitespace-pre-line ${
                                hasText ? 'border border-slate-200' : 'border border-slate-100/60'
                              } ${
                                cell.align === 'right'
                                  ? 'text-right font-mono tabular-nums'
                                  : cell.align === 'center'
                                    ? 'text-center'
                                    : 'text-left'
                              } ${cell.isBold ? 'font-bold text-slate-950' : ''}`}
                            >
                              {cell.formatted}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
