const SATUAN = [
  '',
  'Satu',
  'Dua',
  'Tiga',
  'Empat',
  'Lima',
  'Enam',
  'Tujuh',
  'Delapan',
  'Sembilan',
  'Sepuluh',
  'Sebelas',
];

function terbilangAngka(n: number): string {
  const num = Math.floor(Math.abs(n));
  if (num === 0) return '';
  if (num < 12) return SATUAN[num];
  if (num < 20) return `${terbilangAngka(num - 10)} Belas`;
  if (num < 100) {
    const puluh = Math.floor(num / 10);
    const sisa = num % 10;
    return `${SATUAN[puluh]} Puluh${sisa > 0 ? ` ${terbilangAngka(sisa)}` : ''}`;
  }
  if (num < 200) {
    const sisa = num % 100;
    return `Seratus${sisa > 0 ? ` ${terbilangAngka(sisa)}` : ''}`;
  }
  if (num < 1000) {
    const ratus = Math.floor(num / 100);
    const sisa = num % 100;
    return `${SATUAN[ratus]} Ratus${sisa > 0 ? ` ${terbilangAngka(sisa)}` : ''}`;
  }
  if (num < 2000) {
    const sisa = num % 1000;
    return `Seribu${sisa > 0 ? ` ${terbilangAngka(sisa)}` : ''}`;
  }
  if (num < 1_000_000) {
    const ribu = Math.floor(num / 1000);
    const sisa = num % 1000;
    return `${terbilangAngka(ribu)} Ribu${sisa > 0 ? ` ${terbilangAngka(sisa)}` : ''}`;
  }
  if (num < 1_000_000_000) {
    const juta = Math.floor(num / 1_000_000);
    const sisa = num % 1_000_000;
    return `${terbilangAngka(juta)} Juta${sisa > 0 ? ` ${terbilangAngka(sisa)}` : ''}`;
  }
  if (num < 1_000_000_000_000) {
    const milyar = Math.floor(num / 1_000_000_000);
    const sisa = num % 1_000_000_000;
    return `${terbilangAngka(milyar)} Miliar${sisa > 0 ? ` ${terbilangAngka(sisa)}` : ''}`;
  }
  const triliun = Math.floor(num / 1_000_000_000_000);
  const sisa = num % 1_000_000_000_000;
  return `${terbilangAngka(triliun)} Triliun${sisa > 0 ? ` ${terbilangAngka(sisa)}` : ''}`;
}

export function formatTerbilang(nominal: number): string {
  const clean = Math.round(Math.abs(nominal));
  if (clean === 0) return 'Nol Rupiah';
  return `${terbilangAngka(clean).replace(/\s+/g, ' ').trim()} Rupiah`;
}

export function formatRupiah(nominal: number, withDecimals = true): string {
  const absVal = Math.abs(nominal);
  const formatted = new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: withDecimals ? 2 : 0,
    maximumFractionDigits: withDecimals ? 2 : 0,
  }).format(absVal);
  const prefix = nominal < 0 ? '-Rp ' : 'Rp ';
  return `${prefix}${formatted}`;
}

export function formatAngka(nominal: number, withDecimals = false): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: withDecimals ? 2 : 0,
    maximumFractionDigits: withDecimals ? 2 : 0,
  }).format(nominal);
}

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const BULAN_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export const BULAN_OPTIONS = BULAN_ID.map((label, idx) => ({
  value: String(idx + 1).padStart(2, '0'),
  label,
}));

export function formatTanggalIndonesia(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [year, month, day] = parts;
  const monthIdx = parseInt(month, 10) - 1;
  const monthName = BULAN_ID[monthIdx] || month;
  return `${day.padStart(2, '0')} ${monthName} ${year}`;
}

export function formatTanggalExcel(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [year, month, day] = parts;
  const monthIdx = parseInt(month, 10) - 1;
  const monthName = BULAN_SHORT[monthIdx] || month;
  return `${day.padStart(2, '0')} ${monthName} ${year}`;
}

export function formatTanggalShort(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [year, month, day] = parts;
  return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
}

export function getMonthKey(isoDate: string): string {
  if (!isoDate || isoDate.length < 7) return '';
  return isoDate.slice(5, 7);
}

export function getMonthLabel(monthKey: string): string {
  if (monthKey === 'all') return 'Semua Bulan (Januari – Desember)';
  if (monthKey === 'tw1') return 'Triwulan 1 (Januari – Maret)';
  if (monthKey === 'tw2') return 'Triwulan 2 (April – Juni)';
  if (monthKey === 'tw3') return 'Triwulan 3 (Juli – September)';
  if (monthKey === 'tw4') return 'Triwulan 4 (Oktober – Desember)';
  const idx = parseInt(monthKey, 10) - 1;
  return BULAN_ID[idx] || monthKey;
}

export function getDaysInMonth(year: number, monthIndex1Based: number): number {
  return new Date(year, monthIndex1Based, 0).getDate();
}

export function isSunday(year: number, monthIndex1Based: number, day: number): boolean {
  return new Date(year, monthIndex1Based - 1, day).getDay() === 0;
}

export function getLastDayOfMonthIso(year: number, monthIndex1Based: number): string {
  const days = getDaysInMonth(year, monthIndex1Based);
  return `${year}-${String(monthIndex1Based).padStart(2, '0')}-${String(days).padStart(2, '0')}`;
}
