import {
  collection,
  doc,
  getDocs,
  increment,
  limit,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AuditLog,
  CashAccount,
  CashMutation,
  ChartOfAccount,
  Invoice,
  InvoiceItem,
  InvoicePayment,
  InvoiceSettings,
  InvoiceStatus,
  JournalEntry,
  JournalLine,
  PaymentType,
  Student,
  generateId,
  generateTxNumber,
  resolveEffectiveInvoiceStatus,
  todayISO,
} from '../types';
import { getCoaName } from '../data/defaults';
import { Actor } from './financeService';

function nowISO(): string {
  return new Date().toISOString();
}

function addDaysISO(dateISO: string, days: number): string {
  const base = new Date(`${dateISO.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(base.getTime())) return todayISO();
  base.setDate(base.getDate() + Math.max(0, Math.round(days)));
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function defaultDueDate(tanggalInvoice: string, invSettings: InvoiceSettings): string {
  return addDaysISO(tanggalInvoice, invSettings.defaultDueDays || 14);
}

export function formatInvoiceNumber(prefix: string, tahun: number, seq: number): string {
  const cleanPrefix = (prefix || 'INV/LP-GHI').trim().replace(/\/+$/, '');
  return `${cleanPrefix}/${tahun}/${String(seq).padStart(3, '0')}`;
}

export function formatReceiptNumber(prefix: string, tahun: number, seq: number): string {
  const cleanPrefix = (prefix || 'KWT/LP-GHI').trim().replace(/\/+$/, '');
  return `${cleanPrefix}/${tahun}/${String(seq).padStart(3, '0')}`;
}

export function sanitizeIdempotencyKey(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  return cleaned || generateId('IDEM');
}

export interface InvoiceAmountsInput {
  biayaPendidikan: number;
  uangPendaftaran: number;
  biayaPelatihan: number;
  biayaLainnya: number;
  diskon: number;
  catatanBiayaLainnya?: string;
}

export function computeInvoiceTotals(input: InvoiceAmountsInput): {
  biayaPendidikan: number;
  uangPendaftaran: number;
  biayaPelatihan: number;
  biayaLainnya: number;
  totalBiaya: number;
  diskon: number;
  totalTagihan: number;
  items: InvoiceItem[];
} {
  const bp = Math.max(0, Math.round(Number(input.biayaPendidikan) || 0));
  const up = Math.max(0, Math.round(Number(input.uangPendaftaran) || 0));
  const bt = Math.max(0, Math.round(Number(input.biayaPelatihan) || 0));
  const bl = Math.max(0, Math.round(Number(input.biayaLainnya) || 0));
  const disc = Math.max(0, Math.round(Number(input.diskon) || 0));

  const totalBiaya = bp + up + bt + bl;
  if (disc > totalBiaya) {
    throw new Error('Diskon tidak boleh melebihi total biaya tagihan.');
  }
  const totalTagihan = totalBiaya - disc;

  const items: InvoiceItem[] = [];
  if (bp > 0) items.push({ id: 'ITM_PENDIDIKAN', deskripsi: 'Biaya Pendidikan', qty: 1, harga: bp, diskon: 0, subtotal: bp });
  if (up > 0) items.push({ id: 'ITM_PENDAFTARAN', deskripsi: 'Uang Pendaftaran', qty: 1, harga: up, diskon: 0, subtotal: up });
  if (bt > 0) items.push({ id: 'ITM_PELATIHAN', deskripsi: 'Biaya Pelatihan', qty: 1, harga: bt, diskon: 0, subtotal: bt });
  if (bl > 0) {
    items.push({
      id: 'ITM_LAINNYA',
      deskripsi: (input.catatanBiayaLainnya || 'Biaya Lainnya').trim().slice(0, 120),
      qty: 1,
      harga: bl,
      diskon: 0,
      subtotal: bl,
    });
  }
  if (disc > 0 && items.length > 0) {
    // Store discount proportionally on the summary row reference; item total minus invoice.diskon = totalTagihan
    items[items.length - 1] = {
      ...items[items.length - 1],
      diskon: Math.min(disc, items[items.length - 1].harga),
      subtotal: Math.max(0, items[items.length - 1].harga - Math.min(disc, items[items.length - 1].harga)),
    };
  }

  return {
    biayaPendidikan: bp,
    uangPendaftaran: up,
    biayaPelatihan: bt,
    biayaLainnya: bl,
    totalBiaya,
    diskon: disc,
    totalTagihan,
    items,
  };
}

function makeAudit(actor: Actor, aksi: string, modul: string, refId: string, ringkasan: string): Omit<AuditLog, 'id'> {
  return {
    waktu: nowISO(),
    userId: actor.uid,
    userEmail: actor.email,
    userName: actor.displayName,
    userRole: actor.role,
    aksi: aksi.slice(0, 60),
    modul: modul.slice(0, 60),
    refId: refId.slice(0, 128),
    ringkasan: ringkasan.slice(0, 500),
  };
}

function assertBalanced(entries: JournalLine[]): { totalDebit: number; totalKredit: number } {
  const totalDebit = Math.round(entries.reduce((sum, e) => sum + (Number(e.debit) || 0), 0));
  const totalKredit = Math.round(entries.reduce((sum, e) => sum + (Number(e.kredit) || 0), 0));
  if (totalDebit <= 0 || totalDebit !== totalKredit) {
    throw new Error(`Jurnal tidak seimbang (Debit: ${totalDebit}, Kredit: ${totalKredit}).`);
  }
  return { totalDebit, totalKredit };
}

export async function saveInvoiceSettings(settings: InvoiceSettings, actor: Actor): Promise<void> {
  if (actor.role !== 'admin') {
    throw new Error('Hanya Administrator yang dapat mengubah pengaturan invoice.');
  }
  const cleanDue = Math.max(1, Math.min(365, Math.round(Number(settings.defaultDueDays) || 14)));
  const ts = nowISO();
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'settings', 'invoice'), {
      prefix: (settings.prefix || 'INV/LP-GHI').trim().slice(0, 30),
      receiptPrefix: (settings.receiptPrefix || 'KWT/LP-GHI').trim().slice(0, 30),
      defaultDueDays: cleanDue,
      defaultNotes: (settings.defaultNotes || '').trim().slice(0, 600),
      termsText: (settings.termsText || '').trim().slice(0, 800),
      bankName: (settings.bankName || '').trim().slice(0, 120),
      bankAccountNo: (settings.bankAccountNo || '').trim().slice(0, 60),
      bankAccountHolder: (settings.bankAccountHolder || '').trim().slice(0, 160),
      signatoryName: (settings.signatoryName || '').trim().slice(0, 120),
      signatoryTitle: (settings.signatoryTitle || '').trim().slice(0, 120),
      autoMarkOverdue: Boolean(settings.autoMarkOverdue),
      updatedAt: ts,
    });
    batch.set(
      doc(db, 'auditLogs', generateId('LOG')),
      makeAudit(actor, 'UPDATE', 'Pengaturan Invoice', 'invoice', 'Memperbarui konfigurasi penomoran, jatuh tempo, dan rekening invoice')
    );
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/invoice');
  }
}

export function previewNextInvoiceNumber(invoices: Invoice[], tanggalInvoice: string, prefix: string): string {
  const yearStr = (tanggalInvoice || todayISO()).slice(0, 4);
  const tahun = Number(yearStr) || new Date().getFullYear();
  const maxUsed = invoices
    .filter((i) => i.tahun === tahun)
    .reduce((max, i) => Math.max(max, Number(i.nomorUrut) || 0), 0);
  return formatInvoiceNumber(prefix, tahun, maxUsed + 1);
}

/**
 * Membuat Invoice baru secara atomik dengan counter tahunan.
 * PENTING: Invoice yang diterbitkan BELUM dicatat sebagai pemasukan kas atau jurnal.
 */
export async function createInvoice(
  input: {
    student: Student;
    tanggalInvoice: string;
    tanggalJatuhTempo: string;
    initialStatus: 'DRAFT' | 'BELUM_LUNAS';
    amounts: InvoiceAmountsInput;
    catatan: string;
    allowDuplicateOverride?: boolean;
    alasanDuplikat?: string;
  },
  existingInvoices: Invoice[],
  invSettings: InvoiceSettings,
  actor: Actor
): Promise<Invoice> {
  if (actor.role !== 'admin' && actor.role !== 'bendahara') {
    throw new Error('Anda tidak memiliki hak akses untuk membuat invoice.');
  }
  const totals = computeInvoiceTotals(input.amounts);
  if (totals.items.length === 0 || totals.totalTagihan <= 0) {
    throw new Error('Total tagihan invoice harus lebih dari Rp0.');
  }
  if (!input.tanggalInvoice || !input.tanggalJatuhTempo) {
    throw new Error('Tanggal invoice dan tanggal jatuh tempo wajib diisi.');
  }

  // Pencegahan duplikasi invoice untuk tagihan pendidikan siswa yang sama
  const activeSameStudent = existingInvoices.find(
    (inv) =>
      inv.studentId === input.student.id &&
      inv.status !== 'DIBATALKAN' &&
      inv.totalTagihan === totals.totalTagihan
  );
  if (activeSameStudent) {
    if (!input.allowDuplicateOverride) {
      throw new Error(
        `Siswa ${input.student.nama} sudah memiliki invoice aktif ${activeSameStudent.nomorInvoice} dengan nominal sama. Centang persetujuan duplikat oleh Admin jika tetap ingin membuat invoice baru.`
      );
    }
    if (actor.role !== 'admin') {
      throw new Error('Hanya Administrator yang dapat menyetujui pembuatan invoice duplikat untuk tagihan yang sama.');
    }
    if (!(input.alasanDuplikat || '').trim()) {
      throw new Error('Alasan pembuatan invoice tambahan wajib diisi.');
    }
  }

  const tahun = Number(input.tanggalInvoice.slice(0, 4)) || new Date().getFullYear();
  const counterId = `INV_${tahun}`;
  const invoiceId = generateId('INV');
  const maxExisting = existingInvoices
    .filter((i) => i.tahun === tahun)
    .reduce((max, i) => Math.max(max, Number(i.nomorUrut) || 0), 0);
  const ts = nowISO();

  const resolvedStatus: InvoiceStatus =
    input.initialStatus === 'DRAFT'
      ? 'DRAFT'
      : input.tanggalJatuhTempo < todayISO()
      ? 'JATUH_TEMPO'
      : 'BELUM_LUNAS';

  try {
    const created = await runTransaction(db, async (tx) => {
      const counterRef = doc(db, 'invoiceCounters', counterId);
      const counterSnap = await tx.get(counterRef);
      const currentLast = counterSnap.exists() ? Number(counterSnap.data().lastNumber) || 0 : 0;
      const nextSeq = Math.max(currentLast, maxExisting) + 1;
      const nomorInvoice = formatInvoiceNumber(invSettings.prefix, tahun, nextSeq);

      tx.set(counterRef, {
        prefix: (invSettings.prefix || 'INV/LP-GHI').trim().slice(0, 30),
        tahun,
        lastNumber: nextSeq,
        updatedAt: ts,
      });

      const invoiceData: Omit<Invoice, 'id'> = {
        nomorInvoice,
        tahun,
        nomorUrut: nextSeq,
        tanggalInvoice: input.tanggalInvoice,
        tanggalJatuhTempo: input.tanggalJatuhTempo,
        studentId: input.student.id,
        studentNis: input.student.nis,
        studentNama: input.student.nama,
        studentWhatsapp: input.student.whatsapp || '',
        program: input.student.program,
        angkatan: input.student.angkatan,
        biayaPendidikan: totals.biayaPendidikan,
        uangPendaftaran: totals.uangPendaftaran,
        biayaPelatihan: totals.biayaPelatihan,
        biayaLainnya: totals.biayaLainnya,
        totalBiaya: totals.totalBiaya,
        diskon: totals.diskon,
        totalTagihan: totals.totalTagihan,
        totalPembayaran: 0,
        sisaTagihan: totals.totalTagihan,
        status: resolvedStatus,
        items: totals.items,
        catatan: (input.catatan || '').trim().slice(0, 600),
        ...(input.alasanDuplikat?.trim() ? { alasanDuplikat: input.alasanDuplikat.trim().slice(0, 300) } : {}),
        dibuatOleh: actor.displayName.slice(0, 120),
        createdAt: ts,
        updatedAt: ts,
        createdBy: actor.uid,
      };

      tx.set(doc(db, 'invoices', invoiceId), invoiceData);
      tx.set(
        doc(db, 'auditLogs', generateId('LOG')),
        makeAudit(
          actor,
          resolvedStatus === 'DRAFT' ? 'BUAT_DRAFT_INVOICE' : 'TERBIT_INVOICE',
          'Invoice',
          invoiceId,
          `Membuat invoice ${nomorInvoice} untuk ${input.student.nama} sebesar ${totals.totalTagihan} (${resolvedStatus})`
        )
      );

      return { id: invoiceId, ...invoiceData };
    });
    return created;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `invoices/${invoiceId}`);
  }
}

export async function updateInvoiceDraft(
  invoice: Invoice,
  input: {
    tanggalInvoice: string;
    tanggalJatuhTempo: string;
    amounts: InvoiceAmountsInput;
    catatan: string;
    publishNow?: boolean;
  },
  actor: Actor
): Promise<void> {
  if (actor.role !== 'admin' && actor.role !== 'bendahara') {
    throw new Error('Anda tidak memiliki hak akses untuk mengedit draft invoice.');
  }
  if (invoice.status !== 'DRAFT') {
    throw new Error('Hanya invoice berstatus DRAFT yang dapat diedit.');
  }
  const totals = computeInvoiceTotals(input.amounts);
  if (totals.items.length === 0 || totals.totalTagihan <= 0) {
    throw new Error('Total tagihan invoice harus lebih dari Rp0.');
  }
  const ts = nowISO();
  const nextStatus: InvoiceStatus = input.publishNow
    ? input.tanggalJatuhTempo < todayISO()
      ? 'JATUH_TEMPO'
      : 'BELUM_LUNAS'
    : 'DRAFT';

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'invoices', invoice.id), {
      tanggalInvoice: input.tanggalInvoice,
      tanggalJatuhTempo: input.tanggalJatuhTempo,
      biayaPendidikan: totals.biayaPendidikan,
      uangPendaftaran: totals.uangPendaftaran,
      biayaPelatihan: totals.biayaPelatihan,
      biayaLainnya: totals.biayaLainnya,
      totalBiaya: totals.totalBiaya,
      diskon: totals.diskon,
      totalTagihan: totals.totalTagihan,
      sisaTagihan: Math.max(0, totals.totalTagihan - invoice.totalPembayaran),
      status: nextStatus,
      items: totals.items,
      catatan: (input.catatan || '').trim().slice(0, 600),
      updatedAt: ts,
    });
    batch.set(
      doc(db, 'auditLogs', generateId('LOG')),
      makeAudit(
        actor,
        input.publishNow ? 'TERBIT_INVOICE' : 'EDIT_DRAFT_INVOICE',
        'Invoice',
        invoice.id,
        `${input.publishNow ? 'Menerbitkan' : 'Memperbarui draft'} invoice ${invoice.nomorInvoice} (${totals.totalTagihan})`
      )
    );
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `invoices/${invoice.id}`);
  }
}

export async function publishInvoice(invoice: Invoice, actor: Actor): Promise<void> {
  if (actor.role !== 'admin' && actor.role !== 'bendahara') {
    throw new Error('Anda tidak memiliki hak akses untuk menerbitkan invoice.');
  }
  if (invoice.status !== 'DRAFT') {
    throw new Error('Invoice sudah diterbitkan atau tidak berstatus DRAFT.');
  }
  const nextStatus: InvoiceStatus =
    invoice.tanggalJatuhTempo < todayISO() ? 'JATUH_TEMPO' : 'BELUM_LUNAS';
  const ts = nowISO();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'invoices', invoice.id), { status: nextStatus, updatedAt: ts });
    batch.set(
      doc(db, 'auditLogs', generateId('LOG')),
      makeAudit(actor, 'TERBIT_INVOICE', 'Invoice', invoice.id, `Menerbitkan invoice ${invoice.nomorInvoice} menjadi ${nextStatus}`)
    );
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `invoices/${invoice.id}`);
  }
}

export async function cancelInvoice(invoice: Invoice, alasan: string, actor: Actor): Promise<void> {
  if (actor.role !== 'admin') {
    throw new Error('Hanya Administrator yang berwenang membatalkan invoice.');
  }
  if (invoice.status === 'DIBATALKAN') {
    throw new Error('Invoice sudah dibatalkan sebelumnya.');
  }
  if (invoice.totalPembayaran > 0) {
    throw new Error(
      'Invoice ini sudah memiliki pembayaran sah. Batalkan seluruh pembayaran terkait terlebih dahulu agar saldo kas & jurnal tetap konsisten.'
    );
  }
  const reason = (alasan || '').trim().slice(0, 300) || 'Dibatalkan oleh Administrator';
  const ts = nowISO();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'invoices', invoice.id), {
      status: 'DIBATALKAN',
      alasanBatal: reason,
      updatedAt: ts,
    });
    batch.set(
      doc(db, 'auditLogs', generateId('LOG')),
      makeAudit(actor, 'BATAL_INVOICE', 'Invoice', invoice.id, `Membatalkan invoice ${invoice.nomorInvoice} – Alasan: ${reason}`)
    );
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `invoices/${invoice.id}`);
  }
}

export async function syncOverdueInvoiceStatuses(invoices: Invoice[], actor: Actor): Promise<number> {
  if (actor.role !== 'admin' && actor.role !== 'bendahara') return 0;
  const toUpdate = invoices.filter((inv) => {
    const effective = resolveEffectiveInvoiceStatus(inv);
    return effective !== inv.status && inv.status !== 'DRAFT' && inv.status !== 'DIBATALKAN';
  });
  if (toUpdate.length === 0) return 0;
  const ts = nowISO();
  try {
    const batch = writeBatch(db);
    for (const inv of toUpdate) {
      const next = resolveEffectiveInvoiceStatus(inv);
      batch.update(doc(db, 'invoices', inv.id), { status: next, updatedAt: ts });
    }
    batch.set(
      doc(db, 'auditLogs', generateId('LOG')),
      makeAudit(actor, 'SYNC_STATUS_INVOICE', 'Invoice', 'batch', `Memperbarui status otomatis untuk ${toUpdate.length} invoice`)
    );
    await batch.commit();
    return toUpdate.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'invoices');
  }
}

/**
 * Mencatat pembayaran bertahap untuk Invoice secara ATOMIK & IDEMPOTEN:
 * 1. Validasi idempotency key (mencegah pencatatan ganda saat klik ganda/retry)
 * 2. Update Invoice (totalPembayaran, sisaTagihan, status otomatis)
 * 3. Simpan Pembayaran_Invoice (kwitansi resmi KWT/LP-GHI/TAHUN/NOMOR)
 * 4. Simpan StudentPayment (terhubung invoiceId, tidak terduplikasi)
 * 5. Catat Pemasukan SATU KALI (ID deterministik INC_{paymentId})
 * 6. Catat Mutasi Kas SATU KALI (ID deterministik MUT_{paymentId})
 * 7. Buat Jurnal Umum seimbang SATU KALI (ID deterministik JRN_{paymentId})
 * 8. Update saldo Akun Kas/Bank
 * 9. Simpan Audit Log
 */
export async function saveInvoicePayment(
  input: {
    invoiceId: string;
    tanggalPembayaran: string;
    nominal: number;
    metode: string;
    akun: CashAccount;
    petugas: string;
    keterangan: string;
    idempotencyKey: string;
  },
  coaList: ChartOfAccount[],
  invSettings: InvoiceSettings,
  actor: Actor
): Promise<{ payment: InvoicePayment; updatedInvoice: Invoice; alreadyProcessed: boolean }> {
  if (actor.role !== 'admin' && actor.role !== 'bendahara') {
    throw new Error('Anda tidak memiliki hak akses untuk mencatat pembayaran invoice.');
  }
  const nominal = Math.round(Number(input.nominal));
  if (!Number.isFinite(nominal) || nominal <= 0) {
    throw new Error('Jumlah pembayaran harus berupa angka positif lebih dari Rp0.');
  }
  const idemKey = sanitizeIdempotencyKey(input.idempotencyKey);
  const paymentId = `INVP_${idemKey}`;
  const incomeId = `INC_${paymentId}`;
  const mutId = `MUT_${paymentId}`;
  const journalId = `JRN_${paymentId}`;
  const tahun = Number((input.tanggalPembayaran || todayISO()).slice(0, 4)) || new Date().getFullYear();
  const kwtCounterId = `KWT_${tahun}`;
  const ts = nowISO();

  try {
    const result = await runTransaction(db, async (tx) => {
      const paymentRef = doc(db, 'invoicePayments', paymentId);
      const existingPaySnap = await tx.get(paymentRef);
      const invoiceRef = doc(db, 'invoices', input.invoiceId);
      const invSnap = await tx.get(invoiceRef);

      if (!invSnap.exists()) {
        throw new Error('Invoice tidak ditemukan di database.');
      }
      const invData = { id: invSnap.id, ...(invSnap.data() as Omit<Invoice, 'id'>) };

      // Idempotency guard: if this exact payment request was already committed, do NOT duplicate!
      if (existingPaySnap.exists()) {
        return {
          payment: { id: existingPaySnap.id, ...(existingPaySnap.data() as Omit<InvoicePayment, 'id'>) },
          updatedInvoice: invData,
          alreadyProcessed: true,
        };
      }

      if (invData.status === 'DRAFT') {
        throw new Error('Invoice berstatus DRAFT belum diterbitkan. Terbitkan terlebih dahulu sebelum mencatat pembayaran.');
      }
      if (invData.status === 'DIBATALKAN') {
        throw new Error('Invoice sudah dibatalkan dan tidak dapat menerima pembayaran.');
      }
      if (invData.sisaTagihan <= 0 || invData.status === 'LUNAS') {
        throw new Error(`Invoice ${invData.nomorInvoice} sudah LUNAS.`);
      }
      if (nominal > invData.sisaTagihan) {
        throw new Error(`Nominal pembayaran melebihi sisa tagihan (${invData.sisaTagihan.toLocaleString('id-ID')}).`);
      }

      const akunRef = doc(db, 'cashAccounts', input.akun.id);
      const akunSnap = await tx.get(akunRef);
      if (!akunSnap.exists()) {
        throw new Error('Akun kas/bank tujuan tidak ditemukan.');
      }

      const kwtCounterRef = doc(db, 'invoiceCounters', kwtCounterId);
      const kwtSnap = await tx.get(kwtCounterRef);
      const nextKwtSeq = (kwtSnap.exists() ? Number(kwtSnap.data().lastNumber) || 0 : 0) + 1;
      const nomorKwitansi = formatReceiptNumber(invSettings.receiptPrefix, tahun, nextKwtSeq);

      const newTotalPembayaran = invData.totalPembayaran + nominal;
      const newSisa = Math.max(0, invData.totalTagihan - newTotalPembayaran);
      const nextStatus: InvoiceStatus =
        newSisa <= 0
          ? 'LUNAS'
          : invData.tanggalJatuhTempo < todayISO()
          ? 'JATUH_TEMPO'
          : 'DIBAYAR_SEBAGIAN';

      const jenisPembayaran: PaymentType =
        newSisa <= 0 ? 'pelunasan' : invData.totalPembayaran === 0 ? 'dp' : 'cicilan';

      // Tentukan COA pendapatan berdasarkan isi invoice
      const revCoaKode =
        invData.biayaPendidikan > 0
          ? '4102'
          : invData.uangPendaftaran > 0
          ? '4101'
          : invData.biayaPelatihan > 0
          ? '4103'
          : '4901';
      const kategoriPemasukan =
        revCoaKode === '4101'
          ? 'Uang pendaftaran siswa'
          : revCoaKode === '4103'
          ? 'Biaya pelatihan'
          : 'Biaya pendidikan';

      const entries: JournalLine[] = [
        {
          coaKode: input.akun.coaKode,
          coaNama: getCoaName(coaList, input.akun.coaKode),
          debit: nominal,
          kredit: 0,
        },
        {
          coaKode: revCoaKode,
          coaNama: getCoaName(coaList, revCoaKode),
          debit: 0,
          kredit: nominal,
        },
      ];
      const { totalDebit, totalKredit } = assertBalanced(entries);
      const petugasNama = (input.petugas || actor.displayName).trim().slice(0, 120);
      const ket = (input.keterangan || `Pembayaran invoice ${invData.nomorInvoice} – ${invData.studentNama}`).trim().slice(0, 300);

      const payDoc: Omit<InvoicePayment, 'id'> = {
        invoiceId: invData.id,
        nomorInvoice: invData.nomorInvoice,
        nomorKwitansi,
        studentId: invData.studentId,
        studentNis: invData.studentNis,
        studentNama: invData.studentNama,
        program: invData.program,
        angkatan: invData.angkatan,
        tanggalPembayaran: input.tanggalPembayaran,
        nominal,
        sisaSetelahBayar: newSisa,
        metode: input.metode.slice(0, 40),
        akunId: input.akun.id,
        akunNama: input.akun.nama.slice(0, 120),
        petugas: petugasNama,
        keterangan: ket,
        idempotencyKey: idemKey,
        studentPaymentId: paymentId,
        incomeId,
        journalId,
        statusTransaksi: 'sah',
        createdAt: ts,
        updatedAt: ts,
        createdBy: actor.uid,
      };

      // Counter kwitansi
      tx.set(kwtCounterRef, {
        prefix: (invSettings.receiptPrefix || 'KWT/LP-GHI').trim().slice(0, 30),
        tahun,
        lastNumber: nextKwtSeq,
        updatedAt: ts,
      });

      // 1. Pembayaran_Invoice
      tx.set(paymentRef, payDoc);

      // 2. Sinkronisasi StudentPayment dengan ID sama (tanpa duplikasi!)
      tx.set(doc(db, 'studentPayments', paymentId), {
        nomorKuitansi: nomorKwitansi,
        studentId: invData.studentId,
        studentNis: invData.studentNis,
        studentNama: invData.studentNama,
        program: invData.program,
        angkatan: invData.angkatan,
        jenisPembayaran,
        tanggal: input.tanggalPembayaran,
        nominal,
        metodePembayaran: input.metode.slice(0, 40),
        akunId: input.akun.id,
        akunNama: input.akun.nama.slice(0, 120),
        keterangan: ket,
        petugas: petugasNama,
        buktiRef: invData.nomorInvoice,
        incomeId,
        journalId,
        invoiceId: invData.id,
        invoiceNomor: invData.nomorInvoice,
        status: 'sah',
        createdAt: ts,
        updatedAt: ts,
        createdBy: actor.uid,
      });

      // 3. Pemasukan (ID deterministik, 1 pembayaran = 1 pemasukan)
      tx.set(doc(db, 'incomes', incomeId), {
        nomorTransaksi: nomorKwitansi,
        tanggal: input.tanggalPembayaran,
        kategori: kategoriPemasukan,
        sumber: `${invData.studentNama} (${invData.studentNis})`,
        keterangan: `Invoice ${invData.nomorInvoice} – ${ket}`.slice(0, 400),
        nominal,
        metodePembayaran: input.metode.slice(0, 40),
        akunId: input.akun.id,
        akunNama: input.akun.nama.slice(0, 120),
        coaKode: revCoaKode,
        petugas: petugasNama,
        buktiRef: invData.nomorInvoice,
        sumberModul: 'pembayaran_siswa',
        refId: paymentId,
        journalId,
        status: 'sah',
        createdAt: ts,
        updatedAt: ts,
        createdBy: actor.uid,
      });

      // 4. Mutasi Kas
      tx.set(doc(db, 'cashMutations', mutId), {
        nomorTransaksi: nomorKwitansi,
        tanggal: input.tanggalPembayaran,
        tipe: 'masuk',
        keAkunId: input.akun.id,
        keAkunNama: input.akun.nama,
        nominal,
        keterangan: `Pembayaran Invoice ${invData.nomorInvoice} – ${invData.studentNama}`.slice(0, 300),
        refModul: 'pembayaran_invoice',
        refId: paymentId,
        journalId,
        status: 'sah',
        createdAt: ts,
        createdBy: actor.uid,
      });

      // 5. Jurnal Double-Entry
      tx.set(doc(db, 'journals', journalId), {
        nomorJurnal: generateTxNumber('JU'),
        tanggal: input.tanggalPembayaran,
        keterangan: `Pembayaran Invoice ${invData.nomorInvoice} (${nomorKwitansi}) – ${invData.studentNama}`.slice(0, 400),
        refModul: 'pembayaran_invoice',
        refId: paymentId,
        totalDebit,
        totalKredit,
        status: 'sah',
        entries,
        createdAt: ts,
        createdBy: actor.uid,
      });

      // 6. Saldo Kas/Bank
      tx.update(akunRef, {
        saldoBerjalan: increment(nominal),
        updatedAt: ts,
      });

      // 7. Update Invoice
      tx.update(invoiceRef, {
        totalPembayaran: newTotalPembayaran,
        sisaTagihan: newSisa,
        status: nextStatus,
        updatedAt: ts,
      });

      // 8. Audit Log
      tx.set(
        doc(db, 'auditLogs', generateId('LOG')),
        makeAudit(
          actor,
          'BAYAR_INVOICE',
          'Invoice',
          paymentId,
          `Pembayaran ${nomorKwitansi} untuk ${invData.nomorInvoice} (${invData.studentNama}) sebesar ${nominal}. Status: ${nextStatus}, sisa: ${newSisa}`
        )
      );

      return {
        payment: { id: paymentId, ...payDoc },
        updatedInvoice: {
          ...invData,
          totalPembayaran: newTotalPembayaran,
          sisaTagihan: newSisa,
          status: nextStatus,
          updatedAt: ts,
        },
        alreadyProcessed: false,
      };
    });

    return result;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `invoicePayments/${paymentId}`);
  }
}

export async function voidInvoicePayment(
  payment: InvoicePayment,
  alasan: string,
  allMutations: CashMutation[],
  allJournals: JournalEntry[],
  actor: Actor
): Promise<void> {
  if (actor.role !== 'admin' && actor.role !== 'bendahara') {
    throw new Error('Anda tidak memiliki hak akses untuk membatalkan pembayaran invoice.');
  }
  if (payment.statusTransaksi === 'dibatalkan') {
    throw new Error('Pembayaran invoice sudah dibatalkan sebelumnya.');
  }
  const reason = (alasan || '').trim().slice(0, 300) || 'Dibatalkan oleh petugas';
  const ts = nowISO();

  try {
    await runTransaction(db, async (tx) => {
      const payRef = doc(db, 'invoicePayments', payment.id);
      const invRef = doc(db, 'invoices', payment.invoiceId);
      const paySnap = await tx.get(payRef);
      const invSnap = await tx.get(invRef);

      if (!paySnap.exists()) throw new Error('Data pembayaran tidak ditemukan.');
      if ((paySnap.data() as InvoicePayment).statusTransaksi === 'dibatalkan') {
        throw new Error('Pembayaran sudah dibatalkan sebelumnya.');
      }
      if (!invSnap.exists()) throw new Error('Invoice induk tidak ditemukan.');

      const invData = invSnap.data() as Omit<Invoice, 'id'>;
      const newTotalPaid = Math.max(0, (Number(invData.totalPembayaran) || 0) - payment.nominal);
      const newSisa = Math.max(0, (Number(invData.totalTagihan) || 0) - newTotalPaid);
      const nextStatus: InvoiceStatus =
        invData.status === 'DIBATALKAN'
          ? 'DIBATALKAN'
          : resolveEffectiveInvoiceStatus({
              status: 'BELUM_LUNAS',
              totalTagihan: invData.totalTagihan,
              totalPembayaran: newTotalPaid,
              tanggalJatuhTempo: invData.tanggalJatuhTempo,
            });

      tx.update(payRef, { statusTransaksi: 'dibatalkan', alasanBatal: reason, updatedAt: ts });
      if (payment.studentPaymentId) {
        tx.update(doc(db, 'studentPayments', payment.studentPaymentId), {
          status: 'dibatalkan',
          alasanBatal: reason,
          updatedAt: ts,
        });
      }
      if (payment.incomeId) {
        tx.update(doc(db, 'incomes', payment.incomeId), {
          status: 'dibatalkan',
          alasanBatal: reason,
          updatedAt: ts,
        });
      }
      tx.update(doc(db, 'cashAccounts', payment.akunId), {
        saldoBerjalan: increment(-payment.nominal),
        updatedAt: ts,
      });
      tx.update(invRef, {
        totalPembayaran: newTotalPaid,
        sisaTagihan: newSisa,
        status: nextStatus,
        updatedAt: ts,
      });

      for (const m of allMutations.filter((x) => x.refId === payment.id && x.status === 'sah')) {
        tx.update(doc(db, 'cashMutations', m.id), { status: 'dibatalkan' });
      }

      const origJournal = allJournals.find((j) => j.id === payment.journalId);
      if (origJournal) {
        tx.update(doc(db, 'journals', origJournal.id), { status: 'dibatalkan' });
        const revEntries: JournalLine[] = origJournal.entries.map((e) => ({
          coaKode: e.coaKode,
          coaNama: e.coaNama,
          debit: e.kredit,
          kredit: e.debit,
        }));
        const { totalDebit, totalKredit } = assertBalanced(revEntries);
        tx.set(doc(db, 'journals', generateId('JRN')), {
          nomorJurnal: generateTxNumber('JK'),
          tanggal: ts.slice(0, 10),
          keterangan: `Jurnal Koreksi / Batal Kwitansi ${payment.nomorKwitansi} (${payment.nomorInvoice}): ${reason}`.slice(0, 400),
          refModul: 'koreksi',
          refId: payment.id,
          totalDebit,
          totalKredit,
          status: 'koreksi',
          entries: revEntries,
          createdAt: ts,
          createdBy: actor.uid,
        });
      }

      tx.set(
        doc(db, 'auditLogs', generateId('LOG')),
        makeAudit(
          actor,
          'BATAL_BAYAR_INVOICE',
          'Invoice',
          payment.id,
          `Membatalkan kwitansi ${payment.nomorKwitansi} (${payment.nomorInvoice}, ${payment.nominal}) – Alasan: ${reason}`
        )
      );
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `invoicePayments/${payment.id}`);
  }
}

export async function fetchInvoiceByNumber(nomorInvoice: string): Promise<Invoice | null> {
  const snap = await getDocs(query(collection(db, 'invoices'), where('nomorInvoice', '==', nomorInvoice), limit(1)));
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { id: d.id, ...(d.data() as Omit<Invoice, 'id'>) };
}

export async function ensureInvoiceSettingsInitialized(): Promise<void> {
  // No-op helper reserved for optional explicit admin init
  await setDoc(doc(db, 'settings', 'invoice'), {}, { merge: true }).catch(() => undefined);
}
