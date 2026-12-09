import { useState } from 'react';
import { Printer } from 'lucide-react';
import { BpoppState } from '../types/bpopp';
import {
  computeBkpBankLedger,
  computeBkpTunaiLedger,
  computeBkuLedger,
  computeInventarisRows,
  computeTaxLedger,
  getPeriodMonths,
  getUnifiedPeriodHeading,
  isPelunasanPinjamTx,
} from '../utils/bpoppCalculations';
import {
  formatAngka,
  formatTanggalExcel,
  formatTanggalShort,
} from '../utils/formatters';

interface ReportLedgerSheetsProps {
  mode: 'bku' | 'kas' | 'bank' | 'pajak' | 'inventaris';
  state: BpoppState;
  selectedPeriod: string;
  onOpenKwitansi: (txId: string) => void;
  onToggleTaxPaid: (txId: string) => void;
  hideToolbar?: boolean;
}

function RupiahCell({ value }: { value: number }) {
  return (
    <div className="flex items-center justify-between gap-2 tabular-nums">
      <span>Rp</span>
      <span>{value === 0 ? '-' : formatAngka(value, false)}</span>
    </div>
  );
}

export function ReportLedgerSheets({
  mode,
  state,
  selectedPeriod,
  onOpenKwitansi,
  onToggleTaxPaid,
  hideToolbar = false,
}: ReportLedgerSheetsProps) {
  const [applyOfficialBkuRules, setApplyOfficialBkuRules] = useState(true);
  const { profile } = state;
  const periodHeading = getUnifiedPeriodHeading(selectedPeriod, profile.tahunAnggaran);
  const monthsInPeriod = getPeriodMonths(selectedPeriod);
  const inventaris = computeInventarisRows(state.transactions, selectedPeriod);

  const metaHeader = (
    <div className="text-[11px] leading-snug mb-2">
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
  );

  const signatureFooter = (
    <div className="grid grid-cols-2 gap-8 text-[11.5px] mt-5 px-8 print-avoid-break">
      <div>
        <p>Mengetahui,</p>
        <p>Kepala {profile.namaSekolah.replace('SMA MUHAMMADIYAH', 'SMA Muhammadiyah')}</p>
        <p>Kabupaten {profile.kabupaten}</p>
        <div className="h-14" />
        <p className="font-bold underline underline-offset-2">{profile.kepalaSekolah}</p>
        <p>NIP {profile.nipKepalaSekolah || '-'}</p>
      </div>
      <div className="pl-12">
        <p className="mt-4">
          Bendahara {profile.namaSekolah.replace('SMA MUHAMMADIYAH', 'SMA Muhammadiyah')}
        </p>
        <p>Kabupaten {profile.kabupaten}</p>
        <div className="h-14" />
        <p className="font-bold underline underline-offset-2">{profile.bendahara}</p>
        <p>NIP {profile.nipBendahara || '-'}</p>
      </div>
    </div>
  );

  // 3/6. BKU, 4/7. KAS, 5/9. BANK — render langsung semua bulan dalam Triwulan terpilih
  if (mode === 'bku' || mode === 'kas' || mode === 'bank') {
    const title =
      mode === 'bku'
        ? 'BUKU KAS UMUM'
        : mode === 'kas'
          ? 'BUKU PEMBANTU KAS'
          : 'BUKU PEMBANTU BANK';

    const labelNum = mode === 'bku' ? '6. Cetak BKU' : mode === 'kas' ? '7. Cetak Kas' : '9. Cetak Bank';

    return (
      <div className="space-y-4">
        {!hideToolbar && (
          <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <h1 className="text-lg font-bold text-slate-900">
              {labelNum} — {title} ({periodHeading.line1})
            </h1>

            <div className="flex flex-wrap items-center gap-3">
              {mode === 'bku' && (
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyOfficialBkuRules}
                    onChange={(e) => setApplyOfficialBkuRules(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700"
                  />
                  Aturan BKU Resmi (H+1 Ambil Bank &amp; NIHIL)
                </label>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak {title} {periodHeading.line1} (A4)
              </button>
            </div>
          </div>
        )}

        <div className="space-y-8 print:space-y-0">
          {monthsInPeriod.map((mStr, mIdx) => {
            const mHeading = getUnifiedPeriodHeading(mStr, profile.tahunAnggaran);
            const monthStartDateLabel = formatTanggalExcel(`${profile.tahunAnggaran}-${mStr}-01`);
            const bku = computeBkuLedger(state.transactions, mStr, applyOfficialBkuRules);
            const kas = computeBkpTunaiLedger(state.transactions, mStr);
            const bank = computeBkpBankLedger(state.transactions, mStr);
            const ledger = mode === 'bku' ? bku : mode === 'kas' ? kas : bank;
            const totalDebet =
              mode === 'bku'
                ? bku.totalPenerimaanBulan
                : mode === 'kas'
                  ? kas.totalDebetBulan
                  : bank.totalDebetBulan;
            const totalKredit =
              mode === 'bku'
                ? bku.totalPengeluaranBulan
                : mode === 'kas'
                  ? kas.totalKreditBulan
                  : bank.totalKreditBulan;
            const minRows = Math.max(0, 22 - Math.max(1, ledger.rows.length));
            const isLast = mIdx === monthsInPeriod.length - 1;

            return (
              <article
                key={mStr}
                className={`sheet-calibri page-landscape bg-white border border-slate-300 shadow-sm print-reset p-7 sm:p-9 max-w-[1120px] mx-auto text-black ${
                  isLast ? '' : 'print-page-break mb-8 print:mb-0'
                }`}
              >
                <div className="text-center mb-3">
                  <h3 className="text-[14px] font-bold uppercase">{title}</h3>
                  <p className="text-[13px] font-bold uppercase">{mHeading.line1}</p>
                  <p className="text-[13px] font-bold uppercase">{mHeading.line2}</p>
                </div>

                {metaHeader}

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-black text-[11px]">
                    <thead>
                      <tr className="bg-slate-100 font-bold text-center">
                        <th className="border border-black py-1.5 px-2 w-24">Tanggal</th>
                        <th className="border border-black py-1.5 px-2 w-24">No Kode</th>
                        <th className="border border-black py-1.5 px-2 w-20">No Bukti</th>
                        <th className="border border-black py-1.5 px-2">Uraian</th>
                        <th className="border border-black py-1.5 px-2 w-32">Penerimaan (Debit)</th>
                        <th className="border border-black py-1.5 px-2 w-32">Pengeluaran (Kredit)</th>
                        <th className="border border-black py-1.5 px-2 w-32">Saldo</th>
                      </tr>
                      <tr className="text-center text-[10px]">
                        <th className="border border-black py-0.5 font-normal">1</th>
                        <th className="border border-black py-0.5 font-normal">2</th>
                        <th className="border border-black py-0.5 font-normal">3</th>
                        <th className="border border-black py-0.5 font-normal">4</th>
                        <th className="border border-black py-0.5 font-normal">5</th>
                        <th className="border border-black py-0.5 font-normal">6</th>
                        <th className="border border-black py-0.5 font-normal">7</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-black py-0.5 px-2 text-center whitespace-nowrap">
                          {monthStartDateLabel}
                        </td>
                        <td className="border border-black py-0.5 px-2" />
                        <td className="border border-black py-0.5 px-2" />
                        <td className="border border-black py-0.5 px-2">
                          Saldo awal / dibawa dari halaman sebelumnya
                        </td>
                        <td className="border border-black py-0.5 px-2">
                          <RupiahCell value={ledger.saldoAwalBulan} />
                        </td>
                        <td className="border border-black py-0.5 px-2" />
                        <td className="border border-black py-0.5 px-2">
                          <RupiahCell value={ledger.saldoAwalBulan} />
                        </td>
                      </tr>

                      {ledger.rows.length === 0 ? (
                        <tr>
                          <td className="border border-black py-1 px-2 text-center whitespace-nowrap">
                            -
                          </td>
                          <td className="border border-black py-1 px-2 text-center">-</td>
                          <td className="border border-black py-1 px-2 text-center">-</td>
                          <td className="border border-black py-1 px-2 font-bold italic text-center">
                            NIHIL
                          </td>
                          <td className="border border-black py-1 px-2">
                            <RupiahCell value={0} />
                          </td>
                          <td className="border border-black py-1 px-2">
                            <RupiahCell value={0} />
                          </td>
                          <td className="border border-black py-1 px-2">
                            <RupiahCell value={ledger.saldoAkhir} />
                          </td>
                        </tr>
                      ) : (
                        ledger.rows.map((r) => (
                          <tr key={r.transaction.id}>
                            <td className="border border-black py-0.5 px-2 text-center whitespace-nowrap">
                              {formatTanggalExcel(r.transaction.tanggal)}
                            </td>
                            <td className="border border-black py-0.5 px-2 text-center whitespace-nowrap">
                              {r.transaction.kodeRekening}
                            </td>
                            <td className="border border-black py-0.5 px-2 text-center whitespace-nowrap">
                              {r.transaction.jenis === 'pengeluaran' &&
                              !isPelunasanPinjamTx(r.transaction) ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenKwitansi(r.transaction.id)}
                                  title="Klik untuk membuka Kwitansi"
                                  className="text-teal-700 hover:underline font-semibold cursor-pointer print:text-black print:no-underline"
                                >
                                  {r.transaction.nomorBku}
                                </button>
                              ) : (
                                r.transaction.nomorBku
                              )}
                            </td>
                            <td className="border border-black py-0.5 px-2">
                              <span>{r.transaction.uraian}</span>
                              {r.originalTanggal && (
                                <span className="no-print ml-1.5 text-[9.5px] text-slate-500 font-normal">
                                  (Asli: {formatTanggalShort(r.originalTanggal)})
                                </span>
                              )}
                            </td>
                            <td className="border border-black py-0.5 px-2">
                              <RupiahCell value={r.penerimaan} />
                            </td>
                            <td className="border border-black py-0.5 px-2">
                              <RupiahCell value={r.pengeluaran} />
                            </td>
                            <td className="border border-black py-0.5 px-2">
                              <RupiahCell value={r.saldo} />
                            </td>
                          </tr>
                        ))
                      )}

                      {Array.from({ length: minRows }).map((_, idx) => (
                        <tr key={`empty-${idx}`} className="h-[19px]">
                          <td className="border border-black" />
                          <td className="border border-black" />
                          <td className="border border-black" />
                          <td className="border border-black" />
                          <td className="border border-black" />
                          <td className="border border-black" />
                          <td className="border border-black" />
                        </tr>
                      ))}

                      <tr className="font-bold">
                        <td className="border border-black py-1 px-2" />
                        <td className="border border-black py-1 px-2" />
                        <td className="border border-black py-1 px-2" />
                        <td className="border border-black py-1 px-2 text-center">JUMLAH</td>
                        <td className="border border-black py-1 px-2">
                          <RupiahCell value={totalDebet + ledger.saldoAwalBulan} />
                        </td>
                        <td className="border border-black py-1 px-2">
                          <RupiahCell value={totalKredit} />
                        </td>
                        <td className="border border-black py-1 px-2">
                          <RupiahCell value={ledger.saldoAkhir} />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {signatureFooter}
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  // 8. PAJAK — render langsung semua bulan dalam Triwulan terpilih
  if (mode === 'pajak') {
    return (
      <div className="space-y-4">
        {!hideToolbar && (
          <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h1 className="text-lg font-bold text-slate-900">
              8. Cetak Pajak ({periodHeading.line1})
            </h1>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Buku Pajak {periodHeading.line1} (A4)
            </button>
          </div>
        )}

        <div className="space-y-8 print:space-y-0">
          {monthsInPeriod.map((mStr, mIdx) => {
            const mHeading = getUnifiedPeriodHeading(mStr, profile.tahunAnggaran);
            const pajak = computeTaxLedger(state.transactions, mStr);
            const minRows = Math.max(0, 18 - pajak.rows.length);
            const isLast = mIdx === monthsInPeriod.length - 1;

            return (
              <article
                key={mStr}
                className={`sheet-calibri page-landscape bg-white border border-slate-300 shadow-sm print-reset p-7 sm:p-9 max-w-[1120px] mx-auto text-black ${
                  isLast ? '' : 'print-page-break mb-8 print:mb-0'
                }`}
              >
                <div className="text-center mb-3">
                  <h3 className="text-[14px] font-bold uppercase">BUKU PEMBANTU PAJAK</h3>
                  <p className="text-[13px] font-bold uppercase">{mHeading.line1}</p>
                  <p className="text-[13px] font-bold uppercase">{mHeading.line2}</p>
                </div>

                {metaHeader}

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-black text-[11px]">
                    <thead>
                      <tr className="bg-slate-100 font-bold text-center">
                        <th rowSpan={2} className="border border-black py-1.5 px-2 w-22">
                          Tanggal
                        </th>
                        <th rowSpan={2} className="border border-black py-1.5 px-2 w-22">
                          No Kode
                        </th>
                        <th rowSpan={2} className="border border-black py-1.5 px-2 w-16">
                          No Bukti
                        </th>
                        <th rowSpan={2} className="border border-black py-1.5 px-2">
                          Uraian
                        </th>
                        <th colSpan={4} className="border border-black py-1 px-2">
                          Penerimaan (Debit)
                        </th>
                        <th rowSpan={2} className="border border-black py-1.5 px-2 w-24">
                          Pengeluaran (Kredit)
                        </th>
                        <th rowSpan={2} className="border border-black py-1.5 px-2 w-24">
                          Saldo
                        </th>
                        <th rowSpan={2} className="no-print border border-black py-1.5 px-2 w-20">
                          Setor
                        </th>
                      </tr>
                      <tr className="bg-slate-100 font-bold text-center">
                        <th className="border border-black py-1 px-2 w-20">PPN</th>
                        <th className="border border-black py-1 px-2 w-20">PPh 21</th>
                        <th className="border border-black py-1 px-2 w-20">PPh 22</th>
                        <th className="border border-black py-1 px-2 w-20">PPh 23</th>
                      </tr>
                      <tr className="text-center text-[10px]">
                        <th className="border border-black py-0.5 font-normal">1</th>
                        <th className="border border-black py-0.5 font-normal">2</th>
                        <th className="border border-black py-0.5 font-normal">3</th>
                        <th className="border border-black py-0.5 font-normal">4</th>
                        <th className="border border-black py-0.5 font-normal">5</th>
                        <th className="border border-black py-0.5 font-normal">6</th>
                        <th className="border border-black py-0.5 font-normal">7</th>
                        <th className="border border-black py-0.5 font-normal">8</th>
                        <th className="border border-black py-0.5 font-normal">9</th>
                        <th className="border border-black py-0.5 font-normal">10</th>
                        <th className="no-print border border-black py-0.5 font-normal" />
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-black py-0.5 px-2" />
                        <td className="border border-black py-0.5 px-2" />
                        <td className="border border-black py-0.5 px-2" />
                        <td className="border border-black py-0.5 px-2">Saldo pajak periode sebelumnya</td>
                        <td className="border border-black py-0.5 px-2" />
                        <td className="border border-black py-0.5 px-2" />
                        <td className="border border-black py-0.5 px-2" />
                        <td className="border border-black py-0.5 px-2" />
                        <td className="border border-black py-0.5 px-2" />
                        <td className="border border-black py-0.5 px-2 text-right tabular-nums">-</td>
                        <td className="no-print border border-black" />
                      </tr>

                      {pajak.rows.map((r) => (
                        <tr key={r.transaction.id}>
                          <td className="border border-black py-0.5 px-2 text-center whitespace-nowrap">
                            {formatTanggalExcel(r.transaction.tanggal)}
                          </td>
                          <td className="border border-black py-0.5 px-2 text-center whitespace-nowrap">
                            {r.transaction.kodeRekening}
                          </td>
                          <td className="border border-black py-0.5 px-2 text-center whitespace-nowrap">
                            {r.transaction.nomorBku}
                          </td>
                          <td className="border border-black py-0.5 px-2">{r.transaction.uraian}</td>
                          <td className="border border-black py-0.5 px-2 text-right tabular-nums">
                            {r.ppn > 0 ? formatAngka(r.ppn) : '-'}
                          </td>
                          <td className="border border-black py-0.5 px-2 text-right tabular-nums">
                            {r.pph21 > 0 ? formatAngka(r.pph21) : '-'}
                          </td>
                          <td className="border border-black py-0.5 px-2 text-right tabular-nums">
                            {r.pph22 > 0 ? formatAngka(r.pph22) : '-'}
                          </td>
                          <td className="border border-black py-0.5 px-2 text-right tabular-nums">
                            {r.pph23 > 0 ? formatAngka(r.pph23) : '-'}
                          </td>
                          <td className="border border-black py-0.5 px-2 text-right tabular-nums">
                            {r.totalSetor > 0 ? formatAngka(r.totalSetor) : '-'}
                          </td>
                          <td className="border border-black py-0.5 px-2 text-right tabular-nums">
                            {r.saldoPajak > 0 ? formatAngka(r.saldoPajak) : '-'}
                          </td>
                          <td className="no-print border border-black py-0.5 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => onToggleTaxPaid(r.transaction.id)}
                              className="text-[10px] font-medium text-teal-700 hover:underline cursor-pointer"
                            >
                              {r.transaction.pajak.sudahDisetor ? 'Disetor' : 'Tandai'}
                            </button>
                          </td>
                        </tr>
                      ))}

                      {Array.from({ length: minRows }).map((_, idx) => (
                        <tr key={`empty-p-${idx}`} className="h-[19px]">
                          <td className="border border-black" />
                          <td className="border border-black" />
                          <td className="border border-black" />
                          <td className="border border-black" />
                          <td className="border border-black" />
                          <td className="border border-black" />
                          <td className="border border-black" />
                          <td className="border border-black" />
                          <td className="border border-black" />
                          <td className="border border-black" />
                          <td className="no-print border border-black" />
                        </tr>
                      ))}

                      <tr className="font-bold">
                        <td className="border border-black py-1 px-2" />
                        <td className="border border-black py-1 px-2" />
                        <td className="border border-black py-1 px-2" />
                        <td className="border border-black py-1 px-2 text-center">JUMLAH</td>
                        <td className="border border-black py-1 px-2 text-right tabular-nums">
                          {pajak.totalPpn > 0 ? formatAngka(pajak.totalPpn) : '-'}
                        </td>
                        <td className="border border-black py-1 px-2 text-right tabular-nums">
                          {pajak.totalPph21 > 0 ? formatAngka(pajak.totalPph21) : '-'}
                        </td>
                        <td className="border border-black py-1 px-2 text-right tabular-nums">
                          {pajak.totalPph22 > 0 ? formatAngka(pajak.totalPph22) : '-'}
                        </td>
                        <td className="border border-black py-1 px-2 text-right tabular-nums">
                          {pajak.totalPph23 > 0 ? formatAngka(pajak.totalPph23) : '-'}
                        </td>
                        <td className="border border-black py-1 px-2 text-right tabular-nums">
                          {pajak.totalSetor > 0 ? formatAngka(pajak.totalSetor) : '-'}
                        </td>
                        <td className="border border-black py-1 px-2 text-right tabular-nums">
                          {pajak.saldoBelumDisetor > 0 ? formatAngka(pajak.saldoBelumDisetor) : '-'}
                        </td>
                        <td className="no-print border border-black" />
                      </tr>
                    </tbody>
                  </table>
                </div>

                {signatureFooter}
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  // 10. INVENTARIS
  const minInvRows = Math.max(0, 22 - inventaris.rows.length);
  return (
    <div className="space-y-4">
      {!hideToolbar && (
        <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h1 className="text-lg font-bold text-slate-900">10. Cetak Inventaris</h1>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak Inventaris {periodHeading.line1} (A4)
          </button>
        </div>
      )}

      <article className="sheet-calibri page-landscape bg-white border border-slate-300 shadow-sm print-reset p-7 sm:p-9 max-w-[1100px] mx-auto text-black">
        <div className="text-center mb-3">
          <h3 className="text-[14px] font-bold uppercase">
            REKAPITULASI PEMBELIAN BARANG INVENTARIS DI SEKOLAH
          </h3>
          <p className="text-[13px] font-bold uppercase">{periodHeading.line1}</p>
          <p className="text-[13px] font-bold uppercase">{periodHeading.line2}</p>
        </div>

        {metaHeader}

        <table className="w-full border-collapse border border-black text-[11px]">
          <thead>
            <tr className="bg-slate-100 font-bold text-center">
              <th className="border border-black py-1.5 px-2 w-12">No</th>
              <th className="border border-black py-1.5 px-3">Nama Buku / Barang</th>
              <th className="border border-black py-1.5 px-3 w-32">Jumlah Unit</th>
              <th className="border border-black py-1.5 px-3 w-40">Jumlah Dana</th>
              <th className="border border-black py-1.5 px-3 w-40">Total Dana</th>
            </tr>
            <tr className="text-center text-[10px]">
              <th className="border border-black py-0.5 font-normal">1</th>
              <th className="border border-black py-0.5 font-normal">2</th>
              <th className="border border-black py-0.5 font-normal">3</th>
              <th className="border border-black py-0.5 font-normal">4</th>
              <th className="border border-black py-0.5 font-normal">5</th>
            </tr>
          </thead>
          <tbody>
            {inventaris.rows.map((r) => (
              <tr key={r.transaction.id}>
                <td className="border border-black py-0.5 px-2 text-center tabular-nums">{r.no}</td>
                <td className="border border-black py-0.5 px-3">{r.namaBarang}</td>
                <td className="border border-black py-0.5 px-3 text-center tabular-nums">
                  {r.jumlahUnit}
                </td>
                <td className="border border-black py-0.5 px-3">
                  <RupiahCell value={r.hargaSatuan} />
                </td>
                <td className="border border-black py-0.5 px-3">
                  <RupiahCell value={r.totalDana} />
                </td>
              </tr>
            ))}

            {Array.from({ length: minInvRows }).map((_, idx) => (
              <tr key={`empty-i-${idx}`} className="h-[19px]">
                <td className="border border-black" />
                <td className="border border-black" />
                <td className="border border-black" />
                <td className="border border-black" />
                <td className="border border-black" />
              </tr>
            ))}

            <tr className="font-bold">
              <td className="border border-black py-1 px-2" />
              <td className="border border-black py-1 px-3 text-center">TOTAL</td>
              <td className="border border-black py-1 px-3" />
              <td className="border border-black py-1 px-3" />
              <td className="border border-black py-1 px-3">
                <RupiahCell value={inventaris.totalDana} />
              </td>
            </tr>
          </tbody>
        </table>

        <div className="flex justify-end mt-5 pr-24 text-[11.5px]">
          <div>
            <p>Mengetahui,</p>
            <p>Kepala {profile.namaSekolah.replace('SMA MUHAMMADIYAH', 'SMA Muhammadiyah')}</p>
            <div className="h-14" />
            <p className="font-bold underline underline-offset-2">{profile.kepalaSekolah}</p>
            <p>NIP {profile.nipKepalaSekolah || '-'}</p>
          </div>
        </div>
      </article>
    </div>
  );
}
