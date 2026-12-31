import { ChartOfAccount, CashAccount, DEFAULT_LOGO_PATH, InstitutionSettings } from '../types';

export const DEFAULT_SETTINGS: InstitutionSettings = {
  namaLembaga: 'Grand Hospitality Institute',
  namaAplikasi: 'LP-GHI FINANCE',
  subjudul: 'Grand Hospitality Institute – Financial Management System',
  alamat: 'Jl. Hospitality Raya No. 1, Indonesia',
  telepon: '-',
  email: 'budisetiadji4@gmail.com',
  website: '',
  logoUrl: DEFAULT_LOGO_PATH,
  bankUtama: 'Bank Mandiri',
  nomorRekening: '-',
  atasNamaRekening: 'Grand Hospitality Institute',
  tahunBuku: new Date().getFullYear(),
  namaPimpinan: 'Direktur GHI',
  namaBendahara: 'Bendahara GHI',
};

export const INCOME_CATEGORIES: { label: string; coaKode: string }[] = [
  { label: 'Uang pendaftaran siswa', coaKode: '4101' },
  { label: 'Biaya pendidikan', coaKode: '4102' },
  { label: 'Biaya pelatihan', coaKode: '4103' },
  { label: 'Pendapatan kerja sama hotel', coaKode: '4201' },
  { label: 'Pendapatan pelatihan eksternal', coaKode: '4202' },
  { label: 'Pendapatan lainnya', coaKode: '4901' },
];

export const EXPENSE_CATEGORIES: { label: string; coaKode: string }[] = [
  { label: 'Honor pengajar', coaKode: '5101' },
  { label: 'Gaji staf', coaKode: '5102' },
  { label: 'ATK', coaKode: '5201' },
  { label: 'Listrik dan internet', coaKode: '5202' },
  { label: 'Sewa gedung', coaKode: '5203' },
  { label: 'Transportasi', coaKode: '5204' },
  { label: 'Konsumsi', coaKode: '5205' },
  { label: 'Peralatan pembelajaran', coaKode: '5206' },
  { label: 'Perawatan fasilitas', coaKode: '5207' },
  { label: 'Operasional kantor', coaKode: '5208' },
  { label: 'Pajak dan administrasi', coaKode: '5209' },
  { label: 'Pengeluaran lainnya', coaKode: '5901' },
];

export const TRAINING_PROGRAMS = [
  'Food & Beverage Service',
  'Culinary & Pastry Arts',
  'Front Office Management',
  'Housekeeping Operations',
  'Cruise Ship Hospitality',
  'Hotel Supervision & Management',
];

export const PAYMENT_METHODS = ['Tunai', 'Transfer Bank', 'QRIS', 'Virtual Account', 'Giro / Cek'];

export const DEFAULT_COA: ChartOfAccount[] = [
  { kode: '1101', nama: 'Kas Tunai', tipe: 'aset', saldoNormal: 'debit', kategori: 'Aset Lancar', aktif: true },
  { kode: '1102', nama: 'Bank Operasional', tipe: 'aset', saldoNormal: 'debit', kategori: 'Aset Lancar', aktif: true },
  { kode: '1103', nama: 'Bank Cadangan / Lainnya', tipe: 'aset', saldoNormal: 'debit', kategori: 'Aset Lancar', aktif: true },
  { kode: '1201', nama: 'Piutang Pendidikan Siswa', tipe: 'aset', saldoNormal: 'debit', kategori: 'Aset Lancar', aktif: true },
  { kode: '1301', nama: 'Peralatan & Inventaris', tipe: 'aset', saldoNormal: 'debit', kategori: 'Aset Tetap', aktif: true },
  { kode: '2101', nama: 'Utang Operasional', tipe: 'kewajiban', saldoNormal: 'kredit', kategori: 'Kewajiban Lancar', aktif: true },
  { kode: '2102', nama: 'Utang Honor & Gaji', tipe: 'kewajiban', saldoNormal: 'kredit', kategori: 'Kewajiban Lancar', aktif: true },
  { kode: '3101', nama: 'Modal / Ekuitas Awal Lembaga', tipe: 'ekuitas', saldoNormal: 'kredit', kategori: 'Ekuitas', aktif: true },
  { kode: '3201', nama: 'Surplus / Defisit Ditahan', tipe: 'ekuitas', saldoNormal: 'kredit', kategori: 'Ekuitas', aktif: true },
  { kode: '4101', nama: 'Pendapatan Uang Pendaftaran', tipe: 'pendapatan', saldoNormal: 'kredit', kategori: 'Pendapatan Pendidikan', aktif: true },
  { kode: '4102', nama: 'Pendapatan Biaya Pendidikan', tipe: 'pendapatan', saldoNormal: 'kredit', kategori: 'Pendapatan Pendidikan', aktif: true },
  { kode: '4103', nama: 'Pendapatan Biaya Pelatihan', tipe: 'pendapatan', saldoNormal: 'kredit', kategori: 'Pendapatan Pendidikan', aktif: true },
  { kode: '4201', nama: 'Pendapatan Kerja Sama Hotel', tipe: 'pendapatan', saldoNormal: 'kredit', kategori: 'Pendapatan Kerja Sama', aktif: true },
  { kode: '4202', nama: 'Pendapatan Pelatihan Eksternal', tipe: 'pendapatan', saldoNormal: 'kredit', kategori: 'Pendapatan Kerja Sama', aktif: true },
  { kode: '4901', nama: 'Pendapatan Lain-Lain', tipe: 'pendapatan', saldoNormal: 'kredit', kategori: 'Pendapatan Lainnya', aktif: true },
  { kode: '5101', nama: 'Beban Honor Pengajar', tipe: 'beban', saldoNormal: 'debit', kategori: 'Beban SDM', aktif: true },
  { kode: '5102', nama: 'Beban Gaji Staf', tipe: 'beban', saldoNormal: 'debit', kategori: 'Beban SDM', aktif: true },
  { kode: '5201', nama: 'Beban ATK', tipe: 'beban', saldoNormal: 'debit', kategori: 'Beban Operasional', aktif: true },
  { kode: '5202', nama: 'Beban Listrik dan Internet', tipe: 'beban', saldoNormal: 'debit', kategori: 'Beban Operasional', aktif: true },
  { kode: '5203', nama: 'Beban Sewa Gedung', tipe: 'beban', saldoNormal: 'debit', kategori: 'Beban Operasional', aktif: true },
  { kode: '5204', nama: 'Beban Transportasi', tipe: 'beban', saldoNormal: 'debit', kategori: 'Beban Operasional', aktif: true },
  { kode: '5205', nama: 'Beban Konsumsi', tipe: 'beban', saldoNormal: 'debit', kategori: 'Beban Operasional', aktif: true },
  { kode: '5206', nama: 'Beban Peralatan Pembelajaran', tipe: 'beban', saldoNormal: 'debit', kategori: 'Beban Operasional', aktif: true },
  { kode: '5207', nama: 'Beban Perawatan Fasilitas', tipe: 'beban', saldoNormal: 'debit', kategori: 'Beban Operasional', aktif: true },
  { kode: '5208', nama: 'Beban Operasional Kantor', tipe: 'beban', saldoNormal: 'debit', kategori: 'Beban Operasional', aktif: true },
  { kode: '5209', nama: 'Beban Pajak dan Administrasi', tipe: 'beban', saldoNormal: 'debit', kategori: 'Beban Operasional', aktif: true },
  { kode: '5901', nama: 'Beban Lain-Lain', tipe: 'beban', saldoNormal: 'debit', kategori: 'Beban Lainnya', aktif: true },
];

export const DEFAULT_CASH_ACCOUNTS: Omit<CashAccount, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'akun_kas_tunai',
    kode: 'KAS-01',
    nama: 'Kas Tunai Operasional',
    jenis: 'kas',
    nomorRekening: '',
    bankNama: '',
    saldoAwal: 0,
    saldoBerjalan: 0,
    coaKode: '1101',
    aktif: true,
  },
  {
    id: 'akun_bank_utama',
    kode: 'BANK-01',
    nama: 'Rekening Bank Operasional',
    jenis: 'bank',
    nomorRekening: '-',
    bankNama: 'Bank Mandiri',
    saldoAwal: 0,
    saldoBerjalan: 0,
    coaKode: '1102',
    aktif: true,
  },
];

export function getIncomeCoaKode(kategori: string): string {
  const found = INCOME_CATEGORIES.find((c) => c.label.toLowerCase() === kategori.toLowerCase());
  return found ? found.coaKode : '4901';
}

export function getExpenseCoaKode(kategori: string): string {
  const found = EXPENSE_CATEGORIES.find((c) => c.label.toLowerCase() === kategori.toLowerCase());
  return found ? found.coaKode : '5901';
}

export function getCoaName(coaList: ChartOfAccount[], kode: string): string {
  const found = coaList.find((c) => c.kode === kode) || DEFAULT_COA.find((c) => c.kode === kode);
  return found ? found.nama : `Akun ${kode}`;
}

export const INVOICE_PAYMENT_METHODS = ['Tunai', 'Transfer Bank', 'QRIS', 'Metode Lainnya'];

export const DEFAULT_INVOICE_SETTINGS = {
  prefix: 'INV/LP-GHI',
  receiptPrefix: 'KWT/LP-GHI',
  defaultDueDays: 14,
  defaultNotes: 'Mohon lakukan pembayaran sebelum tanggal jatuh tempo dan cantumkan nomor invoice pada berita transfer.',
  termsText: '1. Pembayaran sah apabila diterima di rekening resmi lembaga atau melalui petugas berwenang.\n2. Kwitansi resmi diterbitkan otomatis untuk setiap pembayaran yang diterima.\n3. Nomor invoice yang sudah diterbitkan tidak dapat digunakan ulang.',
  bankName: 'Bank Mandiri',
  bankAccountNo: '-',
  bankAccountHolder: 'Grand Hospitality Institute',
  signatoryName: 'Bendahara GHI',
  signatoryTitle: 'Petugas Keuangan',
  autoMarkOverdue: true,
};
