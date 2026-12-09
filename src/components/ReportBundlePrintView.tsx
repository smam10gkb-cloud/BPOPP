import { useState } from 'react';
import { CheckSquare, Printer, Square } from 'lucide-react';
import {
  BpoppState,
  CashCountState,
  HonorMember,
  MonthlyAttendanceSheet,
  NotaAttachment,
} from '../types/bpopp';
import { getPeriodMonths, getUnifiedPeriodHeading } from '../utils/bpoppCalculations';
import { getMonthLabel } from '../utils/formatters';
import { KwitansiSheetView } from './KwitansiSheetView';
import { PrintableNotasSection } from './LampiranKwitansiView';
import { ReportAttendanceHonor } from './ReportAttendanceHonor';
import { ReportClosingSheets } from './ReportClosingSheets';
import { ReportCoverPengantar } from './ReportCoverPengantar';
import { ReportLedgerSheets } from './ReportLedgerSheets';
import { ReportRekapRealisasi } from './ReportRekapRealisasi';

interface ReportBundlePrintViewProps {
  state: BpoppState;
  selectedPeriod: string;
  selectedKwitansiId: string | null;
  notas?: NotaAttachment[];
  onSelectKwitansi: (id: string) => void;
  onOpenKwitansi: (txId: string) => void;
  onToggleTaxPaid: (txId: string) => void;
  onUpdateCashCount: (cashCount: CashCountState) => void;
  onUpdateMembers: (members: HonorMember[]) => void;
  onUpdateMonthlySheet: (monthKey: string, sheet: MonthlyAttendanceSheet) => void;
  onSyncHonorMonthToLedger: (
    year: number,
    monthStr: string,
    pttTotal: number,
    pttCount: number,
    ekstraTotal: number,
    ekstraCount: number
  ) => void;
}

const BUNDLE_SECTIONS = [
  { id: 'cover', label: '1. Cover (Kuning & Putih)' },
  { id: 'pengantar', label: '2. Surat Pengantar' },
  { id: 'rekonsiliasi', label: '3. Rekonsiliasi' },
  { id: 'register', label: '4. Register Penutupan Kas' },
  { id: 'pemeriksaan', label: '5. Berita Acara Penutupan Kas' },
  { id: 'bulanan', label: '6. BKU · Kas · Pajak · Bank (Per Bulan)' },
  { id: 'inventaris', label: '7. Inventaris' },
  { id: 'realisasi', label: '8. Daftar Realisasi' },
  { id: 'rekap', label: '9. Rekapitulasi Realisasi' },
  { id: 'kwitansi', label: '10. Kwitansi (Bukti 1–Terakhir)' },
  { id: 'hadir', label: '11. Lampiran: Daftar Hadir' },
  { id: 'honor', label: '12. Lampiran: Tanda Terima Honor' },
  { id: 'nota', label: '13. Lampiran: Nota Pembelian' },
] as const;

type BundleSectionId = (typeof BUNDLE_SECTIONS)[number]['id'];

export function ReportBundlePrintView({
  state,
  selectedPeriod,
  selectedKwitansiId,
  notas = [],
  onSelectKwitansi,
  onOpenKwitansi,
  onToggleTaxPaid,
  onUpdateCashCount,
  onUpdateMembers,
  onUpdateMonthlySheet,
  onSyncHonorMonthToLedger,
}: ReportBundlePrintViewProps) {
  const [enabledSections, setEnabledSections] = useState<BundleSectionId[]>(() =>
    BUNDLE_SECTIONS.map((s) => s.id)
  );

  const toggleSection = (id: BundleSectionId) => {
    setEnabledSections((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const activeOrder = BUNDLE_SECTIONS.filter((s) =>
    enabledSections.includes(s.id)
  ).map((s) => s.id);

  const periodMonths = getPeriodMonths(selectedPeriod);
  const heading = getUnifiedPeriodHeading(selectedPeriod, state.profile.tahunAnggaran);

  const renderMonthlyLedgers = () => (
    <div className="space-y-8 print:space-y-0">
      {periodMonths.map((mStr, mIdx) => {
        const mLabel = getMonthLabel(mStr);
        const isLastMonth = mIdx === periodMonths.length - 1;
        return (
          <div key={mStr} className="space-y-8 print:space-y-0">
            <div className="print-page-break mb-8 print:mb-0">
              <div className="no-print max-w-[1140px] mx-auto mb-2 px-1 text-xs font-semibold text-slate-600">
                Buku Kas Umum · Bulan {mLabel} {state.profile.tahunAnggaran}
              </div>
              <ReportLedgerSheets
                mode="bku"
                state={state}
                selectedPeriod={mStr}
                onOpenKwitansi={onOpenKwitansi}
                onToggleTaxPaid={onToggleTaxPaid}
                hideToolbar
              />
            </div>
            <div className="print-page-break mb-8 print:mb-0">
              <div className="no-print max-w-[1140px] mx-auto mb-2 px-1 text-xs font-semibold text-slate-600">
                Buku Pembantu Kas · Bulan {mLabel} {state.profile.tahunAnggaran}
              </div>
              <ReportLedgerSheets
                mode="kas"
                state={state}
                selectedPeriod={mStr}
                onOpenKwitansi={onOpenKwitansi}
                onToggleTaxPaid={onToggleTaxPaid}
                hideToolbar
              />
            </div>
            <div className="print-page-break mb-8 print:mb-0">
              <div className="no-print max-w-[1140px] mx-auto mb-2 px-1 text-xs font-semibold text-slate-600">
                Buku Pembantu Pajak · Bulan {mLabel} {state.profile.tahunAnggaran}
              </div>
              <ReportLedgerSheets
                mode="pajak"
                state={state}
                selectedPeriod={mStr}
                onOpenKwitansi={onOpenKwitansi}
                onToggleTaxPaid={onToggleTaxPaid}
                hideToolbar
              />
            </div>
            <div className={isLastMonth ? '' : 'print-page-break mb-8 print:mb-0'}>
              <div className="no-print max-w-[1140px] mx-auto mb-2 px-1 text-xs font-semibold text-slate-600">
                Buku Pembantu Bank · Bulan {mLabel} {state.profile.tahunAnggaran}
              </div>
              <ReportLedgerSheets
                mode="bank"
                state={state}
                selectedPeriod={mStr}
                onOpenKwitansi={onOpenKwitansi}
                onToggleTaxPaid={onToggleTaxPaid}
                hideToolbar
              />
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderSection = (id: BundleSectionId) => {
    switch (id) {
      case 'cover':
        return (
          <ReportCoverPengantar
            mode="cover"
            state={state}
            selectedPeriod={selectedPeriod}
            hideToolbar
          />
        );
      case 'pengantar':
        return (
          <ReportCoverPengantar
            mode="pengantar"
            state={state}
            selectedPeriod={selectedPeriod}
            hideToolbar
          />
        );
      case 'rekonsiliasi':
      case 'register':
      case 'pemeriksaan':
        return (
          <ReportClosingSheets
            mode={id}
            state={state}
            selectedPeriod={selectedPeriod}
            onUpdateCashCount={onUpdateCashCount}
            hideToolbar
          />
        );
      case 'bulanan':
        return renderMonthlyLedgers();
      case 'inventaris':
        return (
          <ReportLedgerSheets
            mode="inventaris"
            state={state}
            selectedPeriod={selectedPeriod}
            onOpenKwitansi={onOpenKwitansi}
            onToggleTaxPaid={onToggleTaxPaid}
            hideToolbar
          />
        );
      case 'realisasi':
      case 'rekap':
        return (
          <ReportRekapRealisasi
            mode={id}
            state={state}
            selectedPeriod={selectedPeriod}
            hideToolbar
          />
        );
      case 'kwitansi':
        return (
          <KwitansiSheetView
            transactions={state.transactions}
            profile={state.profile}
            selectedPeriod={selectedPeriod}
            selectedKwitansiId={selectedKwitansiId}
            onSelectKwitansi={onSelectKwitansi}
            hideToolbar
            forceAllKwitansi
          />
        );
      case 'hadir':
        return (
          <div className="space-y-8 print:space-y-0">
            {periodMonths.map((mStr, mIdx) => (
              <div
                key={mStr}
                className={
                  mIdx === periodMonths.length - 1
                    ? ''
                    : 'print-page-break mb-8 print:mb-0'
                }
              >
                <ReportAttendanceHonor
                  mode="hadir"
                  state={state}
                  selectedPeriod={selectedPeriod}
                  forcedMonthStr={mStr}
                  onUpdateMembers={onUpdateMembers}
                  onUpdateMonthlySheet={onUpdateMonthlySheet}
                  onSyncHonorMonthToLedger={onSyncHonorMonthToLedger}
                  hideToolbar
                />
              </div>
            ))}
          </div>
        );
      case 'honor':
        return (
          <div className="space-y-8 print:space-y-0">
            {periodMonths.map((mStr, mIdx) => (
              <div
                key={mStr}
                className={
                  mIdx === periodMonths.length - 1
                    ? ''
                    : 'print-page-break mb-8 print:mb-0'
                }
              >
                <ReportAttendanceHonor
                  mode="honor"
                  state={state}
                  selectedPeriod={selectedPeriod}
                  forcedMonthStr={mStr}
                  onUpdateMembers={onUpdateMembers}
                  onUpdateMonthlySheet={onUpdateMonthlySheet}
                  onSyncHonorMonthToLedger={onSyncHonorMonthToLedger}
                  hideToolbar
                />
              </div>
            ))}
          </div>
        );
      case 'nota':
        return (
          <PrintableNotasSection
            transactions={state.transactions}
            notas={notas}
            profile={state.profile}
            selectedPeriod={selectedPeriod}
          />
        );
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Cetak Bundel Laporan &amp; Lampiran — {heading.line1} ({heading.line2})
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setEnabledSections(
                  enabledSections.length === BUNDLE_SECTIONS.length
                    ? []
                    : BUNDLE_SECTIONS.map((s) => s.id)
                )
              }
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              {enabledSections.length === BUNDLE_SECTIONS.length
                ? 'Kosongkan Pilihan'
                : 'Pilih Semua'}
            </button>
            <button
              type="button"
              disabled={activeOrder.length === 0}
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Bundel (A4)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 pt-3 border-t border-slate-100">
          {BUNDLE_SECTIONS.map((sec) => {
            const checked = enabledSections.includes(sec.id);
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => toggleSection(sec.id)}
                className={`flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg border text-left transition-colors cursor-pointer ${
                  checked
                    ? 'bg-teal-50/70 border-teal-500 text-teal-900 font-medium'
                    : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                }`}
              >
                {checked ? (
                  <CheckSquare className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                ) : (
                  <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                <span className="truncate">{sec.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {activeOrder.length === 0 ? (
        <div className="no-print bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
          Pilih minimal satu bagian laporan di atas untuk dicetak.
        </div>
      ) : (
        <div className="space-y-8 print:space-y-0">
          {activeOrder.map((secId, idx) => {
            const isLast = idx === activeOrder.length - 1;
            return (
              <section
                key={secId}
                className={isLast ? '' : 'print-page-break mb-10 print:mb-0'}
              >
                {renderSection(secId)}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
