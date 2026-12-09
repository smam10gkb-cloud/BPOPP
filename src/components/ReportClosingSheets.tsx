import { Printer } from 'lucide-react';
import { BpoppState, CashCountState } from '../types/bpopp';
import {
  computeBkpBankLedger,
  computeBkuLedger,
  computeRekap14Columns,
  computeTaxLedger,
  getPeriodClosingDate,
  getUnifiedPeriodHeading,
} from '../utils/bpoppCalculations';
import {
  formatTanggalIndonesia,
  formatTanggalShort,
} from '../utils/formatters';
import { SchoolLetterhead } from './SchoolLetterhead';

interface ReportClosingSheetsProps {
  mode: 'rekonsiliasi' | 'pemeriksaan' | 'register';
  state: BpoppState;
  selectedPeriod: string;
  onUpdateCashCount: (cashCount: CashCountState) => void;
  hideToolbar?: boolean;
}

const HARI_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

function getHariTanggalIndonesia(isoDate: string): string {
  if (!isoDate) return '-';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return formatTanggalIndonesia(isoDate);
  const hari = HARI_ID[d.getDay()];
  return `${hari}, ${formatTanggalIndonesia(isoDate)}`;
}

function RupiahExact({
  value,
  decimals = 2,
}: {
  value: number;
  decimals?: number;
}) {
  const isNeg = value < 0;
  const absVal = Math.abs(value);

  const finalStr =
    absVal === 0
      ? decimals === 1 && value === 0
        ? '0,0'
        : '-'
      : new Intl.NumberFormat('id-ID', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        }).format(absVal);

  return (
    <span className="inline-flex items-center justify-between min-w-[115px] gap-2 tabular-nums">
      <span>{isNeg ? '-Rp' : 'Rp'}</span>
      <span>{absVal === 0 ? '-' : finalStr}</span>
    </span>
  );
}

export function ReportClosingSheets({
  mode,
  state,
  selectedPeriod,
  onUpdateCashCount,
  hideToolbar = false,
}: ReportClosingSheetsProps) {
  const { profile, cashCount } = state;

  const namaSekolahCamel = profile.namaSekolah.replace(
    'SMA MUHAMMADIYAH',
    'SMA Muhammadiyah'
  );

  const heading = getUnifiedPeriodHeading(selectedPeriod, profile.tahunAnggaran);
  const bku = computeBkuLedger(state.transactions, selectedPeriod, true);
  const bank = computeBkpBankLedger(state.transactions, selectedPeriod);
  const tax = computeTaxLedger(state.transactions, selectedPeriod);
  const rekap = computeRekap14Columns(state, selectedPeriod);

  // Cash register sums
  const val100k = (cashCount.pecahan100k || 0) * 100_000;
  const val50k = (cashCount.pecahan50k || 0) * 50_000;
  const val20k = (cashCount.pecahan20k || 0) * 20_000;
  const val10k = (cashCount.pecahan10k || 0) * 10_000;
  const val5k = (cashCount.pecahan5k || 0) * 5_000;
  const val2k = (cashCount.pecahan2k || 0) * 2_000;
  const totalUangKertas =
    val100k + val50k + val20k + val10k + val5k + val2k;
  const totalUangTunai = totalUangKertas + (cashCount.uangLogam || 0);
  const saldoBank = bank.saldoAkhir;
  const uangMuka = cashCount.uangMuka || 0;
  const pajakBelumDisetor = tax.saldoBelumDisetor;
  const totalSaldoKasPemeriksaan =
    totalUangTunai + saldoBank + uangMuka + pajakBelumDisetor;
  const perbedaanSaldo = totalSaldoKasPemeriksaan - bku.saldoAkhir;

  const closingDateIso = getPeriodClosingDate(
    selectedPeriod,
    profile.tahunAnggaran,
    cashCount.tanggalPenutupan
  );
  const closingDateFormatted = formatTanggalIndonesia(closingDateIso);
  const closingHariTanggal = getHariTanggalIndonesia(closingDateIso);
  const closingDdmmyyyy = formatTanggalShort(closingDateIso).replace(/\//g, ' - ');

  // 11. REKONSILIASI
  if (mode === 'rekonsiliasi') {
    const sisaDana = rekap.penerimaanBpoppResmi - rekap.grandTotal;
    return (
      <div className="space-y-4">
        {!hideToolbar && (
          <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h1 className="text-lg font-bold text-slate-900">11. Cetak Rekonsiliasi</h1>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Rekonsiliasi {heading.line1} (A4)
            </button>
          </div>
        )}

        <article className="sheet-calibri bg-white border border-slate-300 shadow-sm print-reset p-8 sm:p-11 max-w-[820px] min-h-[1080px] mx-auto flex flex-col justify-start text-[12px] text-black">
          <div>
            <SchoolLetterhead profile={profile} />

            <div className="text-center my-4">
              <h3 className="text-[13px] font-bold uppercase">
                BERITA ACARA REKONSILIASI PENGGUNAAN DANA BPOPP
              </h3>
              <p className="text-[12.5px] font-bold uppercase mt-1">{heading.line1}</p>
              <p className="text-[12.5px] font-bold underline underline-offset-2 uppercase">
                {heading.line2}
              </p>
            </div>

            <div className="space-y-3 mt-4 leading-relaxed">
              <p>Pada hari ini {closingHariTanggal}, yang bertanda tangan di bawah ini:</p>

              <table className="text-[12px] ml-2">
                <tbody>
                  <tr>
                    <td className="w-24 py-0.5">Nama</td>
                    <td className="w-4">:</td>
                    <td>{profile.bendahara}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5">NIP</td>
                    <td>:</td>
                    <td>{profile.nipBendahara || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5">Jabatan</td>
                    <td>:</td>
                    <td>Bendahara BPOPP {namaSekolahCamel}</td>
                  </tr>
                </tbody>
              </table>

              <p className="text-justify">
                Berdasarkan Keputusan Gubernur Jawa Timur Nomor {profile.skGubernurRekon},
                ditugaskan mengelola Dana BPOPP Tahun Anggaran {profile.tahunAnggaran}.
                Berdasarkan hasil rekonsiliasi serta bukti-bukti yang ada, penggunaan dana
                sebagai berikut:
              </p>

              <table className="w-full border-collapse border border-black text-[11.5px] mt-3">
                <thead>
                  <tr className="font-bold text-center">
                    <th className="border border-black py-1.5 px-2">PENERIMAAN BPOPP</th>
                    <th className="border border-black py-1.5 px-2">PENGGUNAAN</th>
                    <th className="border border-black py-1.5 px-2">SISA DANA</th>
                    <th className="border border-black py-1.5 px-2">SALDO PER TRIWULAN</th>
                  </tr>
                  <tr className="text-center text-[10.5px]">
                    <th className="border border-black py-0.5 font-normal">1</th>
                    <th className="border border-black py-0.5 font-normal">2</th>
                    <th className="border border-black py-0.5 font-normal">3</th>
                    <th className="border border-black py-0.5 font-normal">4</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-black py-3 px-2 text-right">
                      <RupiahExact value={rekap.penerimaanBpoppResmi} decimals={1} />
                    </td>
                    <td className="border border-black py-3 px-2 text-right">
                      <RupiahExact value={rekap.grandTotal} decimals={1} />
                    </td>
                    <td className="border border-black py-3 px-2 text-right">
                      <RupiahExact value={sisaDana} decimals={1} />
                    </td>
                    <td className="border border-black py-3 px-2 text-right" />
                  </tr>
                </tbody>
              </table>

              <div className="pt-2">
                <p className="font-bold mb-1.5">Hasil verifikasi:</p>
                <div className="space-y-1 max-w-[540px]">
                  <div className="flex justify-between">
                    <span>1. Belanja pegawai</span>
                    <span className="tabular-nums">
                      Rp{' '}
                      {new Intl.NumberFormat('id-ID', {
                        minimumFractionDigits: 1,
                        maximumFractionDigits: 1,
                      }).format(rekap.belanjaPegawai)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>2. Belanja barang dan jasa</span>
                    <span className="tabular-nums">
                      Rp{' '}
                      {new Intl.NumberFormat('id-ID', {
                        minimumFractionDigits: 1,
                        maximumFractionDigits: 1,
                      }).format(rekap.belanjaBarangJasa)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>3. Belanja modal peralatan dan mesin</span>
                    <span className="tabular-nums">
                      Rp{' '}
                      {new Intl.NumberFormat('id-ID', {
                        minimumFractionDigits: 1,
                        maximumFractionDigits: 1,
                      }).format(rekap.belanjaModalAlat)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>4. Belanja modal aset lainnya</span>
                    <span className="tabular-nums">
                      Rp{' '}
                      {new Intl.NumberFormat('id-ID', {
                        minimumFractionDigits: 1,
                        maximumFractionDigits: 1,
                      }).format(rekap.belanjaModalLainnya)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 text-center text-[11.5px] mt-10 print-avoid-break">
              <div>
                <p className="mt-4">Kepala Sekolah</p>
                <p>{namaSekolahCamel}</p>
                <div className="h-16" />
                <p className="font-bold underline underline-offset-2">{profile.kepalaSekolah}</p>
              </div>
              <div>
                <p>
                  {profile.kota} {closingDdmmyyyy}
                </p>
                <p>Bendahara BPOPP</p>
                <p>{namaSekolahCamel}</p>
                <div className="h-16" />
                <p className="font-bold underline underline-offset-2">{profile.bendahara}</p>
              </div>
            </div>

            <div className="text-center text-[11.5px] mt-8 print-avoid-break">
              <p>Mengetahui</p>
              <p>Kepala Cabang Dinas Pendidikan</p>
              <p>
                Provinsi {profile.provinsi} Wilayah {profile.kabupaten}
              </p>
              <div className="h-16" />
              <p className="font-bold underline underline-offset-2">{profile.kepalaCabdin}</p>
              <p>NIP. {profile.nipKepalaCabdin}</p>
            </div>
          </div>
        </article>
      </div>
    );
  }

  // 12. PEMERIKSAAN
  if (mode === 'pemeriksaan') {
    return (
      <div className="space-y-4">
        {!hideToolbar && (
          <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <h1 className="text-lg font-bold text-slate-900">12. Cetak Pemeriksaan</h1>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Pemeriksaan {heading.line1} (A4)
            </button>
          </div>
        )}

        <article className="sheet-calibri bg-white border border-slate-300 shadow-sm print-reset p-8 sm:p-11 max-w-[820px] min-h-[1080px] mx-auto flex flex-col justify-start text-[12px] text-black">
          <div>
            <SchoolLetterhead profile={profile} />

            <div className="text-center my-4">
              <h3 className="text-[13.5px] font-bold underline underline-offset-4 uppercase">
                BERITA ACARA PENUTUPAN KAS
              </h3>
              <p className="text-[12px] font-bold uppercase mt-1">{heading.line1}</p>
              <p className="text-[12px] font-bold uppercase">{heading.line2}</p>
            </div>

            <div className="space-y-2.5 mt-4 leading-relaxed">
              <p>Pada hari ini {closingHariTanggal}, yang bertanda tangan di bawah ini:</p>

              <table className="text-[12px] ml-2">
                <tbody>
                  <tr>
                    <td className="w-24 py-0.5 align-top">Nama</td>
                    <td className="w-4 align-top">:</td>
                    <td>{profile.kepalaSekolah}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 align-top">NIP</td>
                    <td className="align-top">:</td>
                    <td>{profile.nipKepalaSekolah || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 align-top">Jabatan</td>
                    <td className="align-top">:</td>
                    <td>
                      Kepala {namaSekolahCamel}
                      <br />
                      Selaku Kuasa Pengguna Anggaran
                    </td>
                  </tr>
                </tbody>
              </table>

              <p>
                Sesuai Keputusan Gubernur {profile.provinsi} {profile.skGubernurBendahara},
                melakukan pemeriksaan kas pada:
              </p>

              <table className="text-[12px] ml-2">
                <tbody>
                  <tr>
                    <td className="w-24 py-0.5 align-top">Nama</td>
                    <td className="w-4 align-top">:</td>
                    <td>{profile.bendahara}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 align-top">NIP</td>
                    <td className="align-top">:</td>
                    <td>{profile.nipBendahara || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 align-top">Jabatan</td>
                    <td className="align-top">:</td>
                    <td>
                      Guru di {namaSekolahCamel}
                      <br />
                      Selaku Bendahara BPOPP
                    </td>
                  </tr>
                </tbody>
              </table>

              <p className="text-justify pt-1">
                Berdasarkan Surat Keputusan {profile.skSekolahBendahara}, ditugaskan sebagai
                Bendahara Pengeluaran Pembantu Dinas Pendidikan Provinsi {profile.provinsi},
                berdasarkan hasil pemeriksaan kas serta bukti-bukti yang berada dalam
                kepengurusan itu, kami menemukan kenyataan sebagai berikut :
              </p>

              <p className="text-[13px] pt-1">
                Jumlah yang kami hitung dihadapan Pejabat tersebut adalah :
              </p>

              <table className="w-full max-w-[660px] text-[12px] mt-3">
                <tbody>
                  <tr>
                    <td className="py-1 w-[360px]">a. Uang tunai</td>
                    <td className="w-6">:</td>
                    <td className="text-right">
                      <RupiahExact value={totalUangTunai} />
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1">b. Saldo bank</td>
                    <td>:</td>
                    <td className="text-right">
                      <RupiahExact value={saldoBank} />
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1">c. Uang muka kegiatan</td>
                    <td>:</td>
                    <td className="text-right">
                      <RupiahExact value={uangMuka} />
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1">d. Pajak belum disetor</td>
                    <td>:</td>
                    <td className="text-right border-b border-black">
                      <RupiahExact value={pajakBelumDisetor} />
                    </td>
                  </tr>
                  <tr className="font-bold">
                    <td className="py-1">e. Saldo kas</td>
                    <td>:</td>
                    <td className="text-right">
                      <RupiahExact value={totalSaldoKasPemeriksaan} />
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1 pl-3">- Saldo kas menurut BKU</td>
                    <td>:</td>
                    <td className="text-right">
                      <RupiahExact value={bku.saldoAkhir} />
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1 pl-3">- Perbedaan Antar Saldo Kas dan Saldo BKU</td>
                    <td>:</td>
                    <td className="text-right">
                      <RupiahExact value={perbedaanSaldo} />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-2 gap-8 text-center text-[11.5px] mt-14 print-avoid-break">
              <div>
                <p>Kuasa Pengguna Anggaran</p>
                <p>Kepala {namaSekolahCamel}</p>
                <div className="h-16" />
                <p className="font-bold underline underline-offset-2">{profile.kepalaSekolah}</p>
                <p>NIP .{profile.nipKepalaSekolah || '-'}</p>
              </div>
              <div>
                <p className="mt-4">Bendahara {namaSekolahCamel}</p>
                <div className="h-16" />
                <p className="font-bold underline underline-offset-2">{profile.bendahara}</p>
                <p>NIP .{profile.nipBendahara || '-'}</p>
              </div>
            </div>
          </div>
        </article>
      </div>
    );
  }

  // 13. REGISTER
  const banknotes: {
    label: string;
    denom: number;
    key: keyof Pick<
      CashCountState,
      | 'pecahan100k'
      | 'pecahan50k'
      | 'pecahan20k'
      | 'pecahan10k'
      | 'pecahan5k'
      | 'pecahan2k'
    >;
    subtotal: number;
  }[] = [
    { label: 'a. Lembar uang kertas Rp 100.000', denom: 100_000, key: 'pecahan100k', subtotal: val100k },
    { label: 'b. Lembar uang kertas Rp 50.000', denom: 50_000, key: 'pecahan50k', subtotal: val50k },
    { label: 'c. Lembar uang kertas Rp 20.000', denom: 20_000, key: 'pecahan20k', subtotal: val20k },
    { label: 'd. Lembar uang kertas Rp 10.000', denom: 10_000, key: 'pecahan10k', subtotal: val10k },
    { label: 'e. Lembar uang kertas Rp 5.000', denom: 5_000, key: 'pecahan5k', subtotal: val5k },
    { label: 'f. Lembar uang kertas Rp 2.000', denom: 2_000, key: 'pecahan2k', subtotal: val2k },
  ];

  return (
    <div className="space-y-4">
      {!hideToolbar && (
        <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <h1 className="text-lg font-bold text-slate-900">13. Cetak Register</h1>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs">
              <label className="text-slate-600">Tgl Penutupan:</label>
              <input
                type="date"
                value={cashCount.tanggalPenutupan}
                onChange={(e) =>
                  onUpdateCashCount({ ...cashCount, tanggalPenutupan: e.target.value })
                }
                className="px-2 py-1 border border-slate-300 rounded text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Register Kas {heading.line1} (A4)
            </button>
          </div>
        </div>
      )}

      <article className="sheet-calibri bg-white border border-slate-300 shadow-sm print-reset p-8 sm:p-11 max-w-[820px] min-h-[1080px] mx-auto flex flex-col justify-start text-[12px] text-black">
        <div>
          <SchoolLetterhead profile={profile} />

          <div className="text-center my-4">
            <h3 className="text-[13.5px] font-bold uppercase">REGISTER PENUTUPAN KAS</h3>
            <p className="text-[12px] font-bold uppercase mt-1">{heading.line1}</p>
            <p className="text-[12px] font-bold uppercase">{heading.line2}</p>
          </div>

          <table className="w-full max-w-[540px] text-[12px] mt-4">
            <tbody>
              <tr>
                <td className="py-0.5 w-52 align-top">Tanggal penutupan kas</td>
                <td className="w-4 align-top">:</td>
                <td className="py-0.5">{closingDateFormatted}</td>
              </tr>
              <tr>
                <td className="py-0.5 align-top">Nama penutup kas</td>
                <td className="align-top">:</td>
                <td className="py-0.5">
                  {profile.bendahara}
                  <br />
                  Bendahara BPOPP {namaSekolahCamel}
                </td>
              </tr>
              <tr>
                <td className="py-0.5 align-top">Penutupan kas sebelumnya</td>
                <td className="align-top">:</td>
                <td className="py-0.5">
                  {formatTanggalIndonesia(cashCount.penutupanSebelumnya)}
                </td>
              </tr>
              <tr>
                <td className="py-0.5">Jumlah penerimaan</td>
                <td>:</td>
                <td className="py-0.5">
                  <RupiahExact value={bku.totalPenerimaanSdIni} />
                </td>
              </tr>
              <tr>
                <td className="py-0.5">Jumlah pengeluaran</td>
                <td>:</td>
                <td className="py-0.5">
                  <RupiahExact value={bku.totalPengeluaranSdIni} />
                </td>
              </tr>
              <tr>
                <td className="py-0.5">Saldo buku</td>
                <td>:</td>
                <td className="py-0.5">
                  <RupiahExact value={bku.saldoAkhir} />
                </td>
              </tr>
              <tr>
                <td className="py-0.5">Saldo Kas</td>
                <td>:</td>
                <td className="py-0.5">
                  <RupiahExact value={totalSaldoKasPemeriksaan} />
                </td>
              </tr>
              <tr>
                <td className="py-0.5">Selisih</td>
                <td>:</td>
                <td className="py-0.5">
                  <RupiahExact value={perbedaanSaldo} />
                </td>
              </tr>
            </tbody>
          </table>

          <div className="mt-6">
            <p className="font-bold text-[12px] mb-2">TERDIRI DARI</p>
            <table className="w-full max-w-[680px] text-[12px]">
              <tbody>
                <tr>
                  <td colSpan={4} className="font-medium py-0.5">
                    1. Lembar Uang Kertas
                  </td>
                </tr>
                {banknotes.map((bn) => (
                  <tr key={bn.key}>
                    <td className="py-0.5 pl-4 w-72">{bn.label}</td>
                    <td className="py-0.5 text-right w-24">
                      <input
                        type="number"
                        min={0}
                        value={cashCount[bn.key]}
                        onChange={(e) =>
                          onUpdateCashCount({
                            ...cashCount,
                            [bn.key]: Math.max(0, Math.round(parseFloat(e.target.value) || 0)),
                          })
                        }
                        className="no-print w-16 px-1.5 py-0.5 text-right text-xs border border-slate-300 rounded tabular-nums"
                      />
                      <span className="hidden print:inline tabular-nums">
                        {cashCount[bn.key]}
                      </span>
                    </td>
                    <td className="py-0.5 pl-3 w-20">lembar</td>
                    <td className="py-0.5 w-6">:</td>
                    <td className="py-0.5 text-right">
                      <RupiahExact value={bn.subtotal} />
                    </td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={4} />
                  <td className="py-0.5 text-right border-t border-black font-semibold">
                    <RupiahExact value={totalUangKertas} />
                  </td>
                </tr>
                <tr>
                  <td className="py-1" colSpan={3}>
                    2. Uang logam
                  </td>
                  <td>:</td>
                  <td className="py-1 text-right">
                    <div className="no-print inline-flex items-center gap-1 justify-end">
                      <span className="text-xs text-slate-500">Rp</span>
                      <input
                        type="number"
                        min={0}
                        value={cashCount.uangLogam}
                        onChange={(e) =>
                          onUpdateCashCount({
                            ...cashCount,
                            uangLogam: Math.max(0, Math.round(parseFloat(e.target.value) || 0)),
                          })
                        }
                        className="w-28 px-1.5 py-0.5 text-right text-xs border border-slate-300 rounded tabular-nums"
                      />
                    </div>
                    <div className="hidden print:block">
                      <RupiahExact value={cashCount.uangLogam} />
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className="py-1" colSpan={3}>
                    3. Saldo bank
                  </td>
                  <td>:</td>
                  <td className="py-1 text-right">
                    <RupiahExact value={saldoBank} />
                  </td>
                </tr>
                <tr>
                  <td className="py-1" colSpan={3}>
                    4. Uang muka / panjar
                  </td>
                  <td>:</td>
                  <td className="py-1 text-right">
                    <div className="no-print inline-flex items-center gap-1 justify-end">
                      <span className="text-xs text-slate-500">Rp</span>
                      <input
                        type="number"
                        min={0}
                        value={cashCount.uangMuka}
                        onChange={(e) =>
                          onUpdateCashCount({
                            ...cashCount,
                            uangMuka: Math.max(0, Math.round(parseFloat(e.target.value) || 0)),
                          })
                        }
                        className="w-28 px-1.5 py-0.5 text-right text-xs border border-slate-300 rounded tabular-nums"
                      />
                    </div>
                    <div className="hidden print:block">
                      <RupiahExact value={uangMuka} />
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className="py-1" colSpan={3}>
                    5. Pajak belum disetor
                  </td>
                  <td>:</td>
                  <td className="py-1 text-right border-b border-black">
                    <RupiahExact value={pajakBelumDisetor} />
                  </td>
                </tr>
                <tr className="font-bold">
                  <td className="py-1 text-right pr-3" colSpan={4}>
                    TOTAL
                  </td>
                  <td className="py-1 text-right">
                    <RupiahExact value={totalSaldoKasPemeriksaan} />
                  </td>
                </tr>
                <tr className="font-bold">
                  <td className="py-1 text-right pr-3" colSpan={4}>
                    Perbedaan
                  </td>
                  <td className="py-1 text-right">
                    <RupiahExact value={perbedaanSaldo} />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 gap-8 text-center text-[11.5px] mt-12 print-avoid-break">
            <div>
              <p>Kuasa Pengguna Anggaran</p>
              <p>Kepala {namaSekolahCamel}</p>
              <div className="h-16" />
              <p className="font-bold underline underline-offset-2">{profile.kepalaSekolah}</p>
              <p>NIP .{profile.nipKepalaSekolah || '-'}</p>
            </div>
            <div>
              <p className="mt-4">Bendahara {namaSekolahCamel}</p>
              <div className="h-16" />
              <p className="font-bold underline underline-offset-2">{profile.bendahara}</p>
              <p>NIP .{profile.nipBendahara || '-'}</p>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
