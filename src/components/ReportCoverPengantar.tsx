import { Printer } from 'lucide-react';
import { BpoppState } from '../types/bpopp';
import {
  getPeriodClosingDate,
  getUnifiedPeriodHeading,
} from '../utils/bpoppCalculations';
import { formatTanggalIndonesia } from '../utils/formatters';
import { SchoolLetterhead } from './SchoolLetterhead';

interface ReportCoverPengantarProps {
  mode: 'cover' | 'pengantar';
  state: BpoppState;
  selectedPeriod: string;
  hideToolbar?: boolean;
}

export function ReportCoverPengantar({
  mode,
  state,
  selectedPeriod,
  hideToolbar = false,
}: ReportCoverPengantarProps) {
  const { profile } = state;
  const heading = getUnifiedPeriodHeading(selectedPeriod, profile.tahunAnggaran);
  const logoSrc = profile.logoUrl || '/assets/aistudio/smamio_89bf0051.png';

  if (mode === 'pengantar') {
    const tanggalSurat = getPeriodClosingDate(selectedPeriod, profile.tahunAnggaran);

    return (
      <div className="space-y-4">
        {!hideToolbar && (
          <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h1 className="text-lg font-bold text-slate-900">2. Cetak Pengantar</h1>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Surat Pengantar {heading.line1} (A4)
            </button>
          </div>
        )}

        <article className="sheet-calibri bg-white border border-slate-300 shadow-sm print-reset p-10 sm:p-14 max-w-[820px] min-h-[1080px] mx-auto flex flex-col justify-start text-[13px] text-black">
          <div>
            <SchoolLetterhead profile={profile} />

            <div className="flex justify-end mt-6 mb-6">
              <div className="w-64 text-[13px] leading-relaxed">
                <p>
                  {profile.kota}, {formatTanggalIndonesia(tanggalSurat)}
                </p>
                <p className="mt-3">Kepada</p>
                <p>Yth. GUBERNUR JAWA TIMUR</p>
                <p>di</p>
                <p className="font-bold underline underline-offset-2 tracking-wide">
                  SURABAYA
                </p>
              </div>
            </div>

            <div className="text-center my-6">
              <h3 className="text-[16px] font-bold tracking-wide uppercase">SURAT PENGANTAR</h3>
              <p className="text-[13px] mt-0.5">Nomor: {profile.nomorPengantar}</p>
            </div>

            <table className="w-full border-collapse border border-black text-[12.5px] mt-6">
              <thead>
                <tr className="font-bold text-center">
                  <th className="border border-black py-2 px-2 w-10">NO</th>
                  <th className="border border-black py-2 px-3">ISI SURAT</th>
                  <th className="border border-black py-2 px-3 w-28">BANYAKNYA</th>
                  <th className="border border-black py-2 px-3 w-48">KETERANGAN</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-black py-8 px-2 text-center align-middle">1</td>
                  <td className="border border-black py-8 px-3 align-middle leading-relaxed">
                    Laporan Dana Biaya Penunjang Operasional Penyelenggaraan Pendidikan{' '}
                    {profile.namaSekolah.replace('SMA MUHAMMADIYAH', 'SMA Muhammadiyah')}{' '}
                    {heading.line1} {heading.line2}
                  </td>
                  <td className="border border-black py-8 px-3 text-center align-middle">
                    1 Berkas
                  </td>
                  <td className="border border-black py-6 px-3 align-middle leading-relaxed">
                    <p className="mb-3">Dikirim dengan hormat.</p>
                    <p>
                      Demikian atas perhatian Ibu, kami sampaikan terima kasih.
                    </p>
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="flex justify-end mt-12">
              <div className="w-64 text-left">
                <p>Kepala Sekolah,</p>
                <div className="h-16" />
                <p className="font-bold">{profile.kepalaSekolah}</p>
              </div>
            </div>
          </div>
        </article>
      </div>
    );
  }

  // COVER (Hal 1: Kertas Kuning, Hal 2 & 3: Kertas Putih, tanpa footer)
  return (
    <div className="space-y-4">
      {!hideToolbar && (
        <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h1 className="text-lg font-bold text-slate-900">1. Cetak Cover</h1>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak Cover {heading.line1} (A4)
          </button>
        </div>
      )}

      {/* Page 1: Main Cover (Yellow Paper) */}
      <article className="sheet-calibri sheet-yellow border border-amber-300 shadow-sm print-reset print-page-break p-12 sm:p-16 max-w-[820px] min-h-[1080px] mx-auto flex flex-col justify-between text-center text-black mb-8">
        <div className="pt-8 space-y-2">
          <h2 className="text-[22px] font-bold uppercase tracking-wide">LAPORAN</h2>
          <p className="text-[16px] font-bold uppercase leading-snug pt-3">
            BIAYA PENUNJANG OPERASIONAL
            <br />
            PENYELENGGARAAN PENDIDIKAN (BPOPP)
          </p>
          <p className="text-[14px] font-bold uppercase pt-3">
            {heading.line1}
            <br />
            {heading.line2}
          </p>
        </div>

        <div className="my-10 flex justify-center">
          <img
            src={logoSrc}
            alt={`Logo ${profile.namaSekolah}`}
            className="w-52 h-52 object-contain"
            referrerPolicy="no-referrer"
          />
        </div>

        <div className="space-y-1 text-[15px] font-bold pb-8">
          <p>SMA Muhammadiyah 10 GKB Gresik</p>
          <p>NPSN: {profile.npsn}</p>
          <p>Jl. Raya Mutiara Nomor 95 Pondok Permata Suci (PPS) Manyar</p>
          <p>
            Kecamatan {profile.kecamatan}, Kabupaten {profile.kabupaten}
          </p>
          <p>Provinsi {profile.provinsi}</p>
        </div>
      </article>

      {/* Page 2: Identity Cover (White Paper) */}
      <article className="sheet-calibri bg-white border border-slate-300 shadow-sm print-reset print-page-break p-12 sm:p-16 max-w-[820px] min-h-[1080px] mx-auto flex flex-col justify-between text-black mb-8">
        <div>
          <div className="text-center pt-6 space-y-2">
            <h2 className="text-[22px] font-bold uppercase tracking-wide">LAPORAN</h2>
            <p className="text-[16px] font-bold uppercase leading-snug pt-2">
              BIAYA PENUNJANG OPERASIONAL
              <br />
              PENYELENGGARAAN PENDIDIKAN (BPOPP)
            </p>
            <p className="text-[14px] font-bold uppercase pt-2">
              {heading.line1}
              <br />
              {heading.line2}
            </p>
          </div>

          <div className="my-12 flex justify-center">
            <img
              src={logoSrc}
              alt={`Logo ${profile.namaSekolah}`}
              className="w-52 h-52 object-contain"
              referrerPolicy="no-referrer"
            />
          </div>

          <div className="max-w-[560px] mx-auto pt-4">
            <table className="w-full text-[14px] font-bold leading-loose">
              <tbody>
                <tr>
                  <td className="w-44 py-1 align-top">Nama sekolah</td>
                  <td className="w-5 py-1 align-top">:</td>
                  <td className="py-1">SMA Muhammadiyah 10 GKB Gresik</td>
                </tr>
                <tr>
                  <td className="py-1 align-top">NPSN</td>
                  <td className="py-1 align-top">:</td>
                  <td className="py-1">{profile.npsn}</td>
                </tr>
                <tr>
                  <td className="py-1 align-top">Status sekolah</td>
                  <td className="py-1 align-top">:</td>
                  <td className="py-1">{profile.statusSekolah}</td>
                </tr>
                <tr>
                  <td className="py-1 align-top">Alamat sekolah</td>
                  <td className="py-1 align-top">:</td>
                  <td className="py-1">{profile.alamat}</td>
                </tr>
                <tr>
                  <td className="py-1 align-top">Kecamatan</td>
                  <td className="py-1 align-top">:</td>
                  <td className="py-1">{profile.kecamatan}</td>
                </tr>
                <tr>
                  <td className="py-1 align-top">Kabupaten</td>
                  <td className="py-1 align-top">:</td>
                  <td className="py-1">{profile.kabupaten}</td>
                </tr>
                <tr>
                  <td className="py-1 align-top">Provinsi</td>
                  <td className="py-1 align-top">:</td>
                  <td className="py-1">{profile.provinsi}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </article>

      {/* Page 3: Table of Contents (White Paper) */}
      <article className="sheet-calibri bg-white border border-slate-300 shadow-sm print-reset p-12 sm:p-16 max-w-[820px] min-h-[1080px] mx-auto flex flex-col justify-start text-black">
        <div>
          <div className="text-center pt-6 space-y-2">
            <h2 className="text-[22px] font-bold uppercase tracking-wide">LAPORAN</h2>
            <p className="text-[16px] font-bold uppercase leading-snug pt-2">
              BIAYA PENUNJANG OPERASIONAL
              <br />
              PENYELENGGARAAN PENDIDIKAN (BPOPP)
            </p>
            <p className="text-[14px] font-bold uppercase pt-2">
              {heading.line1}
              <br />
              {heading.line2}
            </p>
          </div>

          <div className="max-w-[420px] mx-auto mt-20">
            <ul className="space-y-6 text-[16px] font-bold list-disc pl-6">
              <li>Buku Kas Umum</li>
              <li>Buku Pembantu Kas</li>
              <li>Buku Pembantu Bank</li>
              <li>Buku Pembantu Pajak</li>
              <li>Rekapitulasi Pembelian Barang</li>
              <li>Rekapitulasi Realisasi</li>
            </ul>
          </div>
        </div>
      </article>
    </div>
  );
}
