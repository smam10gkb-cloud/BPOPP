import { Printer } from 'lucide-react';
import { BpoppState, KomponenKolomId } from '../types/bpopp';
import {
  computeBkuLedger,
  computeRekap14Columns,
  getUnifiedPeriodHeading,
  KOMPONEN_BPOPP_COLUMNS,
} from '../utils/bpoppCalculations';
import { formatAngka } from '../utils/formatters';

interface ReportRekapRealisasiProps {
  mode: 'rekap' | 'realisasi';
  state: BpoppState;
  selectedPeriod: string;
  hideToolbar?: boolean;
}

function RupiahInline({ value }: { value: number }) {
  if (value === 0) {
    return (
      <div className="flex items-center justify-between gap-2 tabular-nums">
        <span>Rp</span>
        <span>-</span>
      </div>
    );
  }
  const absFormatted = formatAngka(Math.abs(value), true);
  return (
    <div className="flex items-center justify-between gap-2 tabular-nums">
      <span>{value < 0 ? '-Rp' : 'Rp'}</span>
      <span>{absFormatted}</span>
    </div>
  );
}

export function ReportRekapRealisasi({
  mode,
  state,
  selectedPeriod,
  hideToolbar = false,
}: ReportRekapRealisasiProps) {
  const { profile } = state;
  const rekap = computeRekap14Columns(state, selectedPeriod);
  const bkuOfficial = computeBkuLedger(state.transactions, selectedPeriod, true);
  const heading = getUnifiedPeriodHeading(selectedPeriod, profile.tahunAnggaran);
  const namaSekolahCamel = profile.namaSekolah.replace(
    'SMA MUHAMMADIYAH',
    'SMA Muhammadiyah'
  );

  const saldoPeriodeSebelumnya =
    bkuOfficial.totalPenerimaanSdLalu - bkuOfficial.totalPengeluaranSdLalu;
  const totalDanaPeriodeIni = rekap.penerimaanBpoppResmi;
  const saldoPeriodeIni =
    saldoPeriodeSebelumnya + totalDanaPeriodeIni - rekap.grandTotal;

  // 8. REKAP (14 Columns)
  if (mode === 'rekap') {
    const colIds: KomponenKolomId[] = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

    return (
      <div className="space-y-4">
        {!hideToolbar && (
          <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h1 className="text-lg font-bold text-slate-900">8. Cetak Rekap</h1>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Rekap 14 Kolom {heading.line1} (A4)
            </button>
          </div>
        )}

        <article className="sheet-calibri page-landscape bg-white border border-slate-300 shadow-sm print-reset p-6 sm:p-8 max-w-[1200px] mx-auto text-black">
          <div className="text-center mb-3">
            <h3 className="text-[13px] font-bold uppercase">
              REKAPITULASI REALISASI PENGGUNAAN BIAYA PENUNJANG OPERASIONAL
            </h3>
            <p className="text-[12px] font-bold uppercase mt-0.5">{heading.line1}</p>
            <p className="text-[12px] font-bold uppercase">{heading.line2}</p>
          </div>

          <div className="text-[10.5px] leading-snug mb-2">
            <div className="flex">
              <span className="w-24 shrink-0">LEMBAGA</span>
              <span>: {profile.namaSekolah}</span>
            </div>
            <div className="flex">
              <span className="w-24 shrink-0">ALAMAT</span>
              <span>: {profile.alamat.split(',')[0]}</span>
            </div>
            <div className="flex">
              <span className="w-24 shrink-0">KAB/KOTA</span>
              <span>: {profile.kabupaten.toUpperCase()}</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-black text-[9.5px]">
              <thead>
                <tr className="bg-slate-100 font-bold text-center">
                  <th className="border border-black py-1 px-1 w-7">No</th>
                  <th className="border border-black py-1 px-1.5 min-w-[130px]">Sekolah</th>
                  {KOMPONEN_BPOPP_COLUMNS.map((c) => (
                    <th
                      key={c.id}
                      className="border border-black py-1 px-1 align-middle leading-tight min-w-[54px]"
                    >
                      {c.label}
                    </th>
                  ))}
                </tr>
                <tr className="text-center text-[9px]">
                  <th className="border border-black py-0.5 font-normal">1</th>
                  <th className="border border-black py-0.5 font-normal">2</th>
                  {colIds.map((id) => (
                    <th key={id} className="border border-black py-0.5 font-normal">
                      {id}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rekap.rows.map((r) => (
                  <tr key={r.standar}>
                    <td className="border border-black py-1 px-1 text-center tabular-nums">
                      {r.standar.replace('.', ',')}
                    </td>
                    <td className="border border-black py-1 px-1.5 leading-tight">
                      {r.namaStandar}
                    </td>
                    {colIds.map((colId) => {
                      const v = r.cols[colId];
                      return (
                        <td
                          key={colId}
                          className="border border-black py-1 px-1 text-right tabular-nums whitespace-nowrap"
                        >
                          {v > 0 ? formatAngka(v, false) : '-'}
                        </td>
                      );
                    })}
                  </tr>
                ))}

                <tr className="font-bold">
                  <td className="border border-black py-1 px-1" />
                  <td className="border border-black py-1 px-1.5 text-center">TOTAL</td>
                  {colIds.map((colId) => {
                    const v = rekap.colTotals[colId];
                    return (
                      <td
                        key={colId}
                        className="border border-black py-1 px-1 text-right tabular-nums whitespace-nowrap"
                      >
                        {v > 0 ? formatAngka(v, false) : '-'}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>

          <div className="mt-4 max-w-[360px] text-[10.5px] space-y-1">
            <div className="flex justify-between gap-4">
              <span>Saldo Periode Sebelumnya :</span>
              <span className="tabular-nums">
                {formatAngka(saldoPeriodeSebelumnya, true)}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span>Total Dana Periode Ini :</span>
              <span className="tabular-nums">
                {formatAngka(totalDanaPeriodeIni, true)}
              </span>
            </div>
            <div className="flex justify-between gap-4 font-semibold">
              <span>Saldo Periode Ini :</span>
              <span className="tabular-nums">
                {formatAngka(saldoPeriodeIni, true)}
              </span>
            </div>
          </div>

          {/* 3 Kolom Tanda Tangan */}
          <div className="grid grid-cols-3 gap-6 text-[10.5px] mt-5 print-avoid-break">
            <div>
              <p>Mengetahui,</p>
              <p>Kepala Cabang Dinas Pendidikan</p>
              <p>
                Provinsi {profile.provinsi} Wilayah {profile.kabupaten}
              </p>
              <div className="h-14" />
              <p className="font-bold underline underline-offset-2">{profile.kepalaCabdin}</p>
              <p>NIP. {profile.nipKepalaCabdin}</p>
            </div>

            <div>
              <p>Menyetujui,</p>
              <p>Kepala {namaSekolahCamel}</p>
              <div className="h-14" />
              <p className="font-bold underline underline-offset-2">{profile.kepalaSekolah}</p>
              <p>NIP {profile.nipKepalaSekolah || '-'}</p>
            </div>

            <div className="pl-6">
              <p className="mt-4">Pemegang Kas Sekolah</p>
              <div className="h-14" />
              <p className="font-bold underline underline-offset-2">{profile.bendahara}</p>
              <p>NIP {profile.nipBendahara || '-'}</p>
            </div>
          </div>
        </article>
      </div>
    );
  }

  // 9. REALISASI
  const sisaTu = rekap.penerimaanBpoppResmi - rekap.grandTotal;
  const blankRows = Array.from({ length: 10 });

  return (
    <div className="space-y-4">
      {!hideToolbar && (
        <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h1 className="text-lg font-bold text-slate-900">9. Cetak Realisasi</h1>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak Realisasi {heading.line1} (A4)
          </button>
        </div>
      )}

      <article className="sheet-calibri page-landscape bg-white border border-slate-300 shadow-sm print-reset p-7 sm:p-9 max-w-[1140px] mx-auto text-black">
        <div className="text-center mb-6">
          <h3 className="text-[13.5px] font-bold uppercase">
            DAFTAR REALISASI PERTANGGUNGJAWABAN BPOPP SATDIKMEN NEGERI
          </h3>
          <p className="text-[13px] font-bold uppercase mt-1">
            DINAS PENDIDIKAN PROVINSI {profile.provinsi.toUpperCase()}
          </p>
          <p className="text-[12px] font-bold uppercase mt-1">{heading.line1}</p>
          <p className="text-[12px] font-bold uppercase">{heading.line2}</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-black text-[10.5px]">
            <thead>
              <tr className="font-bold text-center">
                <th rowSpan={3} className="border border-black py-1.5 px-2 w-8">
                  NO
                </th>
                <th rowSpan={3} className="border border-black py-1.5 px-3 min-w-[200px]">
                  LEMBAGA
                </th>
                <th colSpan={7} className="border border-black py-1 px-2">
                  Realisasi {heading.line1}
                </th>
              </tr>
              <tr className="font-bold text-center">
                <th rowSpan={2} className="border border-black py-1 px-2 w-28">
                  Penerimaan
                </th>
                <th colSpan={5} className="border border-black py-1 px-2">
                  SPJ TU
                </th>
                <th rowSpan={2} className="border border-black py-1 px-2 w-32">
                  SISA TU
                </th>
              </tr>
              <tr className="font-bold text-center text-[9.5px] leading-tight">
                <th className="border border-black py-1 px-1.5 w-28">BELANJA PEGAWAI</th>
                <th className="border border-black py-1 px-1.5 w-32">
                  BELANJA BARANG DAN JASA
                </th>
                <th className="border border-black py-1 px-1.5 w-28">
                  BELANJA MODAL ALAT DAN MESIN
                </th>
                <th className="border border-black py-1 px-1.5 w-28">
                  BELANJA MODAL LAINNYA
                </th>
                <th className="border border-black py-1 px-1.5 w-32">TOTAL</th>
              </tr>
              <tr className="text-center text-[10px]">
                <th className="border border-black py-0.5 font-normal">1</th>
                <th className="border border-black py-0.5 font-normal">2</th>
                <th className="border border-black py-0.5 font-normal">6</th>
                <th className="border border-black py-0.5 font-normal">7</th>
                <th className="border border-black py-0.5 font-normal">8</th>
                <th className="border border-black py-0.5 font-normal">9</th>
                <th className="border border-black py-0.5 font-normal">10</th>
                <th className="border border-black py-0.5 font-normal">11</th>
                <th className="border border-black py-0.5 font-normal">12</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-black py-1.5 px-2 text-center tabular-nums">1</td>
                <td className="border border-black py-1.5 px-3">{profile.namaSekolah}</td>
                <td className="border border-black py-1.5 px-2">
                  <RupiahInline value={rekap.penerimaanBpoppResmi} />
                </td>
                <td className="border border-black py-1.5 px-2">
                  <RupiahInline value={rekap.belanjaPegawai} />
                </td>
                <td className="border border-black py-1.5 px-2">
                  <RupiahInline value={rekap.belanjaBarangJasa} />
                </td>
                <td className="border border-black py-1.5 px-2">
                  <RupiahInline value={rekap.belanjaModalAlat} />
                </td>
                <td className="border border-black py-1.5 px-2">
                  <RupiahInline value={rekap.belanjaModalLainnya} />
                </td>
                <td className="border border-black py-1.5 px-2">
                  <RupiahInline value={rekap.grandTotal} />
                </td>
                <td className="border border-black py-1.5 px-2">
                  <RupiahInline value={sisaTu} />
                </td>
              </tr>

              {blankRows.map((_, idx) => (
                <tr key={`real-${idx}`}>
                  <td className="border border-black py-1 px-2 text-center tabular-nums">
                    {idx + 2}
                  </td>
                  <td className="border border-black py-1 px-3" />
                  <td className="border border-black py-1 px-2" />
                  <td className="border border-black py-1 px-2" />
                  <td className="border border-black py-1 px-2" />
                  <td className="border border-black py-1 px-2" />
                  <td className="border border-black py-1 px-2" />
                  <td className="border border-black py-1 px-2" />
                  <td className="border border-black py-1 px-2" />
                </tr>
              ))}

              <tr className="font-bold">
                <td className="border border-black py-1.5 px-2" />
                <td className="border border-black py-1.5 px-3 text-center">JUMLAH</td>
                <td className="border border-black py-1.5 px-2">
                  <RupiahInline value={rekap.penerimaanBpoppResmi} />
                </td>
                <td className="border border-black py-1.5 px-2">
                  <RupiahInline value={rekap.belanjaPegawai} />
                </td>
                <td className="border border-black py-1.5 px-2">
                  <RupiahInline value={rekap.belanjaBarangJasa} />
                </td>
                <td className="border border-black py-1.5 px-2">
                  <RupiahInline value={rekap.belanjaModalAlat} />
                </td>
                <td className="border border-black py-1.5 px-2">
                  <RupiahInline value={rekap.belanjaModalLainnya} />
                </td>
                <td className="border border-black py-1.5 px-2">
                  <RupiahInline value={rekap.grandTotal} />
                </td>
                <td className="border border-black py-1.5 px-2">
                  <RupiahInline value={sisaTu} />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex justify-end mt-6 pr-24 text-[11px] print-avoid-break">
          <div>
            <p>Mengetahui,</p>
            <p>Kepala {namaSekolahCamel}</p>
            <div className="h-14" />
            <p className="font-bold underline underline-offset-2">{profile.kepalaSekolah}</p>
            <p>NIP {profile.nipKepalaSekolah || '-'}</p>
          </div>
        </div>
      </article>
    </div>
  );
}
