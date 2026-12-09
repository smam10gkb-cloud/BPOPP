export type TransactionType = 'penerimaan' | 'pengeluaran' | 'tarik_tunai';
export type PaymentChannel = 'tunai' | 'bank';

export type StandarNasionalId =
  | '1.1'
  | '1.2'
  | '1.3'
  | '1.4'
  | '1.5'
  | '1.6'
  | '1.7'
  | '1.8';

export type KomponenKolomId = 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export type JenisBelanjaId =
  | 'pegawai'
  | 'barang_jasa'
  | 'modal_alat'
  | 'modal_lainnya';

export interface SchoolProfile {
  namaSekolah: string;
  motto: string;
  alamat: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  statusSekolah: string;
  email: string;
  website: string;
  nss: string;
  npsn: string;
  kota: string;
  tahunAnggaran: string;
  triwulan: string;
  kepalaSekolah: string;
  nipKepalaSekolah: string;
  bendahara: string;
  nipBendahara: string;
  kepalaCabdin: string;
  nipKepalaCabdin: string;
  terimaDariDefault: string;
  namaBank: string;
  nomorRekeningBank: string;
  nomorPengantar: string;
  nomorSptjm: string;
  skGubernurRekon: string;
  skGubernurBendahara: string;
  skSekolahBendahara: string;
  logoUrl: string;
}

export interface NotaAttachment {
  id: string;
  transactionId: string;
  fileName: string;
  dataUrl: string;
  uploadedAt: string;
}

export interface AccountCode {
  kode: string;
  uraian: string;
  komponenBpopp?: string;
  standarNasional?: StandarNasionalId;
  komponenKolom?: KomponenKolomId;
  jenisBelanja?: JenisBelanjaId;
  paguAnggaran: number;
}

export interface TaxBreakdown {
  ppn: number;
  pph21: number;
  pph22: number;
  pph23: number;
  sudahDisetor: boolean;
  tanggalSetor?: string;
  ntpn?: string;
}

export interface InventarisDetail {
  isInventaris: boolean;
  namaBarang?: string;
  jumlahUnit?: number;
  hargaSatuan?: number;
}

export interface BpoppTransaction {
  id: string;
  tanggal: string; // YYYY-MM-DD
  nomorBku: string; // e.g., "01/"
  kodeRekening: string;
  uraian: string;
  penerima: string;
  terimaDari?: string;
  jenis: TransactionType;
  metode: PaymentChannel;
  nominal: number;
  pajak: TaxBreakdown;
  standarNasional?: StandarNasionalId;
  komponenKolom?: KomponenKolomId;
  jenisBelanja?: JenisBelanjaId;
  inventaris?: InventarisDetail;
  catatan?: string;
}

export type HonorScheme = 'bulanan' | 'pertemuan';
export type AttendanceCode = '1' | '0' | 'S' | 'I' | 'A';

export interface HonorMember {
  id: string;
  nama: string;
  status: string; // e.g., "PTT", "Music", "Robotic", etc.
  skema: HonorScheme;
  nominal: number; // gaji bulanan (PTT) atau nominal per pertemuan (Ekstra)
  defaultPertemuan: number;
  routineDays?: number[]; // 1=Senin .. 6=Sabtu (0=Minggu)
}

export interface MonthlyAttendanceRecord {
  memberId: string;
  targetPertemuan: number; // e.g., 4 in July
  nominalOverride?: number;
  // Day number (1..31) -> '1' | '0' | 'S' | 'I' | 'A'
  days: Record<number, AttendanceCode>;
}

export interface MonthlyAttendanceSheet {
  monthKey: string; // e.g., "2026-01", "2026-07"
  records: Record<string, MonthlyAttendanceRecord>;
}

export interface CashCountState {
  pecahan100k: number;
  pecahan50k: number;
  pecahan20k: number;
  pecahan10k: number;
  pecahan5k: number;
  pecahan2k: number;
  uangLogam: number;
  uangMuka: number;
  tanggalPenutupan: string;
  penutupanSebelumnya: string;
}

export interface BpoppState {
  profile: SchoolProfile;
  accountCodes: AccountCode[];
  transactions: BpoppTransaction[];
  honorMembers: HonorMember[];
  monthlyAttendance: Record<string, MonthlyAttendanceSheet>;
  cashCount: CashCountState;
  holidays: string[]; // YYYY-MM-DD
}

export interface ImportedSheetCell {
  value: string | number | boolean | null;
  formatted: string;
  rowSpan: number;
  colSpan: number;
  hidden: boolean;
  isNumeric: boolean;
  align?: 'left' | 'center' | 'right';
  isBold?: boolean;
}

export interface ImportedSheetData {
  name: string;
  rows: ImportedSheetCell[][];
  colWidths: number[];
  totalRows: number;
  totalCols: number;
}

export interface ImportedWorkbook {
  fileName: string;
  uploadedAt: string;
  sheets: ImportedSheetData[];
}

export type ActiveTab =
  | 'dashboard'
  | 'transaksi'
  | 'cover'
  | 'pengantar'
  | 'bku'
  | 'kas'
  | 'bank'
  | 'pajak'
  | 'inventaris'
  | 'rekap'
  | 'realisasi'
  | 'kwitansi'
  | 'rekonsiliasi'
  | 'pemeriksaan'
  | 'register'
  | 'lampiran'
  | 'hadir'
  | 'honor'
  | 'cetak_semua'
  | 'excel'
  | 'pengaturan';
