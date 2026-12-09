import { useMemo, useState } from 'react';
import {
  Copy,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  AccountCode,
  BpoppTransaction,
  JenisBelanjaId,
  KomponenKolomId,
  PaymentChannel,
  SchoolProfile,
  StandarNasionalId,
  TransactionType,
} from '../types/bpopp';
import {
  isPelunasanPinjamTx,
  isPencairanBankTx,
  isPinjamMajelisTx,
  KOMPONEN_BPOPP_COLUMNS,
  matchesPeriod,
  sortTransactionsChronological,
  STANDAR_NASIONAL_LIST,
} from '../utils/bpoppCalculations';
import {
  formatRupiah,
  formatTanggalShort,
  formatTerbilang,
  getMonthLabel,
} from '../utils/formatters';

interface TransactionsViewProps {
  transactions: BpoppTransaction[];
  accountCodes: AccountCode[];
  profile: SchoolProfile;
  selectedPeriod: string;
  externalModalOpen: boolean;
  onCloseExternalModal: () => void;
  onAddTransaction: (tx: BpoppTransaction) => void;
  onUpdateTransaction: (tx: BpoppTransaction) => void;
  onDeleteTransaction: (id: string) => void;
  onOpenKwitansi: (id: string) => void;
}

interface FormState {
  id?: string;
  tanggal: string;
  nomorBku: string;
  kodeRekening: string;
  uraian: string;
  penerima: string;
  terimaDari: string;
  jenis: TransactionType;
  metode: PaymentChannel;
  nominal: string;
  standarNasional: StandarNasionalId;
  komponenKolom: KomponenKolomId;
  jenisBelanja: JenisBelanjaId;
  isInventaris: boolean;
  namaBarang: string;
  jumlahUnit: string;
  ppn: string;
  pph21: string;
  pph22: string;
  pph23: string;
  sudahDisetor: boolean;
  ntpn: string;
  catatan: string;
}

function suggestNextBku(transactions: BpoppTransaction[]): string {
  let maxNum = 0;
  for (const tx of transactions) {
    const match = tx.nomorBku.match(/^(\d+)/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${String(maxNum + 1).padStart(3, '0')}/`;
}

function suggestNextPrefixedBku(transactions: BpoppTransaction[], prefix: string): string {
  let maxNum = 0;
  const re = new RegExp(`^${prefix}-(\\d+)`, 'i');
  for (const tx of transactions) {
    const m = tx.nomorBku.match(re);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(2, '0')}`;
}

export function TransactionsView({
  transactions,
  accountCodes,
  profile,
  selectedPeriod,
  externalModalOpen,
  onCloseExternalModal,
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
  onOpenKwitansi,
}: TransactionsViewProps) {
  const [search, setSearch] = useState('');
  const [filterJenis, setFilterJenis] = useState<'all' | TransactionType>('all');
  const [filterKode, setFilterKode] = useState<string>('all');
  const [localModalOpen, setLocalModalOpen] = useState(false);

  const defaultMonth = /^\d{2}$/.test(selectedPeriod)
    ? selectedPeriod
    : selectedPeriod === 'tw2'
      ? '04'
      : selectedPeriod === 'tw3'
        ? '07'
        : selectedPeriod === 'tw4'
          ? '10'
          : '01';

  const buildEmptyForm = (): FormState => ({
    tanggal: `${profile.tahunAnggaran}-${defaultMonth}-01`,
    nomorBku: suggestNextBku(transactions),
    kodeRekening:
      accountCodes.find((a) => !a.kode.startsWith('4.'))?.kode || '5.2.2.2.7.0.1',
    uraian: '',
    penerima: '',
    terimaDari: profile.terimaDariDefault,
    jenis: 'pengeluaran',
    metode: 'tunai',
    nominal: '',
    standarNasional: '1.3',
    komponenKolom: 7,
    jenisBelanja: 'barang_jasa',
    isInventaris: false,
    namaBarang: '',
    jumlahUnit: '1',
    ppn: '0',
    pph21: '0',
    pph22: '0',
    pph23: '0',
    sudahDisetor: true,
    ntpn: '',
    catatan: '',
  });

  const [form, setForm] = useState<FormState>(buildEmptyForm);

  const isModalOpen = localModalOpen || externalModalOpen;

  const openCreateModal = () => {
    setForm(buildEmptyForm());
    setLocalModalOpen(true);
  };

  const openEditModal = (tx: BpoppTransaction) => {
    setForm({
      id: tx.id,
      tanggal: tx.tanggal,
      nomorBku: tx.nomorBku,
      kodeRekening: tx.kodeRekening,
      uraian: tx.uraian,
      penerima: tx.penerima,
      terimaDari: tx.terimaDari || profile.terimaDariDefault,
      jenis: tx.jenis,
      metode: tx.metode,
      nominal: String(tx.nominal),
      standarNasional: tx.standarNasional || '1.3',
      komponenKolom: tx.komponenKolom || 7,
      jenisBelanja: tx.jenisBelanja || 'barang_jasa',
      isInventaris: !!tx.inventaris?.isInventaris,
      namaBarang: tx.inventaris?.namaBarang || '',
      jumlahUnit: String(tx.inventaris?.jumlahUnit || 1),
      ppn: String(tx.pajak.ppn || 0),
      pph21: String(tx.pajak.pph21 || 0),
      pph22: String(tx.pajak.pph22 || 0),
      pph23: String(tx.pajak.pph23 || 0),
      sudahDisetor: tx.pajak.sudahDisetor,
      ntpn: tx.pajak.ntpn || '',
      catatan: tx.catatan || '',
    });
    setLocalModalOpen(true);
  };

  const closeModal = () => {
    setLocalModalOpen(false);
    onCloseExternalModal();
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return sortTransactionsChronological(transactions).filter((tx) => {
      if (!matchesPeriod(tx.tanggal, selectedPeriod)) return false;
      if (filterJenis !== 'all' && tx.jenis !== filterJenis) return false;
      if (filterKode !== 'all' && tx.kodeRekening !== filterKode) return false;
      if (q) {
        const hay =
          `${tx.nomorBku} ${tx.kodeRekening} ${tx.uraian} ${tx.penerima}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, selectedPeriod, filterJenis, filterKode, search]);

  const nominalNumber = parseFloat(form.nominal) || 0;

  const handleApplyPpn11 = () => {
    if (nominalNumber <= 0) return;
    const dpp = nominalNumber / 1.11;
    setForm((prev) => ({ ...prev, ppn: String(Math.round(dpp * 0.11)) }));
  };

  const handleApplyPph22 = () => {
    if (nominalNumber <= 0) return;
    const dpp = nominalNumber / 1.11;
    setForm((prev) => ({ ...prev, pph22: String(Math.round(dpp * 0.015)) }));
  };

  const handleApplyPph23 = () => {
    if (nominalNumber <= 0) return;
    setForm((prev) => ({ ...prev, pph23: String(Math.round(nominalNumber * 0.02)) }));
  };

  const applyFlowPreset = (
    preset: 'belanja_tunai' | 'belanja_bank' | 'pencairan_bank' | 'tarik_tunai' | 'pinjam_majelis'
  ) => {
    if (preset === 'belanja_tunai') {
      setForm((p) => ({
        ...p,
        jenis: 'pengeluaran',
        metode: 'tunai',
        nomorBku: p.id ? p.nomorBku : suggestNextBku(transactions),
        kodeRekening: '5.2.2.2.7.0.1',
        terimaDari: profile.terimaDariDefault,
      }));
    } else if (preset === 'belanja_bank') {
      setForm((p) => ({
        ...p,
        jenis: 'pengeluaran',
        metode: 'bank',
        nomorBku: p.id ? p.nomorBku : suggestNextBku(transactions),
        kodeRekening: '5.2.2.2.7.0.1',
        terimaDari: profile.terimaDariDefault,
      }));
    } else if (preset === 'pencairan_bank') {
      setForm((p) => ({
        ...p,
        jenis: 'penerimaan',
        metode: 'bank',
        nomorBku: p.id ? p.nomorBku : suggestNextPrefixedBku(transactions, 'CAIR'),
        kodeRekening: '4.1.1.01',
        uraian: p.uraian || 'Pencairan Dana BPOPP Tahun ' + profile.tahunAnggaran,
        penerima: profile.bendahara,
        terimaDari: `Pemerintah Provinsi ${profile.provinsi}`,
      }));
    } else if (preset === 'tarik_tunai') {
      setForm((p) => ({
        ...p,
        jenis: 'tarik_tunai',
        metode: 'tunai',
        nomorBku: p.id ? p.nomorBku : suggestNextPrefixedBku(transactions, 'TARIK'),
        kodeRekening: '1.1.1.01',
        uraian: p.uraian || 'Pengambilan Tunai dari Bank',
        penerima: profile.bendahara,
        terimaDari: profile.namaBank,
      }));
    } else {
      setForm((p) => ({
        ...p,
        jenis: 'penerimaan',
        metode: 'tunai',
        nomorBku: p.id ? p.nomorBku : suggestNextPrefixedBku(transactions, 'PINJAM'),
        kodeRekening: '',
        uraian: p.uraian || 'Pinjam Majelis / Yayasan',
        penerima: profile.bendahara,
        terimaDari: 'Majelis / Yayasan Muhammadiyah',
      }));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numVal = parseFloat(form.nominal);
    if (!form.uraian.trim() || !Number.isFinite(numVal) || numVal <= 0) return;

    const cleanNominal = Math.round(numVal);
    const units = Math.max(1, Math.round(parseFloat(form.jumlahUnit) || 1));

    const payload: BpoppTransaction = {
      id: form.id || `tx-${Date.now()}`,
      tanggal: form.tanggal,
      nomorBku: form.nomorBku.trim() || suggestNextBku(transactions),
      kodeRekening: form.kodeRekening.trim(),
      uraian: form.uraian.trim(),
      penerima: form.penerima.trim() || '-',
      terimaDari: form.terimaDari.trim() || profile.terimaDariDefault,
      jenis: form.jenis,
      metode: form.jenis === 'tarik_tunai' ? 'tunai' : form.metode,
      nominal: cleanNominal,
      pajak: {
        ppn: form.jenis === 'pengeluaran' ? Math.round(parseFloat(form.ppn) || 0) : 0,
        pph21: form.jenis === 'pengeluaran' ? Math.round(parseFloat(form.pph21) || 0) : 0,
        pph22: form.jenis === 'pengeluaran' ? Math.round(parseFloat(form.pph22) || 0) : 0,
        pph23: form.jenis === 'pengeluaran' ? Math.round(parseFloat(form.pph23) || 0) : 0,
        sudahDisetor: form.sudahDisetor,
        ntpn: form.ntpn.trim() || undefined,
      },
      standarNasional: form.jenis === 'pengeluaran' ? form.standarNasional : undefined,
      komponenKolom: form.jenis === 'pengeluaran' ? form.komponenKolom : undefined,
      jenisBelanja: form.jenis === 'pengeluaran' ? form.jenisBelanja : undefined,
      inventaris:
        form.jenis === 'pengeluaran' && form.isInventaris
          ? {
              isInventaris: true,
              namaBarang: form.namaBarang.trim() || form.uraian.trim(),
              jumlahUnit: units,
              hargaSatuan: Math.round(cleanNominal / units),
            }
          : undefined,
      catatan: form.catatan.trim() || undefined,
    };

    if (form.id) {
      onUpdateTransaction(payload);
    } else {
      onAddTransaction(payload);
    }
    closeModal();
  };

  const handleDuplicate = (tx: BpoppTransaction) => {
    const duplicated: BpoppTransaction = {
      ...tx,
      id: `tx-${Date.now()}`,
      nomorBku: suggestNextBku(transactions),
      uraian: `${tx.uraian} (Salinan)`,
    };
    onAddTransaction(duplicated);
  };

  const jenisLabel = (tx: BpoppTransaction) => {
    if (isPinjamMajelisTx(tx)) return 'Pinjam Majelis (Kas Tunai)';
    if (isPelunasanPinjamTx(tx)) return 'Pelunasan Pinjam Majelis';
    if (isPencairanBankTx(tx)) return 'Pencairan BPOPP (Bank)';
    if (tx.jenis === 'tarik_tunai') return 'Ambil dari Bank → Kas Tunai';
    if (tx.jenis === 'penerimaan') return 'Penerimaan';
    return tx.metode === 'bank' ? 'Belanja Non-Tunai (Bank)' : 'Belanja Tunai';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-slate-600">
          Periode aktif: <span className="font-semibold text-slate-900">{getMonthLabel(selectedPeriod)}</span>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Tambah Transaksi
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari uraian, nomor BKU, kode rekening, atau nama penerima..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'pengeluaran', 'penerimaan', 'tarik_tunai'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterJenis(t)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filterJenis === t
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t === 'all'
                  ? 'Semua'
                  : t === 'pengeluaran'
                    ? 'Pengeluaran'
                    : t === 'penerimaan'
                      ? 'Penerimaan'
                      : 'Tarik Tunai'}
              </button>
            ))}
          </div>

          <select
            value={filterKode}
            onChange={(e) => setFilterKode(e.target.value)}
            aria-label="Filter Kode Rekening"
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="all">Semua Kode Rekening</option>
            {accountCodes.map((acc) => (
              <option key={acc.kode} value={acc.kode}>
                {acc.kode} — {acc.uraian}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">Tanggal</th>
                <th className="py-3 px-4 whitespace-nowrap">No. BKU</th>
                <th className="py-3 px-4 whitespace-nowrap">Kode Rekening</th>
                <th className="py-3 px-4">Uraian &amp; Klasifikasi</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Nominal</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Pajak</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Tidak ada transaksi yang sesuai filter pada periode ini.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const totalTax =
                    (tx.pajak.ppn || 0) +
                    (tx.pajak.pph21 || 0) +
                    (tx.pajak.pph22 || 0) +
                    (tx.pajak.pph23 || 0);
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {formatTanggalShort(tx.tanggal)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {tx.nomorBku}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {tx.kodeRekening || '-'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{tx.uraian}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {jenisLabel(tx)} · Penerima: {tx.penerima}
                          {tx.standarNasional ? ` · SNP ${tx.standarNasional} / Kol ${tx.komponenKolom || '-'}` : ''}
                          {tx.inventaris?.isInventaris ? ' · Inventaris' : ''}
                        </div>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                          tx.jenis === 'penerimaan'
                            ? 'text-emerald-700'
                            : tx.jenis === 'tarik_tunai'
                              ? 'text-teal-700'
                              : 'text-slate-900'
                        }`}
                      >
                        {tx.jenis === 'penerimaan' ? '+' : ''}
                        {formatRupiah(tx.nominal, true)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                        {totalTax > 0 ? (
                          <div>
                            <div className="text-slate-800 font-medium">
                              {formatRupiah(totalTax, false)}
                            </div>
                            <div
                              className={
                                tx.pajak.sudahDisetor ? 'text-emerald-700' : 'text-amber-700'
                              }
                            >
                              {tx.pajak.sudahDisetor ? 'Disetor' : 'Belum setor'}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {tx.jenis === 'pengeluaran' && (
                            <button
                              type="button"
                              onClick={() => onOpenKwitansi(tx.id)}
                              title="Lihat & Cetak Kwitansi"
                              className="p-1.5 text-teal-700 hover:bg-teal-50 rounded-md transition-colors cursor-pointer"
                            >
                              <ReceiptText className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(tx)}
                            title="Edit Transaksi"
                            className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(tx)}
                            title="Duplikasi Transaksi"
                            className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(tx.id)}
                            title="Hapus Transaksi"
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Transaction Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl shadow-xl my-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                {form.id ? 'Edit Transaksi BPOPP' : 'Catat Transaksi BPOPP Baru'}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[84vh] overflow-y-auto">
              <div>
                <span className="block text-[11px] font-semibold text-slate-500 mb-1.5">
                  Pilih Cepat Alur Pencatatan BPOPP:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'belanja_tunai', label: 'Belanja Tunai' },
                      { id: 'belanja_bank', label: 'Belanja Bank (Non-Tunai)' },
                      { id: 'pencairan_bank', label: 'Pencairan Dana BPOPP (Bank)' },
                      { id: 'tarik_tunai', label: 'Ambil dari Bank (Tarik Tunai)' },
                      { id: 'pinjam_majelis', label: 'Pinjam Majelis (Tunai)' },
                    ] as const
                  ).map((p) => {
                    const isActive =
                      (p.id === 'belanja_tunai' && form.jenis === 'pengeluaran' && form.metode === 'tunai') ||
                      (p.id === 'belanja_bank' && form.jenis === 'pengeluaran' && form.metode === 'bank') ||
                      (p.id === 'pencairan_bank' &&
                        form.jenis === 'penerimaan' &&
                        form.metode === 'bank') ||
                      (p.id === 'tarik_tunai' && form.jenis === 'tarik_tunai') ||
                      (p.id === 'pinjam_majelis' &&
                        form.jenis === 'penerimaan' &&
                        form.metode === 'tunai');
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyFlowPreset(p.id)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  {form.jenis === 'penerimaan' && form.metode === 'bank'
                    ? 'Pencairan Bank membuka siklus BKU & mengisi saldo Buku Pembantu Bank.'
                    : form.jenis === 'tarik_tunai'
                      ? 'Mengambil tunai dari Bank memindahkan dana ke Kas Tunai, memicu pelunasan Pinjam Majelis, dan menetapkan tanggal H+1 pada BKU.'
                      : form.jenis === 'penerimaan' && form.metode === 'tunai'
                        ? 'Pinjam Majelis dicatat khusus di Buku Kas Tunai untuk menalangi belanja tunai sebelum pencairan.'
                        : form.metode === 'bank'
                          ? 'Belanja Non-Tunai langsung memotong saldo Bank & BKU (tidak masuk Buku Kas Tunai).'
                          : 'Belanja Tunai tercatat sesuai tanggal di Buku Kas Tunai (ditalangi Pinjam Majelis bila belum cair) & menyesuaikan tanggal H+1 Bank di BKU.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Jenis Transaksi
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                    {(['pengeluaran', 'penerimaan', 'tarik_tunai'] as const).map((j) => (
                      <button
                        key={j}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            jenis: j,
                            kodeRekening:
                              j === 'penerimaan'
                                ? '4.1.1.01'
                                : j === 'tarik_tunai'
                                  ? '1.1.1.01'
                                  : prev.kodeRekening === '4.1.1.01' ||
                                      prev.kodeRekening === '1.1.1.01'
                                    ? '5.2.2.2.7.0.1'
                                    : prev.kodeRekening,
                            penerima:
                              j === 'tarik_tunai' ? profile.bendahara : prev.penerima,
                          }))
                        }
                        className={`py-1.5 px-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                          form.jenis === j
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600'
                        }`}
                      >
                        {j === 'pengeluaran'
                          ? 'Belanja'
                          : j === 'penerimaan'
                            ? 'Penerimaan'
                            : 'Tarik Tunai'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Saluran Kas / Bank
                  </label>
                  {form.jenis === 'tarik_tunai' ? (
                    <div className="px-3 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg">
                      Bank Keluar (−) &amp; Kas Tunai Masuk (+)
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                      {(['tunai', 'bank'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setForm((prev) => ({ ...prev, metode: m }))}
                          className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                            form.metode === m
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600'
                          }`}
                        >
                          {m === 'tunai' ? 'Kas Tunai' : 'Transfer Bank'}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={form.tanggal}
                    onChange={(e) => setForm((prev) => ({ ...prev, tanggal: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nomor Bukti / BKU
                  </label>
                  <input
                    type="text"
                    required
                    value={form.nomorBku}
                    onChange={(e) => setForm((prev) => ({ ...prev, nomorBku: e.target.value }))}
                    placeholder="Contoh: 024/ atau PINJAM-03"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kode Rekening
                  </label>
                  <select
                    value={form.kodeRekening}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, kodeRekening: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  >
                    <option value="">(Kosong)</option>
                    {accountCodes.map((acc) => (
                      <option key={acc.kode} value={acc.kode}>
                        {acc.kode} — {acc.uraian}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Untuk Pembayaran / Uraian Transaksi
                </label>
                <input
                  type="text"
                  required
                  value={form.uraian}
                  onChange={(e) => setForm((prev) => ({ ...prev, uraian: e.target.value }))}
                  placeholder="Contoh: Cetak banner sekolah bulan Maret 2026"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Yang Menerima / Rekanan
                  </label>
                  <input
                    type="text"
                    required
                    value={form.penerima}
                    onChange={(e) => setForm((prev) => ({ ...prev, penerima: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Terima Dari (Pada Kwitansi)
                  </label>
                  <input
                    type="text"
                    value={form.terimaDari}
                    onChange={(e) => setForm((prev) => ({ ...prev, terimaDari: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nominal (Rp)
                </label>
                <input
                  type="number"
                  min={1}
                  step="1"
                  required
                  value={form.nominal}
                  onChange={(e) => setForm((prev) => ({ ...prev, nominal: e.target.value }))}
                  className="w-full px-3 py-2 text-base font-mono font-semibold border border-slate-300 rounded-lg"
                />
                {nominalNumber > 0 && (
                  <p className="text-xs text-teal-800 mt-1 italic">
                    Terbilang: <strong>{formatTerbilang(nominalNumber)}</strong>
                  </p>
                )}
              </div>

              {form.jenis === 'pengeluaran' && (
                <>
                  {/* Klasifikasi Rekap 14 Kolom, Realisasi & Inventaris */}
                  <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 space-y-3">
                    <span className="block text-xs font-semibold text-slate-800">
                      Klasifikasi Otomatis ke Sheet Rekap, Realisasi &amp; Inventaris
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          8 Standar Nasional (Rekap)
                        </label>
                        <select
                          value={form.standarNasional}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              standarNasional: e.target.value as StandarNasionalId,
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                        >
                          {STANDAR_NASIONAL_LIST.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.id.replace('.', ',')} {s.nama}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          Kolom Penggunaan (3–14)
                        </label>
                        <select
                          value={form.komponenKolom}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              komponenKolom: parseInt(e.target.value, 10) as KomponenKolomId,
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                        >
                          {KOMPONEN_BPOPP_COLUMNS.map((c) => (
                            <option key={c.id} value={c.id}>
                              Kol {c.id}: {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          Jenis Belanja (Realisasi)
                        </label>
                        <select
                          value={form.jenisBelanja}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              jenisBelanja: e.target.value as JenisBelanjaId,
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                        >
                          <option value="barang_jasa">Belanja Barang &amp; Jasa</option>
                          <option value="pegawai">Belanja Pegawai (Honor/GTT/PTT)</option>
                          <option value="modal_alat">Belanja Modal Alat &amp; Mesin</option>
                          <option value="modal_lainnya">Belanja Modal Lainnya</option>
                        </select>
                      </div>
                    </div>

                    <div className="pt-1 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={form.isInventaris}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, isInventaris: e.target.checked }))
                          }
                          className="rounded border-slate-300 text-teal-700"
                        />
                        Catat ke Sheet Inventaris Barang
                      </label>
                      {form.isInventaris && (
                        <div className="flex flex-1 gap-2">
                          <input
                            type="text"
                            value={form.namaBarang}
                            onChange={(e) =>
                              setForm((p) => ({ ...p, namaBarang: e.target.value }))
                            }
                            placeholder="Nama Buku / Barang"
                            className="flex-1 px-2.5 py-1 text-xs bg-white border border-slate-300 rounded"
                          />
                          <input
                            type="number"
                            min={1}
                            value={form.jumlahUnit}
                            onChange={(e) =>
                              setForm((p) => ({ ...p, jumlahUnit: e.target.value }))
                            }
                            placeholder="Unit"
                            className="w-20 px-2.5 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Pajak */}
                  <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800">
                        Komponen Pajak (Otomatis ke Sheet Buku Pajak)
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={handleApplyPpn11}
                          className="px-2 py-1 text-[11px] font-medium bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
                        >
                          PPn 11%
                        </button>
                        <button
                          type="button"
                          onClick={handleApplyPph22}
                          className="px-2 py-1 text-[11px] font-medium bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
                        >
                          PPh 22 (1,5%)
                        </button>
                        <button
                          type="button"
                          onClick={handleApplyPph23}
                          className="px-2 py-1 text-[11px] font-medium bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
                        >
                          PPh 23 (2%)
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">PPn (Rp)</label>
                        <input
                          type="number"
                          min={0}
                          value={form.ppn}
                          onChange={(e) => setForm((p) => ({ ...p, ppn: e.target.value }))}
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          PPh 21 (Rp)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={form.pph21}
                          onChange={(e) => setForm((p) => ({ ...p, pph21: e.target.value }))}
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          PPh 22 (Rp)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={form.pph22}
                          onChange={(e) => setForm((p) => ({ ...p, pph22: e.target.value }))}
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          PPh 23 (Rp)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={form.pph23}
                          onChange={(e) => setForm((p) => ({ ...p, pph23: e.target.value }))}
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.sudahDisetor}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, sudahDisetor: e.target.checked }))
                          }
                          className="rounded border-slate-300 text-teal-700"
                        />
                        Pajak sudah disetor
                      </label>
                      <input
                        type="text"
                        value={form.ntpn}
                        onChange={(e) => setForm((p) => ({ ...p, ntpn: e.target.value }))}
                        placeholder="Nomor NTPN (opsional)"
                        className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded w-full sm:w-48"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  {form.id ? 'Simpan Perubahan' : 'Simpan Transaksi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
