import * as XLSX from 'xlsx';
import {
  BpoppState,
  BpoppTransaction,
  ImportedSheetCell,
  ImportedSheetData,
  ImportedWorkbook,
  JenisBelanjaId,
  KomponenKolomId,
  StandarNasionalId,
} from '../types/bpopp';
import {
  computeBkpBankLedger,
  computeBkpTunaiLedger,
  computeBkuLedger,
  computeInventarisRows,
  computeMemberMonthStats,
  computeRekap14Columns,
  computeTaxLedger,
  getUnifiedPeriodHeading,
  KOMPONEN_BPOPP_COLUMNS,
} from './bpoppCalculations';
import {
  formatAngka,
  formatRupiah,
  formatTanggalExcel,
  formatTanggalIndonesia,
  formatTanggalShort,
  formatTerbilang,
  getDaysInMonth,
  getMonthLabel,
} from './formatters';

function buildSheetMatrix(ws: XLSX.WorkSheet, name: string): ImportedSheetData {
  const ref = ws['!ref'];
  if (!ref) {
    return {
      name,
      rows: [],
      colWidths: [],
      totalRows: 0,
      totalCols: 0,
    };
  }

  const range = XLSX.utils.decode_range(ref);
  const merges = ws['!merges'] || [];

  const mergeMap = new Map<
    string,
    { rowSpan: number; colSpan: number; hidden: boolean }
  >();
  for (const m of merges) {
    for (let r = m.s.r; r <= m.e.r; r++) {
      for (let c = m.s.c; c <= m.e.c; c++) {
        const key = `${r}:${c}`;
        if (r === m.s.r && c === m.s.c) {
          mergeMap.set(key, {
            rowSpan: m.e.r - m.s.r + 1,
            colSpan: m.e.c - m.s.c + 1,
            hidden: false,
          });
        } else {
          mergeMap.set(key, { rowSpan: 1, colSpan: 1, hidden: true });
        }
      }
    }
  }

  let maxUsedRow = range.s.r;
  let maxUsedCol = range.s.c;

  for (let r = range.s.r; r <= Math.min(range.e.r, 500); r++) {
    for (let c = range.s.c; c <= Math.min(range.e.c, 60); c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr];
      const mergeInfo = mergeMap.get(`${r}:${c}`);
      const hasValue =
        cell &&
        cell.v !== undefined &&
        cell.v !== null &&
        String(cell.v).trim() !== '';
      if (hasValue) {
        if (r > maxUsedRow) maxUsedRow = r;
        const endCol = mergeInfo && !mergeInfo.hidden ? c + mergeInfo.colSpan - 1 : c;
        if (endCol > maxUsedCol) maxUsedCol = endCol;
      }
    }
  }

  const finalEndRow = Math.max(range.s.r, Math.min(maxUsedRow + 1, range.e.r));
  const finalEndCol = Math.max(range.s.c, Math.min(maxUsedCol + 1, range.e.c));

  const colsMeta = ws['!cols'] || [];
  const colWidths: number[] = [];
  for (let c = range.s.c; c <= finalEndCol; c++) {
    const colInfo = colsMeta[c];
    if (colInfo?.wpx) {
      colWidths.push(Math.max(36, Math.min(colInfo.wpx, 320)));
    } else if (colInfo?.wch) {
      colWidths.push(Math.max(36, Math.min(colInfo.wch * 8, 320)));
    } else {
      colWidths.push(88);
    }
  }

  const rows: ImportedSheetCell[][] = [];
  for (let r = range.s.r; r <= finalEndRow; r++) {
    const rowCells: ImportedSheetCell[] = [];
    for (let c = range.s.c; c <= finalEndCol; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr];
      const mergeInfo = mergeMap.get(`${r}:${c}`);

      let rawVal: string | number | boolean | null = null;
      let formatted = '';
      let isNumeric = false;

      if (cell) {
        if (cell.v instanceof Date) {
          const isoStr = cell.v.toISOString().slice(0, 10);
          rawVal = isoStr;
          formatted = cell.w || formatTanggalShort(isoStr);
        } else if (typeof cell.v === 'number') {
          rawVal = cell.v;
          isNumeric = true;
          formatted = cell.w || new Intl.NumberFormat('id-ID').format(cell.v);
        } else if (typeof cell.v === 'boolean') {
          rawVal = cell.v;
          formatted = cell.v ? 'TRUE' : 'FALSE';
        } else if (cell.v !== undefined && cell.v !== null) {
          rawVal = String(cell.v);
          formatted = cell.w || String(cell.v);
        }
      }

      const trimmed = formatted.trim();
      const looksLikeHeading =
        r < 12 &&
        trimmed.toUpperCase() === trimmed &&
        trimmed.length > 3 &&
        !isNumeric;

      rowCells.push({
        value: rawVal,
        formatted,
        rowSpan: mergeInfo ? mergeInfo.rowSpan : 1,
        colSpan: mergeInfo ? mergeInfo.colSpan : 1,
        hidden: mergeInfo ? mergeInfo.hidden : false,
        isNumeric,
        align: isNumeric ? 'right' : looksLikeHeading ? 'center' : 'left',
        isBold: looksLikeHeading || trimmed === 'K W I T A N S I',
      });
    }
    rows.push(rowCells);
  }

  return {
    name,
    rows,
    colWidths,
    totalRows: rows.length,
    totalCols: finalEndCol - range.s.c + 1,
  };
}

export async function parseExcelOrCsvFile(file: File): Promise<ImportedWorkbook> {
  const lower = file.name.toLowerCase();
  let wb: XLSX.WorkBook;

  if (lower.endsWith('.csv')) {
    const text = await file.text();
    const firstLine = text.split(/\r?\n/)[0] || '';
    const semicolonCount = (firstLine.match(/;/g) || []).length;
    const commaCount = (firstLine.match(/,/g) || []).length;
    const FS = semicolonCount > commaCount ? ';' : ',';
    wb = XLSX.read(text, { type: 'string', FS, cellDates: true });
  } else {
    const buffer = await file.arrayBuffer();
    wb = XLSX.read(buffer, {
      type: 'array',
      cellStyles: true,
      cellDates: true,
    });
  }

  const sheets: ImportedSheetData[] = wb.SheetNames.map((sheetName) =>
    buildSheetMatrix(wb.Sheets[sheetName], sheetName)
  );

  return {
    fileName: file.name,
    uploadedAt: new Date().toISOString(),
    sheets,
  };
}

function parseIndonesianNumber(input: string | number | boolean | null): number {
  if (typeof input === 'number') return Math.round(input);
  if (typeof input !== 'string') return 0;
  const trimmed = input.trim();
  if (!trimmed || trimmed === '-') return 0;
  // Handle "23.989.112" or "Rp 400.000,00"
  const noRp = trimmed.replace(/rp/gi, '').replace(/\s+/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(noRp)) {
    const num = parseFloat(noRp.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(num) ? Math.round(num) : 0;
  }
  const cleaned = noRp.replace(/\./g, '').replace(/,/g, '.');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? Math.round(num) : 0;
}

const MONTH_NAME_MAP: Record<string, string> = {
  jan: '01',
  januari: '01',
  feb: '02',
  februari: '02',
  mar: '03',
  maret: '03',
  apr: '04',
  april: '04',
  mei: '05',
  may: '05',
  jun: '06',
  juni: '06',
  jul: '07',
  juli: '07',
  agu: '08',
  agustus: '08',
  aug: '08',
  sep: '09',
  september: '09',
  okt: '10',
  oktober: '10',
  oct: '10',
  nov: '11',
  november: '11',
  des: '12',
  desember: '12',
  dec: '12',
};

function parseFlexibleDate(raw: string): string {
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  // DD Mon YYYY (e.g., "01 Jan 2026" or "17 Januari 2026")
  const dmony = s.match(/^(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})$/);
  if (dmony) {
    const m = MONTH_NAME_MAP[dmony[2].toLowerCase()];
    if (m) {
      return `${dmony[3]}-${m}-${dmony[1].padStart(2, '0')}`;
    }
  }
  return '2026-01-01';
}

function classifyImportedExpense(uraian: string): {
  kodeRekening: string;
  standarNasional: StandarNasionalId;
  komponenKolom: KomponenKolomId;
  jenisBelanja: JenisBelanjaId;
  isInventaris: boolean;
  defaultPenerima: string;
} {
  const u = uraian.toLowerCase();
  if (
    u.includes('honor') ||
    u.includes('gaji') ||
    u.includes('ptt') ||
    u.includes('gtt') ||
    u.includes('ekstra') ||
    u.includes('insentif')
  ) {
    return {
      kodeRekening: '5.2.1.02.01',
      standarNasional: '1.7',
      komponenKolom: 9,
      jenisBelanja: 'pegawai',
      isInventaris: false,
      defaultPenerima: 'PTK / Pengajar SMAMIO',
    };
  }
  if (
    u.includes('diklat') ||
    u.includes('pelatihan') ||
    u.includes('workshop') ||
    u.includes('rapot') ||
    u.includes('seminar')
  ) {
    return {
      kodeRekening: '5.2.2.2.7.0.1',
      standarNasional: '1.4',
      komponenKolom: 4,
      jenisBelanja: 'barang_jasa',
      isInventaris: false,
      defaultPenerima: 'Panitia / Penyelenggara',
    };
  }
  if (u.includes('lomba') || u.includes('kompetisi') || u.includes('olimpiade')) {
    return {
      kodeRekening: '5.2.2.2.7.0.1',
      standarNasional: '1.1',
      komponenKolom: 5,
      jenisBelanja: 'barang_jasa',
      isInventaris: false,
      defaultPenerima: 'Tim Lomba SMAMIO',
    };
  }
  if (u.includes('ujian') || u.includes('evaluasi') || u.includes('asesmen') || u.includes('tryout')) {
    return {
      kodeRekening: '5.2.2.2.7.0.1',
      standarNasional: '1.8',
      komponenKolom: 6,
      jenisBelanja: 'barang_jasa',
      isInventaris: false,
      defaultPenerima: 'Panitia Evaluasi',
    };
  }
  if (u.includes('inklusi') || u.includes('ppdb') || u.includes('spmb')) {
    return {
      kodeRekening: '5.2.2.2.7.0.1',
      standarNasional: '1.8',
      komponenKolom: 10,
      jenisBelanja: 'barang_jasa',
      isInventaris: false,
      defaultPenerima: 'Tim PPDB / Inklusi',
    };
  }
  if (
    u.includes('laptop') ||
    u.includes('proyektor') ||
    u.includes('komputer') ||
    u.includes('lcd') ||
    u.includes('meja') ||
    u.includes('kursi') ||
    u.includes('lemari') ||
    (u.includes('printer') && u.includes('beli')) ||
    (u.includes('buku') && (u.includes('paket') || u.includes('perpus') || u.includes('inventaris')))
  ) {
    return {
      kodeRekening: '5.2.3.01.01',
      standarNasional: '1.5',
      komponenKolom: 12,
      jenisBelanja: 'modal_alat',
      isInventaris: true,
      defaultPenerima: 'CV Rekanan Pengadaan',
    };
  }
  if (
    u.includes('ac') ||
    u.includes('kebersihan') ||
    u.includes('air') ||
    u.includes('lampu') ||
    u.includes('listrik') ||
    u.includes('pemeliharaan') ||
    u.includes('servis') ||
    u.includes('perbaikan')
  ) {
    return {
      kodeRekening: '5.2.2.20.01',
      standarNasional: '1.5',
      komponenKolom: 8,
      jenisBelanja: 'barang_jasa',
      isInventaris: false,
      defaultPenerima: 'Toko / Jasa Pemeliharaan',
    };
  }
  if (u.includes('atk') || u.includes('alat tulis') || u.includes('kertas')) {
    return {
      kodeRekening: '5.2.2.2.7.0.1',
      standarNasional: '1.5',
      komponenKolom: 12,
      jenisBelanja: 'barang_jasa',
      isInventaris: false,
      defaultPenerima: 'Toko ATK Rekanan',
    };
  }
  return {
    kodeRekening: '5.2.2.2.7.0.1',
    standarNasional: '1.3',
    komponenKolom: 7,
    jenisBelanja: 'barang_jasa',
    isInventaris: false,
    defaultPenerima: 'Rekanan / Vendor',
  };
}

function normalizeBkuNumber(bku: string): string {
  return bku.trim().toLowerCase().replace(/\s+/g, '');
}

export interface DuplicateBkuDetectionResult {
  uniqueTransactions: BpoppTransaction[];
  duplicateTransactions: BpoppTransaction[];
}

export function detectDuplicateBku(
  incoming: BpoppTransaction[],
  existing: BpoppTransaction[]
): DuplicateBkuDetectionResult {
  const existingKeys = new Set(
    existing.map((t) => normalizeBkuNumber(t.nomorBku)).filter(Boolean)
  );
  const seenIncoming = new Set<string>();
  const uniqueTransactions: BpoppTransaction[] = [];
  const duplicateTransactions: BpoppTransaction[] = [];

  for (const tx of incoming) {
    const key = normalizeBkuNumber(tx.nomorBku);
    if (key && (existingKeys.has(key) || seenIncoming.has(key))) {
      duplicateTransactions.push(tx);
    } else {
      if (key) seenIncoming.add(key);
      uniqueTransactions.push(tx);
    }
  }

  return { uniqueTransactions, duplicateTransactions };
}

export function downloadSimpleImportTemplateWorkbook(): void {
  const wb = XLSX.utils.book_new();
  const headers = ['Tanggal', 'Uraian', 'Masuk', 'Keluar', 'Saluran'];
  const sampleRows = [
    ['2026-01-02', 'Alat dan bahan kebersihan bulan Januari 2026', 0, 2500000, 'Tunai'],
    ['2026-01-15', 'Pengadaan alat tulis kantor & kertas ujian', 0, 1850000, 'Tunai'],
    ['2026-02-05', 'Pemeliharaan AC Ruang Kelas', 0, 2100000, 'Tunai'],
    ['2026-03-10', 'Pencairan Dana BPOPP Triwulan 1 Tahun 2026', 70597000, 0, 'Bank'],
    ['2026-03-11', 'Pengambilan / Tarik Tunai dari Bank', 68597000, 0, 'Tarik Tunai'],
    ['2026-03-15', 'Pembayaran langganan internet sekolah (Non-Tunai)', 0, 2000000, 'Bank'],
  ];

  const wsMain = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
  wsMain['!cols'] = [
    { wch: 13 },
    { wch: 46 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMain, 'Masuk_Keluar');

  const guideRows: (string | number)[][] = [
    ['TEMPLATE IMPOR SEDERHANA BPOPP SMAMIO (CUKUP MASUK & KELUAR)'],
    ['Kolom', 'Cara Pengisian'],
    ['Tanggal', 'Format YYYY-MM-DD (cth: 2026-03-10) atau DD/MM/YYYY'],
    ['Uraian', 'Nama transaksi belanja, pencairan BPOPP, atau pengambilan dari bank'],
    ['Masuk', 'Isi nominal dana masuk (pencairan BPOPP / tarik tunai), atau 0 jika pengeluaran'],
    ['Keluar', 'Isi nominal pengeluaran / belanja, atau 0 jika penerimaan'],
    ['Saluran (Opsional)', 'Kosongkan untuk belanja Tunai biasa, isi "Bank" untuk Pencairan/Transfer Bank, atau "Tarik Tunai" untuk ambil uang dari Bank'],
    [],
    ['PENYESUAIAN OTOMATIS OLEH SISTEM:'],
    ['1. Nomor BKU & Kode Rekening', 'Diisi otomatis sesuai jenis belanja/penerimaan'],
    ['2. Rekap 14 Kolom, Realisasi & Inventaris', 'Dikelompokkan otomatis dari uraian transaksi'],
    ['3. Buku Kas Umum (BKU)', 'Mencatat Tunai & Bank mulai H+1 setelah Pengambilan Bank (bulan sebelum pencairan ditulis NIHIL)'],
    ['4. Buku Kas Tunai', 'Khusus uang fisik/tunai, otomatis mencatat Pinjam Majelis awal bulan & Pelunasan saat Tarik Tunai'],
  ];
  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 30 }, { wch: 76 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Petunjuk_Singkat');

  XLSX.writeFile(wb, 'Template_Sederhana_Masuk_Keluar_BPOPP.xlsx');
}

export function downloadImportTemplateWorkbook(
  accountCodes: { kode: string; uraian: string }[]
): void {
  const wb = XLSX.utils.book_new();
  const templateHeaders = [
    'Tanggal',
    'No Kode',
    'No Bukti',
    'Uraian',
    'Penerima',
    'Jenis',
    'Saluran',
    'Nominal',
    'Standar',
    'Kolom Rekap',
    'Jenis Belanja',
    'PPN',
    'PPh 21',
    'PPh 22',
    'PPh 23',
    'Sudah Disetor',
    'Inventaris',
    'Jumlah Unit',
  ];

  const sampleRows = [
    [
      '2026-04-02',
      '5.2.2.2.7.0.1',
      '024/',
      'Pembelian alat tulis dan kertas ujian',
      'Toko ATK Sejahtera',
      'pengeluaran',
      'tunai',
      1250000,
      '1.8',
      6,
      'barang_jasa',
      0,
      0,
      0,
      0,
      'Ya',
      'Tidak',
      0,
    ],
    [
      '2026-04-05',
      '5.2.3.01.01',
      '025/',
      'Pembelian 2 unit Proyektor LCD Kelas XI',
      'CV Media Edukasi',
      'pengeluaran',
      'bank',
      9500000,
      '1.5',
      12,
      'modal_alat',
      950000,
      0,
      142500,
      0,
      'Ya',
      'Ya',
      2,
    ],
  ];

  const wsTemplate = XLSX.utils.aoa_to_sheet([templateHeaders, ...sampleRows]);
  wsTemplate['!cols'] = [
    { wch: 13 },
    { wch: 16 },
    { wch: 12 },
    { wch: 36 },
    { wch: 24 },
    { wch: 14 },
    { wch: 10 },
    { wch: 14 },
    { wch: 10 },
    { wch: 13 },
    { wch: 15 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 14 },
    { wch: 11 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTemplate, 'Template_Transaksi');

  const guideRows: (string | number)[][] = [
    ['PANDUAN PENGISIAN TEMPLATE LENGKAP TRANSAKSI BPOPP SMAMIO'],
    ['Kolom', 'Nilai yang Didukung / Penjelasan'],
    ['Tanggal', 'Format YYYY-MM-DD (cth: 2026-04-02) atau DD/MM/YYYY'],
    ['No Bukti', 'Nomor BKU unik (cth: 024/, 025/, CAIR-01, TARIK-01). Duplikat otomatis terdeteksi saat impor.'],
    ['Jenis', 'pengeluaran | penerimaan | tarik_tunai'],
    ['Saluran', 'tunai | bank'],
    ['Standar', '1.1 s.d. 1.8 (Standar Nasional Pendidikan)'],
    ['Kolom Rekap', 'Angka 3 s.d. 14 sesuai Kolom Rekap BPOPP'],
    ['Jenis Belanja', 'pegawai | barang_jasa | modal_alat | modal_lainnya'],
    ['Sudah Disetor / Inventaris', 'Ya | Tidak'],
    [],
    ['DAFTAR KODE REKENING TERDAFTAR', 'Uraian'],
    ...accountCodes.map((a) => [a.kode, a.uraian]),
  ];
  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 28 }, { wch: 64 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Petunjuk_Isian');

  XLSX.writeFile(wb, 'Template_Lengkap_Transaksi_BPOPP_SMAMIO.xlsx');
}

const VALID_STANDAR_IDS = new Set<StandarNasionalId>([
  '1.1',
  '1.2',
  '1.3',
  '1.4',
  '1.5',
  '1.6',
  '1.7',
  '1.8',
]);

const VALID_JENIS_BELANJA = new Set<JenisBelanjaId>([
  'pegawai',
  'barang_jasa',
  'modal_alat',
  'modal_lainnya',
]);

function parseYesNo(raw: string, defaultVal: boolean): boolean {
  const s = raw.trim().toLowerCase();
  if (!s) return defaultVal;
  if (['ya', 'yes', 'true', '1', 'sudah', 'disetor'].includes(s)) return true;
  if (['tidak', 'no', 'false', '0', 'belum'].includes(s)) return false;
  return defaultVal;
}

export function extractTransactionsFromWorkbook(
  workbook: ImportedWorkbook,
  existingTransactions: BpoppTransaction[] = []
): BpoppTransaction[] {
  const extracted: BpoppTransaction[] = [];

  // Track max existing numeric BKU so auto-numbered imports without No. Bukti don't falsely collide
  let nextSeqExpense = 1;
  let nextSeqCair = 1;
  let nextSeqTarik = 1;
  let nextSeqPinjam = 1;
  let nextSeqLunas = 1;
  for (const ex of existingTransactions) {
    const numMatch = ex.nomorBku.match(/^(\d+)/);
    if (numMatch) {
      nextSeqExpense = Math.max(nextSeqExpense, parseInt(numMatch[1], 10) + 1);
    }
    const cairMatch = ex.nomorBku.match(/^CAIR-(\d+)/i);
    if (cairMatch) nextSeqCair = Math.max(nextSeqCair, parseInt(cairMatch[1], 10) + 1);
    const tarikMatch = ex.nomorBku.match(/^TARIK-(\d+)/i);
    if (tarikMatch) nextSeqTarik = Math.max(nextSeqTarik, parseInt(tarikMatch[1], 10) + 1);
    const pinjamMatch = ex.nomorBku.match(/^PINJAM-(\d+)/i);
    if (pinjamMatch) nextSeqPinjam = Math.max(nextSeqPinjam, parseInt(pinjamMatch[1], 10) + 1);
    const lunasMatch = ex.nomorBku.match(/^LUNAS-(\d+)/i);
    if (lunasMatch) nextSeqLunas = Math.max(nextSeqLunas, parseInt(lunasMatch[1], 10) + 1);
  }

  for (const sheet of workbook.sheets) {
    const sheetLower = sheet.name.toLowerCase();
    // Skip instruction/guide helper sheets so sample text isn't misread
    if (sheetLower.includes('petunjuk') || sheetLower.includes('panduan')) {
      continue;
    }

    let headerIdx = -1;
    let colTanggal = -1;
    let colKode = -1;
    let colBukti = -1;
    let colUraian = -1;
    let colPenerima = -1;
    let colJenis = -1;
    let colTerima = -1;
    let colKeluar = -1;
    let colNominal = -1;
    let colSaluran = -1;
    let colStandar = -1;
    let colKolom = -1;
    let colJenisBelanja = -1;
    let colPpn = -1;
    let colPph21 = -1;
    let colPph22 = -1;
    let colPph23 = -1;
    let colSudahSetor = -1;
    let colInventaris = -1;
    let colUnit = -1;

    for (let r = 0; r < Math.min(sheet.rows.length, 40); r++) {
      const row = sheet.rows[r];
      const texts = row.map((c) => c.formatted.toLowerCase().trim());
      const hasUraian = texts.findIndex(
        (t) => t.includes('uraian') || t.includes('keterangan') || t === 'transaksi'
      );
      const hasTanggal = texts.findIndex((t) => t.includes('tanggal') || t === 'tgl');
      const hasMasukKeluar = texts.some(
        (t) =>
          t.includes('masuk') ||
          t.includes('keluar') ||
          t.includes('penerimaan') ||
          t.includes('pengeluaran') ||
          t.includes('debet') ||
          t.includes('kredit') ||
          t.includes('nominal')
      );
      if (hasUraian !== -1 && (hasTanggal !== -1 || hasMasukKeluar || texts.some((t) => t.includes('kode')))) {
        headerIdx = r;
        colTanggal = hasTanggal;
        colUraian = hasUraian;
        colKode = texts.findIndex((t) => t.includes('kode') || t.includes('rekening'));
        colBukti = texts.findIndex(
          (t) => t.includes('bukti') || t.includes('bku') || t.includes('nomor')
        );
        colPenerima = texts.findIndex(
          (t) => t.includes('penerima') || t.includes('rekanan')
        );
        colJenis = texts.findIndex((t) => t === 'jenis' || t === 'tipe');
        colTerima = texts.findIndex(
          (t) =>
            t.includes('penerimaan') ||
            t.includes('debet') ||
            t.includes('debit') ||
            t.includes('masuk')
        );
        colKeluar = texts.findIndex(
          (t) =>
            t.includes('pengeluaran') ||
            t.includes('kredit') ||
            t.includes('keluar')
        );
        colNominal = texts.findIndex(
          (t) => t === 'jumlah' || t.includes('nominal') || t.includes('nilai')
        );
        colSaluran = texts.findIndex(
          (t) => t.includes('saluran') || t.includes('metode') || t.includes('kas/bank')
        );
        colStandar = texts.findIndex((t) => t.includes('standar'));
        colKolom = texts.findIndex((t) => t.includes('kolom'));
        colJenisBelanja = texts.findIndex((t) => t.includes('jenis belanja'));
        colPpn = texts.findIndex((t) => t === 'ppn');
        colPph21 = texts.findIndex((t) => t.includes('pph 21') || t === 'pph21');
        colPph22 = texts.findIndex((t) => t.includes('pph 22') || t === 'pph22');
        colPph23 = texts.findIndex((t) => t.includes('pph 23') || t === 'pph23');
        colSudahSetor = texts.findIndex((t) => t.includes('sudah disetor') || t === 'setor');
        colInventaris = texts.findIndex((t) => t.includes('inventaris'));
        colUnit = texts.findIndex((t) => t.includes('jumlah unit') || t === 'unit');
        break;
      }
    }

    if (headerIdx !== -1) {
      const safeSheetSlug = sheet.name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24);
      for (let r = headerIdx + 1; r < sheet.rows.length; r++) {
        const row = sheet.rows[r];
        const uraian = colUraian >= 0 ? row[colUraian]?.formatted.trim() : '';
        if (!uraian) continue;
        const lowerU = uraian.toLowerCase();
        if (
          lowerU.startsWith('jumlah') ||
          lowerU.startsWith('total') ||
          lowerU.startsWith('saldo') ||
          lowerU === 'nihil'
        ) {
          continue;
        }

        const rawTerima =
          colTerima >= 0
            ? parseIndonesianNumber(row[colTerima]?.value ?? row[colTerima]?.formatted)
            : 0;
        const rawKeluar =
          colKeluar >= 0
            ? parseIndonesianNumber(row[colKeluar]?.value ?? row[colKeluar]?.formatted)
            : 0;
        const rawNominal =
          colNominal >= 0
            ? parseIndonesianNumber(row[colNominal]?.value ?? row[colNominal]?.formatted)
            : 0;

        const nominal = rawKeluar > 0 ? rawKeluar : rawTerima > 0 ? rawTerima : rawNominal;
        if (nominal <= 0) continue;

        const rawJenis =
          colJenis >= 0 ? row[colJenis]?.formatted.toLowerCase().trim() : '';
        const rawSaluran =
          colSaluran >= 0 ? row[colSaluran]?.formatted.toLowerCase().trim() : '';

        const isTarikTunai =
          rawJenis === 'tarik_tunai' ||
          rawSaluran.includes('tarik') ||
          lowerU.includes('tarik tunai') ||
          lowerU.includes('pengambilan dari bank') ||
          lowerU.includes('ambil dari bank') ||
          lowerU.includes('ambil tunai') ||
          lowerU.includes('pemindahbukuan');

        const isReceiptRow =
          !isTarikTunai &&
          (rawJenis === 'penerimaan' ||
            rawJenis === 'masuk' ||
            (rawTerima > 0 && rawKeluar === 0));

        const jenis = isTarikTunai
          ? 'tarik_tunai'
          : isReceiptRow
            ? 'penerimaan'
            : 'pengeluaran';

        const isPinjamRow =
          jenis === 'penerimaan' &&
          (lowerU.includes('pinjam') ||
            lowerU.includes('majelis') ||
            lowerU.includes('yayasan') ||
            lowerU.includes('talangan'));
        const isLunasRow =
          jenis === 'pengeluaran' &&
          (lowerU.includes('pelunasan pinjam') ||
            lowerU.includes('pelunasan majelis') ||
            lowerU.includes('pelunasan yayasan') ||
            lowerU.includes('bayar pinjam'));

        let metode: 'tunai' | 'bank' = 'tunai';
        if (jenis === 'tarik_tunai') {
          metode = 'tunai';
        } else if (jenis === 'penerimaan') {
          if (rawSaluran.includes('tunai') && !rawSaluran.includes('non')) {
            metode = 'tunai';
          } else if (
            rawSaluran.includes('bank') ||
            (!isPinjamRow &&
              (lowerU.includes('pencairan') ||
                lowerU.includes('bpopp') ||
                lowerU.includes('bos') ||
                lowerU.includes('bank') ||
                lowerU.includes('transfer') ||
                lowerU.includes('rekening') ||
                lowerU.includes('dana masuk')))
          ) {
            metode = 'bank';
          } else if (!isPinjamRow && !rawSaluran) {
            // Standard receipt in Masuk column defaults to bank pencairan unless tagged tunai/pinjam
            metode = 'bank';
          }
        } else {
          // Pengeluaran
          if (
            rawSaluran.includes('bank') ||
            rawSaluran.includes('transfer') ||
            rawSaluran.includes('non') ||
            rawSaluran.includes('qris') ||
            sheetLower.includes('bank') ||
            lowerU.includes('non tunai') ||
            lowerU.includes('non-tunai') ||
            lowerU.includes('transfer bank') ||
            lowerU.includes('admin bank') ||
            lowerU.includes('cms')
          ) {
            metode = 'bank';
          } else {
            metode = 'tunai';
          }
        }

        const rawDate =
          colTanggal >= 0
            ? String(row[colTanggal]?.value ?? row[colTanggal]?.formatted ?? '')
            : '';
        const isoDate = parseFlexibleDate(rawDate);

        const cls = classifyImportedExpense(uraian);
        const rawStandar = (
          colStandar >= 0 ? row[colStandar]?.formatted.trim().replace(',', '.') : ''
        ) as StandarNasionalId;
        const parsedStandar = VALID_STANDAR_IDS.has(rawStandar)
          ? rawStandar
          : cls.standarNasional;

        const rawKolom =
          colKolom >= 0
            ? parseInt(String(row[colKolom]?.value ?? row[colKolom]?.formatted ?? ''), 10)
            : NaN;
        const parsedKolom: KomponenKolomId =
          Number.isInteger(rawKolom) && rawKolom >= 3 && rawKolom <= 14
            ? (rawKolom as KomponenKolomId)
            : cls.komponenKolom;

        const rawJenisBelanja = (
          colJenisBelanja >= 0 ? row[colJenisBelanja]?.formatted.trim().toLowerCase() : ''
        ) as JenisBelanjaId;
        const parsedJenisBelanja = VALID_JENIS_BELANJA.has(rawJenisBelanja)
          ? rawJenisBelanja
          : cls.jenisBelanja;

        const ppn =
          colPpn >= 0
            ? parseIndonesianNumber(row[colPpn]?.value ?? row[colPpn]?.formatted)
            : 0;
        const pph21 =
          colPph21 >= 0
            ? parseIndonesianNumber(row[colPph21]?.value ?? row[colPph21]?.formatted)
            : 0;
        const pph22 =
          colPph22 >= 0
            ? parseIndonesianNumber(row[colPph22]?.value ?? row[colPph22]?.formatted)
            : 0;
        const pph23 =
          colPph23 >= 0
            ? parseIndonesianNumber(row[colPph23]?.value ?? row[colPph23]?.formatted)
            : 0;
        const sudahDisetor =
          colSudahSetor >= 0
            ? parseYesNo(row[colSudahSetor]?.formatted || '', true)
            : true;

        const isInvFlag =
          colInventaris >= 0
            ? parseYesNo(row[colInventaris]?.formatted || '', cls.isInventaris)
            : cls.isInventaris;
        const unitCount =
          colUnit >= 0
            ? Math.max(
                1,
                parseIndonesianNumber(row[colUnit]?.value ?? row[colUnit]?.formatted) || 1
              )
            : 1;

        const explicitBukti = colBukti >= 0 ? row[colBukti]?.formatted.trim() : '';
        let autoNomorBku = explicitBukti;
        if (!autoNomorBku) {
          if (isPinjamRow) {
            autoNomorBku = `PINJAM-${String(nextSeqPinjam++).padStart(2, '0')}`;
          } else if (isLunasRow) {
            autoNomorBku = `LUNAS-${String(nextSeqLunas++).padStart(2, '0')}`;
          } else if (jenis === 'penerimaan' && metode === 'bank') {
            autoNomorBku = `CAIR-${String(nextSeqCair++).padStart(2, '0')}`;
          } else if (jenis === 'tarik_tunai') {
            autoNomorBku = `TARIK-${String(nextSeqTarik++).padStart(2, '0')}`;
          } else {
            autoNomorBku = `${String(nextSeqExpense++).padStart(3, '0')}/`;
          }
        }

        const explicitKode = colKode >= 0 ? row[colKode]?.formatted.trim() : '';
        const autoKode =
          explicitKode ||
          (isPinjamRow || isLunasRow
            ? ''
            : jenis === 'penerimaan'
              ? '4.1.1.01'
              : jenis === 'tarik_tunai'
                ? '1.1.1.01'
                : cls.kodeRekening);

        const explicitPenerima = colPenerima >= 0 ? row[colPenerima]?.formatted.trim() : '';
        const autoPenerima =
          explicitPenerima ||
          (jenis === 'penerimaan' || jenis === 'tarik_tunai'
            ? 'Bendahara SMAMIO'
            : cls.defaultPenerima);

        extracted.push({
          id: `imp-${safeSheetSlug}-${r}-${Date.now()}-${extracted.length}`,
          tanggal: isoDate,
          nomorBku: autoNomorBku,
          kodeRekening: autoKode,
          uraian,
          penerima: autoPenerima,
          terimaDari:
            isPinjamRow
              ? 'Majelis / Yayasan Muhammadiyah'
              : jenis === 'penerimaan' && metode === 'bank'
                ? 'Pemerintah Provinsi Jawa Timur (BPOPP)'
                : 'Kepala SMA Muhammadiyah 10 GKB Gresik',
          jenis,
          metode,
          nominal,
          pajak: {
            ppn,
            pph21,
            pph22,
            pph23,
            sudahDisetor,
          },
          standarNasional:
            jenis === 'pengeluaran' && !isLunasRow ? parsedStandar : undefined,
          komponenKolom:
            jenis === 'pengeluaran' && !isLunasRow ? parsedKolom : undefined,
          jenisBelanja:
            jenis === 'pengeluaran' && !isLunasRow ? parsedJenisBelanja : undefined,
          inventaris:
            jenis === 'pengeluaran' && !isLunasRow && isInvFlag
              ? {
                  isInventaris: true,
                  namaBarang: uraian,
                  jumlahUnit: unitCount,
                  hargaSatuan: Math.round(nominal / unitCount),
                }
              : undefined,
          catatan: `Diimpor & disesuaikan otomatis dari sheet "${sheet.name}"`,
        });
      }
      continue;
    }

    // Fallback for single Kwitansi sheets
    let nomorBku = '';
    let kodeRekening = '';
    let uraian = '';
    let terimaDari = '';
    let nominal = 0;

    for (const row of sheet.rows) {
      const nonEmpty = row.map((c) => c.formatted.trim()).filter((t) => t.length > 0);
      for (let i = 0; i < nonEmpty.length; i++) {
        const cellText = nonEmpty[i];
        const lower = cellText.toLowerCase();
        if (lower.includes('nomor bku') && nonEmpty[i + 1]) {
          nomorBku = nonEmpty[i + 1];
        } else if (lower.includes('kode rekening') && nonEmpty[i + 1]) {
          kodeRekening = nonEmpty[i + 1];
        } else if (lower.includes('terima dari') && nonEmpty[i + 1]) {
          terimaDari = nonEmpty[i + 1];
        } else if (lower.includes('untuk pembayaran') && nonEmpty[i + 1]) {
          uraian = nonEmpty[i + 1];
        } else if (/^rp\s*[\d.,]+$/i.test(cellText)) {
          const parsed = parseIndonesianNumber(cellText);
          if (parsed > 0) nominal = parsed;
        }
      }
    }

    if (uraian && nominal > 0) {
      const cls = classifyImportedExpense(uraian);
      const safeSlug = sheet.name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24);
      extracted.push({
        id: `imp-kwt-${safeSlug}-${Date.now()}-${extracted.length}`,
        tanggal: '2026-01-01',
        nomorBku: nomorBku || '01/',
        kodeRekening: kodeRekening || '5.2.2.2.7.0.1',
        uraian,
        penerima: "Sa'roni, M.Pd.",
        terimaDari: terimaDari || 'Kepala SMA Muhammadiyah 10 GKB Gresik',
        jenis: 'pengeluaran',
        metode: 'tunai',
        nominal,
        pajak: {
          ppn: 0,
          pph21: 0,
          pph22: 0,
          pph23: 0,
          sudahDisetor: true,
        },
        standarNasional: cls.standarNasional,
        komponenKolom: cls.komponenKolom,
        jenisBelanja: cls.jenisBelanja,
        catatan: `Diimpor dari Kwitansi sheet "${sheet.name}"`,
      });
    }
  }

  return extracted;
}

export function exportIntegratedWorkbook(
  state: BpoppState,
  selectedPeriod: string
): void {
  const wb = XLSX.utils.book_new();
  const { profile, cashCount } = state;
  const periodLabel = getMonthLabel(selectedPeriod);
  const heading = getUnifiedPeriodHeading(selectedPeriod, profile.tahunAnggaran);
  const bku = computeBkuLedger(state.transactions, selectedPeriod);
  const kas = computeBkpTunaiLedger(state.transactions, selectedPeriod);
  const bank = computeBkpBankLedger(state.transactions, selectedPeriod);
  const tax = computeTaxLedger(state.transactions, selectedPeriod);
  const inventaris = computeInventarisRows(state.transactions, selectedPeriod);
  const rekap = computeRekap14Columns(state, selectedPeriod);

  // 1. Cover
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['LAPORAN'],
      ['BIAYA PENUNJANG OPERASIONAL PENYELENGGARAAN PENDIDIKAN (BPOPP)'],
      [heading.line1],
      [heading.line2],
      [],
      ['Nama sekolah', profile.namaSekolah],
      ['NPSN', profile.npsn],
      ['Status sekolah', profile.statusSekolah],
      ['Alamat sekolah', profile.alamat],
      ['Kecamatan', profile.kecamatan],
      ['Kabupaten', profile.kabupaten],
      ['Provinsi', profile.provinsi],
    ]),
    'Cover'
  );

  // 2. Pengantar
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      [profile.namaSekolah],
      [profile.motto],
      [profile.alamat],
      [`E-mail : ${profile.email} Website : ${profile.website} NSS : ${profile.nss}`],
      [],
      ['SURAT PENGANTAR'],
      [`Nomor: ${profile.nomorPengantar}`],
      [],
      ['NO', 'ISI SURAT', 'BANYAKNYA', 'KETERANGAN'],
      [
        1,
        `Laporan Dana BPOPP ${profile.namaSekolah} ${heading.line1} ${heading.line2}`,
        '1 Berkas',
        'Dikirim dengan hormat.',
      ],
    ]),
    'Pengantar'
  );

  const bkuBodyRows =
    bku.rows.length > 0
      ? bku.rows.map((r) => [
          formatTanggalExcel(r.transaction.tanggal),
          r.transaction.kodeRekening,
          r.transaction.nomorBku,
          r.transaction.uraian,
          r.penerimaan,
          r.pengeluaran,
          r.saldo,
        ])
      : [['', '', '', 'NIHIL (Belum ada transaksi pencairan / pengeluaran pada periode ini)', 0, 0, bku.saldoAkhir]];

  // 3. BKU
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      [`BUKU KAS UMUM — ${profile.triwulan} TAHUN ${profile.tahunAnggaran}`],
      ['LEMBAGA', profile.namaSekolah],
      ['Tanggal', 'No Kode', 'No Bukti', 'Uraian', 'Penerimaan (Debit)', 'Pengeluaran (Kredit)', 'Saldo'],
      ['01 Jan ' + profile.tahunAnggaran, '', '', 'Saldo awal / dibawa dari halaman sebelumnya', bku.saldoAwalBulan, 0, bku.saldoAwalBulan],
      ...bkuBodyRows,
      ['', '', '', 'JUMLAH', bku.totalPenerimaanBulan + bku.saldoAwalBulan, bku.totalPengeluaranBulan, bku.saldoAkhir],
    ]),
    'BKU'
  );

  // 4. Kas
  const kasBodyRows =
    kas.rows.length > 0
      ? kas.rows.map((r) => [
          formatTanggalExcel(r.transaction.tanggal),
          r.transaction.kodeRekening,
          r.transaction.nomorBku,
          r.transaction.uraian,
          r.penerimaan,
          r.pengeluaran,
          r.saldo,
        ])
      : [['', '', '', 'NIHIL (Belum ada transaksi kas tunai pada periode ini)', 0, 0, kas.saldoAkhir]];

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      [`BUKU PEMBANTU KAS — ${profile.triwulan} TAHUN ${profile.tahunAnggaran}`],
      ['Tanggal', 'No Kode', 'No Bukti', 'Uraian', 'Penerimaan (Debit)', 'Pengeluaran (Kredit)', 'Saldo'],
      ['01 Jan ' + profile.tahunAnggaran, '', '', 'Saldo awal / dibawa dari halaman sebelumnya', kas.saldoAwalBulan, 0, kas.saldoAwalBulan],
      ...kasBodyRows,
      ['', '', '', 'JUMLAH', kas.totalDebetBulan + kas.saldoAwalBulan, kas.totalKreditBulan, kas.saldoAkhir],
    ]),
    'Kas'
  );

  // 5. Bank
  const bankBodyRows =
    bank.rows.length > 0
      ? bank.rows.map((r) => [
          formatTanggalExcel(r.transaction.tanggal),
          r.transaction.kodeRekening,
          r.transaction.nomorBku,
          r.transaction.uraian,
          r.penerimaan,
          r.pengeluaran,
          r.saldo,
        ])
      : [['', '', '', 'NIHIL (Belum ada mutasi bank pada periode ini)', 0, 0, bank.saldoAkhir]];

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      [`BUKU PEMBANTU BANK — ${profile.triwulan} TAHUN ${profile.tahunAnggaran}`],
      ['Tanggal', 'No Kode', 'No Bukti', 'Uraian', 'Penerimaan (Debit)', 'Pengeluaran (Kredit)', 'Saldo'],
      ['01 Jan ' + profile.tahunAnggaran, '', '', 'Saldo awal / dibawa dari halaman sebelumnya', bank.saldoAwalBulan, 0, bank.saldoAwalBulan],
      ...bankBodyRows,
      ['', '', '', 'JUMLAH', bank.totalDebetBulan + bank.saldoAwalBulan, bank.totalKreditBulan, bank.saldoAkhir],
    ]),
    'Bank'
  );

  // 6. Pajak
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      [`BUKU PEMBANTU PAJAK — ${periodLabel.toUpperCase()} TAHUN ${profile.tahunAnggaran}`],
      ['Tanggal', 'No Kode', 'No Bukti', 'Uraian', 'PPN', 'PPh 21', 'PPh 22', 'PPh 23', 'Pengeluaran (Kredit)', 'Saldo'],
      ...tax.rows.map((r) => [
        formatTanggalExcel(r.transaction.tanggal),
        r.transaction.kodeRekening,
        r.transaction.nomorBku,
        r.transaction.uraian,
        r.ppn,
        r.pph21,
        r.pph22,
        r.pph23,
        r.totalSetor,
        r.saldoPajak,
      ]),
      ['', '', '', 'JUMLAH', tax.totalPpn, tax.totalPph21, tax.totalPph22, tax.totalPph23, tax.totalSetor, tax.saldoBelumDisetor],
    ]),
    'Pajak'
  );

  // 7. Inventaris
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      [`REKAPITULASI PEMBELIAN BARANG INVENTARIS DI SEKOLAH TAHUN ${profile.tahunAnggaran}`],
      ['No', 'Nama Buku / Barang', 'Jumlah Unit', 'Jumlah Dana', 'Total Dana'],
      ...inventaris.rows.map((r) => [r.no, r.namaBarang, r.jumlahUnit, r.hargaSatuan, r.totalDana]),
      ['', 'TOTAL', '', '', inventaris.totalDana],
    ]),
    'Inventaris'
  );

  // 8. Rekap
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      [`REKAPITULASI REALISASI PENGGUNAAN BIAYA PENUNJANG OPERASIONAL (${profile.triwulan} ${profile.tahunAnggaran})`],
      ['No', 'Sekolah', ...KOMPONEN_BPOPP_COLUMNS.map((c) => c.label)],
      ...rekap.rows.map((r) => [
        r.standar.replace('.', ','),
        r.namaStandar,
        ...KOMPONEN_BPOPP_COLUMNS.map((c) => r.cols[c.id]),
      ]),
      ['', 'TOTAL', ...KOMPONEN_BPOPP_COLUMNS.map((c) => rekap.colTotals[c.id])],
    ]),
    'Rekap'
  );

  // 9. Realisasi
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['DAFTAR REALISASI PERTANGGUNGJAWABAN BPOPP SATDIKMEN NEGERI'],
      ['NO', 'LEMBAGA', 'Penerimaan', 'Belanja Pegawai', 'Belanja Barang dan Jasa', 'Belanja Modal Alat & Mesin', 'Belanja Modal Lainnya', 'Total', 'Sisa TU'],
      [
        1,
        profile.namaSekolah,
        rekap.penerimaanBpoppResmi,
        rekap.belanjaPegawai,
        rekap.belanjaBarangJasa,
        rekap.belanjaModalAlat,
        rekap.belanjaModalLainnya,
        rekap.grandTotal,
        rekap.penerimaanBpoppResmi - rekap.grandTotal,
      ],
    ]),
    'Realisasi'
  );

  // 10. Kwitansi
  const expenses = state.transactions.filter((t) => t.jenis === 'pengeluaran');
  const kwtRows: (string | number)[][] = [];
  expenses.forEach((tx, idx) => {
    if (idx > 0) kwtRows.push([], []);
    kwtRows.push(
      ['Tahun Anggaran', profile.tahunAnggaran, 'Nomor BKU', tx.nomorBku],
      ['Kode Rekening', tx.kodeRekening],
      ['K W I T A N S I'],
      ['Terima dari', tx.terimaDari || profile.terimaDariDefault],
      ['Banyak uang', formatTerbilang(tx.nominal)],
      ['Untuk pembayaran', tx.uraian],
      ['Jumlah', formatRupiah(tx.nominal, true)],
      ['Kepala Sekolah', profile.kepalaSekolah, 'Bendahara', profile.bendahara, 'Penerima', tx.penerima]
    );
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(kwtRows), 'Kuitansi');

  // 11. Rekonsiliasi
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      [`BERITA ACARA REKONSILIASI PENGGUNAAN DANA BPOPP (${profile.triwulan} ${profile.tahunAnggaran})`],
      ['PENERIMAAN BPOPP', 'PENGGUNAAN', 'SISA DANA', 'SALDO PER TRIWULAN'],
      [rekap.penerimaanBpoppResmi, rekap.grandTotal, rekap.penerimaanBpoppResmi - rekap.grandTotal, ''],
      [],
      ['1. Belanja pegawai', rekap.belanjaPegawai],
      ['2. Belanja barang dan jasa', rekap.belanjaBarangJasa],
      ['3. Belanja modal peralatan dan mesin', rekap.belanjaModalAlat],
      ['4. Belanja modal aset lainnya', rekap.belanjaModalLainnya],
    ]),
    'Rekonsiliasi'
  );

  // 12 & 13. Pemeriksaan & Register
  const totalUangTunai =
    (cashCount.pecahan100k || 0) * 100000 +
    (cashCount.pecahan50k || 0) * 50000 +
    (cashCount.pecahan20k || 0) * 20000 +
    (cashCount.pecahan10k || 0) * 10000 +
    (cashCount.pecahan5k || 0) * 5000 +
    (cashCount.pecahan2k || 0) * 2000 +
    (cashCount.uangLogam || 0);
  const saldoKasFisik =
    totalUangTunai + bank.saldoAkhir + (cashCount.uangMuka || 0) + tax.saldoBelumDisetor;

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['BERITA ACARA PENUTUPAN KAS'],
      ['a. Uang tunai', totalUangTunai],
      ['b. Saldo bank', bank.saldoAkhir],
      ['c. Uang muka kegiatan', cashCount.uangMuka || 0],
      ['d. Pajak belum disetor', tax.saldoBelumDisetor],
      ['e. Saldo kas', saldoKasFisik],
      ['- Saldo kas menurut BKU', bku.saldoAkhir],
      ['- Perbedaan', saldoKasFisik - bku.saldoAkhir],
    ]),
    'Pemeriksaan'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['REGISTER PENUTUPAN KAS'],
      ['Tanggal penutupan kas', formatTanggalIndonesia(cashCount.tanggalPenutupan)],
      ['Nama penutup kas', profile.bendahara],
      ['Saldo buku', bku.saldoAkhir],
      ['Saldo kas', saldoKasFisik],
      ['Selisih', saldoKasFisik - bku.saldoAkhir],
    ]),
    'Register'
  );

  // 14 & 15. Hadir & Honor (use active monthKey from first sheet or Jan)
  const yearNum = parseInt(profile.tahunAnggaran, 10) || 2026;
  const monthStr = /^\d{2}$/.test(selectedPeriod) ? selectedPeriod : '01';
  const monthInt = parseInt(monthStr, 10) || 1;
  const monthKey = `${yearNum}-${monthStr}`;
  const sheetData = state.monthlyAttendance[monthKey];
  const daysCount = getDaysInMonth(yearNum, monthInt);
  const dayCols = Array.from({ length: daysCount }, (_, i) => String(i + 1));

  const hadirRows: (string | number)[][] = [
    [`DAFTAR KEHADIRAN PTT & EKSTRA — ${getMonthLabel(monthStr).toUpperCase()} ${yearNum}`],
    ['No', 'Nama', 'Status', 'Efektif', ...dayCols, 'Hadir', 'S', 'I', 'A', '%'],
  ];
  const honorRows: (string | number)[][] = [
    [`TANDA TERIMA HONOR — ${getMonthLabel(monthStr).toUpperCase()} ${yearNum}`],
    ['No', 'Nama', 'Status / Pengajar', 'Skema', 'Hadir', 'Nominal', 'Jumlah Terima'],
  ];

  state.honorMembers.forEach((m, idx) => {
    const st = computeMemberMonthStats(
      m,
      sheetData?.records?.[m.id],
      yearNum,
      monthInt,
      state.holidays
    );
    hadirRows.push([
      idx + 1,
      m.nama,
      m.status,
      st.efektif,
      ...Array.from({ length: daysCount }, (_, dIdx) => st.days[dIdx + 1] || '0'),
      st.hadir,
      st.sakit,
      st.izin,
      st.alpha,
      `${st.pct}%`,
    ]);
    honorRows.push([
      idx + 1,
      m.nama,
      m.status,
      m.skema === 'bulanan' ? 'Bulanan' : 'Per Pertemuan',
      st.hadir,
      st.nominal,
      st.jumlahTerima,
    ]);
  });

  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(hadirRows), 'Hadir');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(honorRows), 'Honor_Cetak');

  XLSX.writeFile(
    wb,
    `Laporan_BPOPP_SMAMIO_15Sheet_${profile.tahunAnggaran}_${selectedPeriod}.xlsx`
  );
  // keep import of formatAngka used cleanly
  void formatAngka;
}
