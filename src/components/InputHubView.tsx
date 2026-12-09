import { useEffect, useState } from 'react';
import {
  Coins,
  FileSpreadsheet,
  ListOrdered,
} from 'lucide-react';
import {
  AccountCode,
  BpoppState,
  BpoppTransaction,
  CashCountState,
  ImportedWorkbook,
} from '../types/bpopp';
import { formatRupiah } from '../utils/formatters';
import { ExcelWorkbookView } from './ExcelWorkbookView';
import { TransactionsView } from './TransactionsView';

export type InputSubTab = 'transaksi' | 'excel' | 'register_kas';

interface InputHubViewProps {
  state: BpoppState;
  selectedPeriod: string;
  initialSubTab?: InputSubTab;
  externalModalOpen: boolean;
  importedWorkbook: ImportedWorkbook | null;
  onCloseExternalModal: () => void;
  onAddTransaction: (tx: BpoppTransaction) => void;
  onUpdateTransaction: (tx: BpoppTransaction) => void;
  onDeleteTransaction: (id: string) => void;
  onOpenKwitansi: (id: string) => void;
  onWorkbookLoaded: (wb: ImportedWorkbook) => void;
  onImportTransactions: (txs: BpoppTransaction[], replaceAll: boolean) => void;
  onUpdateCashCount: (cashCount: CashCountState) => void;
  accountCodes: AccountCode[];
}

export function InputHubView({
  state,
  selectedPeriod,
  initialSubTab = 'transaksi',
  externalModalOpen,
  importedWorkbook,
  onCloseExternalModal,
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
  onOpenKwitansi,
  onWorkbookLoaded,
  onImportTransactions,
  onUpdateCashCount,
  accountCodes,
}: InputHubViewProps) {
  const [subTab, setSubTab] = useState<InputSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (externalModalOpen) {
      setSubTab('transaksi');
    }
  }, [externalModalOpen]);

  const cc = state.cashCount;
  const totalPecahan =
    (cc.pecahan100k || 0) * 100_000 +
    (cc.pecahan50k || 0) * 50_000 +
    (cc.pecahan20k || 0) * 20_000 +
    (cc.pecahan10k || 0) * 10_000 +
    (cc.pecahan5k || 0) * 5_000 +
    (cc.pecahan2k || 0) * 2_000 +
    (cc.uangLogam || 0);

  const updateCashField = (field: keyof CashCountState, val: string) => {
    if (field === 'tanggalPenutupan' || field === 'penutupanSebelumnya') {
      onUpdateCashCount({ ...cc, [field]: val });
      return;
    }
    const clean = Math.max(0, Math.round(parseFloat(val) || 0));
    onUpdateCashCount({ ...cc, [field]: clean });
  };

  return (
    <div className="space-y-5">
      {/* Unified Input Header & Sub-tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-slate-900">
          Pusat Input Data &amp; Pembukuan
        </h1>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('transaksi')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
              subTab === 'transaksi'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <ListOrdered className="w-3.5 h-3.5" />
            Transaksi Masuk &amp; Keluar
          </button>
          <button
            type="button"
            onClick={() => setSubTab('excel')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
              subTab === 'excel'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Impor Excel (.xlsx / .csv)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('register_kas')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
              subTab === 'register_kas'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            Pecahan Register Kas
          </button>
        </div>
      </div>

      {subTab === 'transaksi' && (
        <TransactionsView
          transactions={state.transactions}
          accountCodes={accountCodes}
          profile={state.profile}
          selectedPeriod={selectedPeriod}
          externalModalOpen={externalModalOpen}
          onCloseExternalModal={onCloseExternalModal}
          onAddTransaction={onAddTransaction}
          onUpdateTransaction={onUpdateTransaction}
          onDeleteTransaction={onDeleteTransaction}
          onOpenKwitansi={onOpenKwitansi}
        />
      )}

      {subTab === 'excel' && (
        <ExcelWorkbookView
          workbook={importedWorkbook}
          existingTransactions={state.transactions}
          accountCodes={accountCodes}
          onWorkbookLoaded={onWorkbookLoaded}
          onImportTransactions={onImportTransactions}
        />
      )}

      {subTab === 'register_kas' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-3xl">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Input Pecahan Fisik Kas (Register Penutupan Kas)
            </h2>
            <span className="text-sm font-mono font-bold text-teal-800">
              Total Tunai: {formatRupiah(totalPecahan, false)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {[
              { key: 'pecahan100k' as const, label: 'Lembar Rp 100.000', mult: 100_000 },
              { key: 'pecahan50k' as const, label: 'Lembar Rp 50.000', mult: 50_000 },
              { key: 'pecahan20k' as const, label: 'Lembar Rp 20.000', mult: 20_000 },
              { key: 'pecahan10k' as const, label: 'Lembar Rp 10.000', mult: 10_000 },
              { key: 'pecahan5k' as const, label: 'Lembar Rp 5.000', mult: 5_000 },
              { key: 'pecahan2k' as const, label: 'Lembar Rp 2.000', mult: 2_000 },
            ].map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-3 border border-slate-200 rounded-lg px-3.5 py-2.5 bg-slate-50/50"
              >
                <span className="font-medium text-slate-700">{item.label}</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    value={cc[item.key]}
                    onChange={(e) => updateCashField(item.key, e.target.value)}
                    className="w-20 px-2 py-1 text-right font-mono bg-white border border-slate-300 rounded"
                  />
                  <span className="w-24 text-right font-mono text-slate-600">
                    {formatRupiah((cc[item.key] || 0) * item.mult, false)}
                  </span>
                </div>
              </div>
            ))}

            <div className="flex items-center justify-between gap-3 border border-slate-200 rounded-lg px-3.5 py-2.5 bg-slate-50/50">
              <span className="font-medium text-slate-700">Uang Logam / Koin (Rp)</span>
              <input
                type="number"
                min={0}
                value={cc.uangLogam}
                onChange={(e) => updateCashField('uangLogam', e.target.value)}
                className="w-32 px-2 py-1 text-right font-mono bg-white border border-slate-300 rounded"
              />
            </div>

            <div className="flex items-center justify-between gap-3 border border-slate-200 rounded-lg px-3.5 py-2.5 bg-slate-50/50">
              <span className="font-medium text-slate-700">Uang Muka / Bon (Rp)</span>
              <input
                type="number"
                min={0}
                value={cc.uangMuka}
                onChange={(e) => updateCashField('uangMuka', e.target.value)}
                className="w-32 px-2 py-1 text-right font-mono bg-white border border-slate-300 rounded"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
