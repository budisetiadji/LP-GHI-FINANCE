export type UserRole = 'admin' | 'bendahara' | 'pimpinan';

export type NavPage =
  | 'dashboard'
  | 'students'
  | 'payments'
  | 'invoices_list'
  | 'invoices_create'
  | 'invoices_unpaid'
  | 'invoices_partial'
  | 'invoices_paid'
  | 'invoices_overdue'
  | 'invoices_payments'
  | 'invoices_settings'
  | 'incomes'
  | 'expenses'
  | 'payroll'
  | 'cash'
  | 'accounting'
  | 'reports'
  | 'settings'
  | 'gas';

export interface InstitutionSettings {
  namaLembaga: string;
  namaAplikasi: string;
  subjudul: string;
  alamat: string;
  telepon: string;
  email: string;
  website: string;
  logoUrl: string;
  bankUtama: string;
  nomorRekening: string;
  atasNamaRekening: string;
  tahunBuku: number;
  namaPimpinan: string;
  namaBendahara: string;
  updatedAt?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface RoleAssignment {
  id?: string;
  email: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export type StudentGender = 'Laki-laki' | 'Perempuan';
export type StudentStatus = 'Aktif' | 'Lulus' | 'Cuti' | 'Nonaktif';

export interface Student {
  id: string;
  nis: string;
  nama: string;
  jenisKelamin: StudentGender;
  alamat: string;
  whatsapp: string;
  program: string;
  angkatan: string;
  tanggalMasuk: string;
  totalBiaya: number;
  status: StudentStatus;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
}

export interface Teacher {
  id: string;
  nama: string;
  mataPelajaran: string;
  tarifPerJam: number;
  whatsapp: string;
  aktif: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Staff {
  id: string;
  nama: string;
  jabatan: string;
  gajiPokok: number;
  tunjanganDefault: number;
  whatsapp: string;
  aktif: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type CashAccountType = 'kas' | 'bank' | 'lainnya';

export interface CashAccount {
  id: string;
  kode: string;
  nama: string;
  jenis: CashAccountType;
  nomorRekening: string;
  bankNama: string;
  saldoAwal: number;
  saldoBerjalan: number;
  coaKode: string;
  aktif: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type CoaType = 'aset' | 'kewajiban' | 'ekuitas' | 'pendapatan' | 'beban';
export type NormalBalance = 'debit' | 'kredit';

export interface ChartOfAccount {
  id?: string;
  kode: string;
  nama: string;
  tipe: CoaType;
  saldoNormal: NormalBalance;
  kategori: string;
  aktif: boolean;
}

export type TxStatus = 'sah' | 'dibatalkan';
export type PayrollStatus = 'belum_dibayar' | 'dibayar' | 'dibatalkan';
export type PaymentType = 'pendaftaran' | 'dp' | 'cicilan' | 'pelunasan';

export interface Income {
  id: string;
  nomorTransaksi: string;
  tanggal: string;
  kategori: string;
  sumber: string;
  keterangan: string;
  nominal: number;
  metodePembayaran: string;
  akunId: string;
  akunNama: string;
  coaKode: string;
  petugas: string;
  buktiRef: string;
  sumberModul: 'manual' | 'pembayaran_siswa';
  refId: string;
  journalId: string;
  status: TxStatus;
  alasanBatal?: string;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
}

export interface Expense {
  id: string;
  nomorTransaksi: string;
  tanggal: string;
  kategori: string;
  keterangan: string;
  nominal: number;
  metodePembayaran: string;
  akunId: string;
  akunNama: string;
  coaKode: string;
  penerima: string;
  petugas: string;
  buktiRef: string;
  sumberModul: 'manual' | 'honor_pengajar' | 'gaji_staf';
  refId: string;
  journalId: string;
  status: TxStatus;
  alasanBatal?: string;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
}

export interface StudentPayment {
  id: string;
  nomorKuitansi: string;
  studentId: string;
  studentNis: string;
  studentNama: string;
  program: string;
  angkatan: string;
  jenisPembayaran: PaymentType;
  tanggal: string;
  nominal: number;
  metodePembayaran: string;
  akunId: string;
  akunNama: string;
  keterangan: string;
  petugas: string;
  buktiRef: string;
  incomeId: string;
  journalId: string;
  invoiceId?: string;
  invoiceNomor?: string;
  status: TxStatus;
  alasanBatal?: string;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
}

export type InvoiceStatus =
  | 'DRAFT'
  | 'BELUM_LUNAS'
  | 'DIBAYAR_SEBAGIAN'
  | 'LUNAS'
  | 'JATUH_TEMPO'
  | 'DIBATALKAN';

export interface InvoiceItem {
  id: string;
  deskripsi: string;
  qty: number;
  harga: number;
  diskon: number;
  subtotal: number;
}

export interface Invoice {
  id: string;
  nomorInvoice: string;
  tahun: number;
  nomorUrut: number;
  tanggalInvoice: string;
  tanggalJatuhTempo: string;
  studentId: string;
  studentNis: string;
  studentNama: string;
  studentWhatsapp: string;
  program: string;
  angkatan: string;
  biayaPendidikan: number;
  uangPendaftaran: number;
  biayaPelatihan: number;
  biayaLainnya: number;
  totalBiaya: number;
  diskon: number;
  totalTagihan: number;
  totalPembayaran: number;
  sisaTagihan: number;
  status: InvoiceStatus;
  items: InvoiceItem[];
  catatan: string;
  alasanDuplikat?: string;
  alasanBatal?: string;
  dibuatOleh: string;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
}

export interface InvoicePayment {
  id: string;
  invoiceId: string;
  nomorInvoice: string;
  nomorKwitansi: string;
  studentId: string;
  studentNis: string;
  studentNama: string;
  program: string;
  angkatan: string;
  tanggalPembayaran: string;
  nominal: number;
  sisaSetelahBayar: number;
  metode: string;
  akunId: string;
  akunNama: string;
  petugas: string;
  keterangan: string;
  idempotencyKey: string;
  studentPaymentId: string;
  incomeId: string;
  journalId: string;
  statusTransaksi: TxStatus;
  alasanBatal?: string;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
}

export interface InvoiceSettings {
  prefix: string;
  receiptPrefix: string;
  defaultDueDays: number;
  defaultNotes: string;
  termsText: string;
  bankName: string;
  bankAccountNo: string;
  bankAccountHolder: string;
  signatoryName: string;
  signatoryTitle: string;
  autoMarkOverdue: boolean;
  updatedAt?: string;
}

export interface TeacherHonor {
  id: string;
  nomorTransaksi: string;
  teacherId: string;
  teacherNama: string;
  mataPelajaran: string;
  periode: string;
  jumlahJam: number;
  tarifPerJam: number;
  totalHonor: number;
  tanggalBayar: string;
  akunId: string;
  akunNama: string;
  metodePembayaran: string;
  status: PayrollStatus;
  expenseId: string;
  journalId: string;
  keterangan: string;
  alasanBatal?: string;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
}

export interface StaffSalary {
  id: string;
  nomorTransaksi: string;
  staffId: string;
  staffNama: string;
  jabatan: string;
  periode: string;
  gajiPokok: number;
  tunjangan: number;
  potongan: number;
  totalBayar: number;
  tanggalBayar: string;
  akunId: string;
  akunNama: string;
  metodePembayaran: string;
  status: PayrollStatus;
  expenseId: string;
  journalId: string;
  keterangan: string;
  alasanBatal?: string;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
}

export interface CashMutation {
  id: string;
  nomorTransaksi: string;
  tanggal: string;
  tipe: 'masuk' | 'keluar' | 'transfer';
  dariAkunId: string;
  dariAkunNama: string;
  keAkunId: string;
  keAkunNama: string;
  nominal: number;
  keterangan: string;
  refModul: string;
  refId: string;
  journalId: string;
  status: TxStatus;
  createdAt?: string;
  createdBy?: string;
}

export interface JournalLine {
  coaKode: string;
  coaNama: string;
  debit: number;
  kredit: number;
}

export interface JournalEntry {
  id: string;
  nomorJurnal: string;
  tanggal: string;
  keterangan: string;
  refModul: string;
  refId: string;
  totalDebit: number;
  totalKredit: number;
  status: 'sah' | 'koreksi' | 'dibatalkan';
  entries: JournalLine[];
  createdAt?: string;
  createdBy?: string;
}

export interface AuditLog {
  id: string;
  waktu: string;
  userId: string;
  userEmail: string;
  userName: string;
  userRole: string;
  aksi: string;
  modul: string;
  refId: string;
  ringkasan: string;
}

export interface AppDataState {
  settings: InstitutionSettings;
  invoiceSettings: InvoiceSettings;
  users: UserProfile[];
  roleAssignments: RoleAssignment[];
  students: Student[];
  teachers: Teacher[];
  staff: Staff[];
  cashAccounts: CashAccount[];
  coa: ChartOfAccount[];
  incomes: Income[];
  expenses: Expense[];
  studentPayments: StudentPayment[];
  invoices: Invoice[];
  invoicePayments: InvoicePayment[];
  teacherHonors: TeacherHonor[];
  staffSalaries: StaffSalary[];
  cashMutations: CashMutation[];
  journals: JournalEntry[];
  auditLogs: AuditLog[];
}

export const PRIMARY_SUPER_ADMIN_EMAIL = 'acehilman678@gmail.com';
export const SUPER_ADMIN_EMAILS: string[] = [
  'acehilman678@gmail.com',
  'budisetiadji4@gmail.com',
];
export const BOOTSTRAPPED_ADMIN_EMAIL = PRIMARY_SUPER_ADMIN_EMAIL;

export function isSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return SUPER_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export const DEFAULT_LOGO_PATH = '/assets/aistudio/logoghi_a1c4abba.png';

export function formatRupiah(amount: number): string {
  const n = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(n));
}

export function formatAngka(amount: number): string {
  const n = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(n));
}

export function formatTanggal(isoDate?: string): string {
  if (!isoDate) return '-';
  const datePart = isoDate.slice(0, 10);
  const parsed = new Date(datePart + 'T00:00:00');
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentMonthISO(): string {
  return todayISO().slice(0, 7);
}

export function emailToKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}_${Date.now()}_${rand}`;
}

export function generateTxNumber(prefix: string): string {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `${prefix}-${ym}-${rand}`;
}

export function roleLabel(role: UserRole): string {
  switch (role) {
    case 'admin':
      return 'Administrator';
    case 'bendahara':
      return 'Bendahara';
    case 'pimpinan':
      return 'Pimpinan';
  }
}

export function paymentTypeLabel(t: PaymentType): string {
  switch (t) {
    case 'pendaftaran':
      return 'Uang Pendaftaran';
    case 'dp':
      return 'DP (Uang Muka)';
    case 'cicilan':
      return 'Cicilan';
    case 'pelunasan':
      return 'Pelunasan';
  }
}

export function invoiceStatusLabel(s: InvoiceStatus): string {
  switch (s) {
    case 'DRAFT':
      return 'DRAFT';
    case 'BELUM_LUNAS':
      return 'BELUM LUNAS';
    case 'DIBAYAR_SEBAGIAN':
      return 'DIBAYAR SEBAGIAN';
    case 'LUNAS':
      return 'LUNAS';
    case 'JATUH_TEMPO':
      return 'JATUH TEMPO';
    case 'DIBATALKAN':
      return 'DIBATALKAN';
  }
}

export function resolveEffectiveInvoiceStatus(inv: Pick<Invoice, 'status' | 'totalTagihan' | 'totalPembayaran' | 'tanggalJatuhTempo'>, refDate = todayISO()): InvoiceStatus {
  if (inv.status === 'DRAFT' || inv.status === 'DIBATALKAN') return inv.status;
  const total = Math.max(0, Math.round(inv.totalTagihan));
  const paid = Math.max(0, Math.round(inv.totalPembayaran));
  if (total > 0 && paid >= total) return 'LUNAS';
  if (inv.tanggalJatuhTempo && inv.tanggalJatuhTempo.slice(0, 10) < refDate.slice(0, 10)) {
    return 'JATUH_TEMPO';
  }
  if (paid > 0) return 'DIBAYAR_SEBAGIAN';
  return 'BELUM_LUNAS';
}

export function safeExternalUrl(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href;
  } catch {
    return null;
  }
  return null;
}

export function terbilangRupiah(angka: number): string {
  const n = Math.floor(Math.abs(angka));
  if (n === 0) return 'Nol Rupiah';
  const satuan = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
  const convert = (x: number): string => {
    if (x < 12) return satuan[x];
    if (x < 20) return `${convert(x - 10)} Belas`;
    if (x < 100) return `${convert(Math.floor(x / 10))} Puluh ${convert(x % 10)}`.trim();
    if (x < 200) return `Seratus ${convert(x - 100)}`.trim();
    if (x < 1000) return `${convert(Math.floor(x / 100))} Ratus ${convert(x % 100)}`.trim();
    if (x < 2000) return `Seribu ${convert(x - 1000)}`.trim();
    if (x < 1000000) return `${convert(Math.floor(x / 1000))} Ribu ${convert(x % 1000)}`.trim();
    if (x < 1000000000) return `${convert(Math.floor(x / 1000000))} Juta ${convert(x % 1000000)}`.trim();
    if (x < 1000000000000) return `${convert(Math.floor(x / 1000000000))} Miliar ${convert(x % 1000000000)}`.trim();
    return `${convert(Math.floor(x / 1000000000000))} Triliun ${convert(x % 1000000000000)}`.trim();
  };
  return `${convert(n)} Rupiah`;
}
