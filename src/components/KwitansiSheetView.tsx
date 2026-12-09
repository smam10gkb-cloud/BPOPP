import { useState } from 'react';
import { ChevronLeft, ChevronRight, Printer } from 'lucide-react';
import { BpoppTransaction, SchoolProfile } from '../types/bpopp';
import {
  isPelunasanPinjamTx,
  matchesPeriod,
  sortTransactionsChronological,
} from '../utils/bpoppCalculations';
import {
  formatAngka,
  formatTanggalIndonesia,
  formatTerbilang,
  getMonthLabel,
} from '../utils/formatters';
import { SchoolLetterhead } from './SchoolLetterhead';

interface KwitansiSheetViewProps {
  transactions: BpoppTransaction[];
  profile: SchoolProfile;
  selectedPeriod: string;
  selectedKwitansiId: string | null;
  onSelectKwitansi: (id: string) => void;
  hideToolbar?: boolean;
  forceAllKwitansi?: boolean;
}

function SingleKwitansiPaper({
  tx,
  profile,
  isLast,
}: {
  tx: BpoppTransaction;
  profile: SchoolProfile;
  isLast: boolean;
}) {
  const formattedDate = formatTanggalIndonesia(tx.tanggal);
  const terbilang = formatTerbilang(tx.nominal);

  return (
    <article
      className={`sheet-calibri bg-white border border-slate-300 shadow-sm print-reset p-8 sm:p-11 max-w-[820px] min-h-[1040px] mx-auto flex flex-col justify-start text-black ${
        !isLast ? 'print-page-break mb-8' : ''
      }`}
    >
      <div>
        <SchoolLetterhead profile={profile} />

        {/* Kotak Resmi Kwitansi */}
        <div className="border-t-2 border-b-2 border-x border-black px-5 py-4 mt-4 text-[12.5px]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-1 mb-4">
            <div className="space-y-1">
              <div className="flex">
                <span className="w-32 shrink-0">Tahun Anggaran</span>
                <span className="mr-2">:</span>
                <span className="tabular-nums">{profile.tahunAnggaran}</span>
              </div>
              <div className="flex">
                <span className="w-32 shrink-0">Kode Rekening</span>
                <span className="mr-2">:</span>
                <span className="tabular-nums">{tx.kodeRekening || '-'}</span>
              </div>
            </div>
            <div className="sm:pl-10">
              <div className="flex">
                <span className="w-24 shrink-0">Nomor BKU</span>
                <span className="mr-2">:</span>
                <span className="tabular-nums">{tx.nomorBku}</span>
              </div>
            </div>
          </div>

          <div className="text-center my-4">
            <h3 className="inline-block text-[15px] font-bold tracking-[0.25em] underline underline-offset-4 pl-[0.25em]">
              K W I T A N S I
            </h3>
          </div>

          <div className="space-y-2 text-[12.5px] mt-4">
            <div className="flex items-baseline gap-2">
              <span className="w-36 shrink-0">Terima dari</span>
              <span>:</span>
              <div className="flex-1 border-b border-black pb-0.5">
                {tx.terimaDari || profile.terimaDariDefault}
              </div>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="w-36 shrink-0">Banyak uang</span>
              <span>:</span>
              <div className="flex-1 border-b border-black pb-0.5 italic">
                {terbilang}
              </div>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="w-36 shrink-0">Untuk pembayaran</span>
              <span>:</span>
              <div className="flex-1 border-b border-black pb-0.5">{tx.uraian}</div>
            </div>
          </div>

          {/* Kotak Nominal Rupiah */}
          <div className="mt-6 mb-7">
            <div className="inline-flex items-center justify-between border-2 border-black px-3 py-1 min-w-[210px] tabular-nums text-[14px]">
              <span>Rp</span>
              <span>{formatAngka(tx.nominal, true)}</span>
            </div>
          </div>

          {/* 3 Kolom Tanda Tangan */}
          <div className="grid grid-cols-3 gap-4 text-center text-[11.5px] pt-2 print-avoid-break">
            <div className="flex flex-col justify-between min-h-[115px]">
              <div>
                <p>Setuju dibayar,</p>
                <p>Kuasa Pengguna Anggaran</p>
              </div>
              <div className="h-12" />
              <div>
                <p className="font-bold underline underline-offset-2">{profile.kepalaSekolah}</p>
              </div>
            </div>

            <div className="flex flex-col justify-between min-h-[115px]">
              <div>
                <p>Lunas dibayar tgl. {formattedDate}</p>
                <p>Bendahara Pengeluaran Pembantu</p>
              </div>
              <div className="h-12" />
              <div>
                <p className="font-bold underline underline-offset-2">{profile.bendahara}</p>
              </div>
            </div>

            <div className="flex flex-col justify-between min-h-[115px]">
              <div>
                <p>
                  {profile.kota}, {formattedDate}
                </p>
                <p>Yang menerima,</p>
              </div>
              <div className="h-12" />
              <div>
                <p className="font-bold underline underline-offset-2">{tx.penerima}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export function KwitansiSheetView({
  transactions,
  profile,
  selectedPeriod,
  selectedKwitansiId,
  onSelectKwitansi,
  hideToolbar = false,
  forceAllKwitansi = false,
}: KwitansiSheetViewProps) {
  const [showAllInPeriod, setShowAllInPeriod] = useState(false);
  const renderAll = forceAllKwitansi || showAllInPeriod;

  const expenses = sortTransactionsChronological(transactions).filter((tx) => {
    if (tx.jenis !== 'pengeluaran' || isPelunasanPinjamTx(tx)) return false;
    return matchesPeriod(tx.tanggal, selectedPeriod);
  });

  const activeIdx = Math.max(
    0,
    expenses.findIndex((t) => t.id === selectedKwitansiId)
  );
  const activeTx = expenses[activeIdx] || expenses[0];

  const handlePrev = () => {
    if (expenses.length === 0) return;
    const prevIdx = (activeIdx - 1 + expenses.length) % expenses.length;
    onSelectKwitansi(expenses[prevIdx].id);
  };

  const handleNext = () => {
    if (expenses.length === 0) return;
    const nextIdx = (activeIdx + 1) % expenses.length;
    onSelectKwitansi(expenses[nextIdx].id);
  };

  return (
    <div className="space-y-5">
      {!hideToolbar && (
        <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <h1 className="text-lg font-bold text-slate-900">10. Cetak Kwitansi</h1>

          <div className="flex flex-wrap items-center gap-2.5">
            {expenses.length > 0 && !renderAll && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Kwitansi sebelumnya"
                  className="p-2 border border-slate-300 rounded-lg bg-white hover:bg-slate-50 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <select
                  value={activeTx?.id || ''}
                  onChange={(e) => onSelectKwitansi(e.target.value)}
                  aria-label="Pilih Nomor BKU Kwitansi"
                  className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white max-w-[260px]"
                >
                  {expenses.map((tx) => (
                    <option key={tx.id} value={tx.id}>
                      BKU {tx.nomorBku} — {tx.uraian}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Kwitansi berikutnya"
                  className="p-2 border border-slate-300 rounded-lg bg-white hover:bg-slate-50 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {expenses.length > 1 && (
              <button
                type="button"
                onClick={() => setShowAllInPeriod((v) => !v)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  renderAll
                    ? 'bg-teal-50 border-teal-600 text-teal-800'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {renderAll
                  ? 'Cetak 1 Kwitansi'
                  : `Cetak Keseluruhan (${expenses.length})`}
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              disabled={expenses.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak {renderAll ? `Semua (${expenses.length})` : '1 Kwitansi'} (A4)
            </button>
          </div>
        </div>
      )}

      {expenses.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
          Belum ada transaksi pengeluaran pada periode {getMonthLabel(selectedPeriod)}.
        </div>
      ) : renderAll ? (
        <div>
          {expenses.map((tx, idx) => (
            <SingleKwitansiPaper
              key={tx.id}
              tx={tx}
              profile={profile}
              isLast={idx === expenses.length - 1}
            />
          ))}
        </div>
      ) : (
        activeTx && <SingleKwitansiPaper tx={activeTx} profile={profile} isLast />
      )}
    </div>
  );
}
