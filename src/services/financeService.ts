import {
  deleteDoc,
  doc,
  getDoc,
  increment,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AuditLog,
  CashAccount,
  CashMutation,
  ChartOfAccount,
  Expense,
  Income,
  InstitutionSettings,
  JournalEntry,
  JournalLine,
  PaymentType,
  RoleAssignment,
  Staff,
  StaffSalary,
  Student,
  StudentPayment,
  Teacher,
  TeacherHonor,
  UserProfile,
  UserRole,
  emailToKey,
  generateId,
  generateTxNumber,
  isSuperAdminEmail,
  paymentTypeLabel,
} from '../types';
import {
  DEFAULT_CASH_ACCOUNTS,
  DEFAULT_COA,
  DEFAULT_SETTINGS,
  getCoaName,
  getExpenseCoaKode,
  getIncomeCoaKode,
} from '../data/defaults';

export interface Actor {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
}

function nowISO(): string {
  return new Date().toISOString();
}

function addAuditToBatch(
  batch: ReturnType<typeof writeBatch>,
  actor: Actor,
  aksi: string,
  modul: string,
  refId: string,
  ringkasan: string
) {
  const id = generateId('LOG');
  const entry: Omit<AuditLog, 'id'> = {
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
  batch.set(doc(db, 'auditLogs', id), entry);
}

function assertPositive(value: number, label: string) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} harus berupa angka positif lebih dari 0.`);
  }
}

function assertBalanced(entries: JournalLine[]): { totalDebit: number; totalKredit: number } {
  const totalDebit = Math.round(entries.reduce((sum, e) => sum + (Number(e.debit) || 0), 0));
  const totalKredit = Math.round(entries.reduce((sum, e) => sum + (Number(e.kredit) || 0), 0));
  if (totalDebit <= 0 || totalDebit !== totalKredit) {
    throw new Error(`Jurnal tidak seimbang (Debit: ${totalDebit}, Kredit: ${totalKredit}).`);
  }
  return { totalDebit, totalKredit };
}

// ---------- Bootstrap Master Data ----------
export async function initializeMasterData(actor: Actor): Promise<void> {
  try {
    const batch = writeBatch(db);
    const ts = nowISO();

    batch.set(doc(db, 'settings', 'institution'), {
      ...DEFAULT_SETTINGS,
      email: actor.email,
      updatedAt: ts,
    });

    for (const coa of DEFAULT_COA) {
      batch.set(doc(db, 'coa', coa.kode), {
        kode: coa.kode,
        nama: coa.nama,
        tipe: coa.tipe,
        saldoNormal: coa.saldoNormal,
        kategori: coa.kategori,
        aktif: coa.aktif,
      });
    }

    for (const akun of DEFAULT_CASH_ACCOUNTS) {
      const { id, ...data } = akun;
      batch.set(doc(db, 'cashAccounts', id), {
        ...data,
        createdAt: ts,
        updatedAt: ts,
      });
    }

    addAuditToBatch(batch, actor, 'INISIALISASI', 'Sistem', 'bootstrap', 'Inisialisasi pengaturan, COA standar, dan akun kas/bank default');
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/institution');
  }
}

// ---------- Settings & Users ----------
export async function saveSettings(settings: InstitutionSettings, actor: Actor): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'settings', 'institution'), {
      namaLembaga: settings.namaLembaga.trim().slice(0, 160),
      namaAplikasi: settings.namaAplikasi.trim().slice(0, 100),
      subjudul: settings.subjudul.trim().slice(0, 200),
      alamat: settings.alamat.trim().slice(0, 400),
      telepon: settings.telepon.trim().slice(0, 40),
      email: settings.email.trim().slice(0, 120),
      website: settings.website.trim().slice(0, 160),
      logoUrl: settings.logoUrl.trim().slice(0, 500),
      bankUtama: settings.bankUtama.trim().slice(0, 120),
      nomorRekening: settings.nomorRekening.trim().slice(0, 60),
      atasNamaRekening: settings.atasNamaRekening.trim().slice(0, 160),
      tahunBuku: Number(settings.tahunBuku) || new Date().getFullYear(),
      namaPimpinan: settings.namaPimpinan.trim().slice(0, 120),
      namaBendahara: settings.namaBendahara.trim().slice(0, 120),
      updatedAt: nowISO(),
    });
    addAuditToBatch(batch, actor, 'UPDATE', 'Pengaturan', 'institution', `Memperbarui pengaturan lembaga ${settings.namaLembaga}`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/institution');
  }
}

export async function saveRoleAssignment(
  payload: { email: string; displayName: string; role: UserRole; active: boolean },
  actor: Actor
): Promise<void> {
  const email = payload.email.trim().toLowerCase();
  if (!email.includes('@')) throw new Error('Alamat email tidak valid.');
  if (isSuperAdminEmail(email) && (payload.role !== 'admin' || !payload.active)) {
    throw new Error('Akun Super Admin Utama tidak dapat diturunkan hak aksesnya atau dinonaktifkan.');
  }
  const key = emailToKey(email);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'roleAssignments', key), {
      email,
      displayName: payload.displayName.trim().slice(0, 120) || email,
      role: payload.role,
      active: payload.active,
      updatedAt: nowISO(),
      updatedBy: actor.uid,
    });
    addAuditToBatch(batch, actor, 'SIMPAN_ROLE', 'Pengguna', key, `Menetapkan role ${payload.role} untuk ${email} (${payload.active ? 'Aktif' : 'Nonaktif'})`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `roleAssignments/${key}`);
  }
}

export async function deleteRoleAssignment(email: string, actor: Actor): Promise<void> {
  if (isSuperAdminEmail(email)) {
    throw new Error('Otorisasi Super Admin Utama tidak dapat dihapus dari panel ini.');
  }
  const key = emailToKey(email);
  try {
    await deleteDoc(doc(db, 'roleAssignments', key));
    const batch = writeBatch(db);
    addAuditToBatch(batch, actor, 'HAPUS_ROLE', 'Pengguna', key, `Menghapus otorisasi ${email}`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `roleAssignments/${key}`);
  }
}

export async function updateUserProfileRole(
  user: UserProfile,
  role: UserRole,
  active: boolean,
  actor: Actor
): Promise<void> {
  if (isSuperAdminEmail(user.email) && (role !== 'admin' || !active)) {
    throw new Error('Akun Super Admin Utama tidak dapat diturunkan hak aksesnya atau dinonaktifkan.');
  }
  if (user.uid === actor.uid && (!active || role !== actor.role)) {
    throw new Error('Anda tidak dapat menurunkan hak akses atau menonaktifkan akun Anda sendiri.');
  }
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', user.uid), {
      role,
      active,
      updatedAt: nowISO(),
    });
    batch.set(doc(db, 'roleAssignments', emailToKey(user.email)), {
      email: user.email,
      displayName: user.displayName,
      role,
      active,
      updatedAt: nowISO(),
      updatedBy: actor.uid,
    });
    addAuditToBatch(batch, actor, 'UPDATE_ROLE', 'Pengguna', user.uid, `Mengubah role ${user.email} menjadi ${role} (${active ? 'Aktif' : 'Nonaktif'})`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
  }
}

// ---------- Students ----------
export async function saveStudent(
  data: Omit<Student, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>,
  actor: Actor,
  existingId?: string
): Promise<string> {
  const id = existingId || generateId('SSW');
  const ts = nowISO();
  if (!data.nis.trim() || !data.nama.trim()) throw new Error('NIS dan Nama lengkap wajib diisi.');
  if (!Number.isFinite(data.totalBiaya) || data.totalBiaya < 0) throw new Error('Total biaya pendidikan tidak valid.');

  const payload = {
    nis: data.nis.trim().slice(0, 40),
    nama: data.nama.trim().slice(0, 160),
    jenisKelamin: data.jenisKelamin,
    alamat: (data.alamat || '').trim().slice(0, 400),
    whatsapp: (data.whatsapp || '').trim().slice(0, 30),
    program: data.program.trim().slice(0, 120),
    angkatan: data.angkatan.trim().slice(0, 40),
    tanggalMasuk: data.tanggalMasuk || ts.slice(0, 10),
    totalBiaya: Math.round(Number(data.totalBiaya)),
    status: data.status,
    updatedAt: ts,
    ...(existingId ? {} : { createdAt: ts, createdBy: actor.uid }),
  };

  try {
    const batch = writeBatch(db);
    if (existingId) {
      batch.update(doc(db, 'students', id), payload);
      addAuditToBatch(batch, actor, 'EDIT', 'Data Siswa', id, `Memperbarui data siswa ${payload.nama} (${payload.nis})`);
    } else {
      batch.set(doc(db, 'students', id), payload);
      addAuditToBatch(batch, actor, 'TAMBAH', 'Data Siswa', id, `Menambah siswa ${payload.nama} (${payload.nis}) – ${payload.program}`);
    }
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `students/${id}`);
  }
}

export async function deleteStudent(student: Student, actor: Actor): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'students', student.id));
    addAuditToBatch(batch, actor, 'HAPUS', 'Data Siswa', student.id, `Menghapus data siswa ${student.nama} (${student.nis})`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `students/${student.id}`);
  }
}

// ---------- Teachers & Staff ----------
export async function saveTeacher(
  data: Omit<Teacher, 'id' | 'createdAt' | 'updatedAt'>,
  actor: Actor,
  existingId?: string
): Promise<string> {
  const id = existingId || generateId('PGR');
  const ts = nowISO();
  if (!data.nama.trim()) throw new Error('Nama pengajar wajib diisi.');
  if (!Number.isFinite(data.tarifPerJam) || data.tarifPerJam < 0) throw new Error('Tarif per jam tidak valid.');

  const payload = {
    nama: data.nama.trim().slice(0, 160),
    mataPelajaran: data.mataPelajaran.trim().slice(0, 160),
    tarifPerJam: Math.round(Number(data.tarifPerJam)),
    whatsapp: (data.whatsapp || '').trim().slice(0, 30),
    aktif: Boolean(data.aktif),
    updatedAt: ts,
    ...(existingId ? {} : { createdAt: ts }),
  };

  try {
    const batch = writeBatch(db);
    if (existingId) {
      batch.update(doc(db, 'teachers', id), payload);
      addAuditToBatch(batch, actor, 'EDIT', 'Data Pengajar', id, `Memperbarui pengajar ${payload.nama}`);
    } else {
      batch.set(doc(db, 'teachers', id), payload);
      addAuditToBatch(batch, actor, 'TAMBAH', 'Data Pengajar', id, `Menambah pengajar ${payload.nama}`);
    }
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `teachers/${id}`);
  }
}

export async function deleteTeacher(teacher: Teacher, actor: Actor): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'teachers', teacher.id));
    addAuditToBatch(batch, actor, 'HAPUS', 'Data Pengajar', teacher.id, `Menghapus pengajar ${teacher.nama}`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `teachers/${teacher.id}`);
  }
}

export async function saveStaff(
  data: Omit<Staff, 'id' | 'createdAt' | 'updatedAt'>,
  actor: Actor,
  existingId?: string
): Promise<string> {
  const id = existingId || generateId('STF');
  const ts = nowISO();
  if (!data.nama.trim()) throw new Error('Nama staf wajib diisi.');
  if (!Number.isFinite(data.gajiPokok) || data.gajiPokok < 0) throw new Error('Gaji pokok tidak valid.');

  const payload = {
    nama: data.nama.trim().slice(0, 160),
    jabatan: data.jabatan.trim().slice(0, 120),
    gajiPokok: Math.round(Number(data.gajiPokok)),
    tunjanganDefault: Math.round(Number(data.tunjanganDefault) || 0),
    whatsapp: (data.whatsapp || '').trim().slice(0, 30),
    aktif: Boolean(data.aktif),
    updatedAt: ts,
    ...(existingId ? {} : { createdAt: ts }),
  };

  try {
    const batch = writeBatch(db);
    if (existingId) {
      batch.update(doc(db, 'staff', id), payload);
      addAuditToBatch(batch, actor, 'EDIT', 'Data Staf', id, `Memperbarui staf ${payload.nama}`);
    } else {
      batch.set(doc(db, 'staff', id), payload);
      addAuditToBatch(batch, actor, 'TAMBAH', 'Data Staf', id, `Menambah staf ${payload.nama}`);
    }
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `staff/${id}`);
  }
}

export async function deleteStaff(staffItem: Staff, actor: Actor): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'staff', staffItem.id));
    addAuditToBatch(batch, actor, 'HAPUS', 'Data Staf', staffItem.id, `Menghapus staf ${staffItem.nama}`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `staff/${staffItem.id}`);
  }
}

// ---------- Cash Accounts & COA ----------
export async function saveCashAccount(
  data: Omit<CashAccount, 'id' | 'saldoBerjalan' | 'createdAt' | 'updatedAt'>,
  actor: Actor,
  existingAccount?: CashAccount
): Promise<string> {
  const id = existingAccount?.id || generateId('AKUN');
  const ts = nowISO();
  if (!data.kode.trim() || !data.nama.trim()) throw new Error('Kode dan nama akun wajib diisi.');

  const deltaSaldoAwal = existingAccount ? Math.round(data.saldoAwal - existingAccount.saldoAwal) : 0;
  const newSaldoBerjalan = existingAccount
    ? Math.round(existingAccount.saldoBerjalan + deltaSaldoAwal)
    : Math.round(data.saldoAwal);

  const payload = {
    kode: data.kode.trim().slice(0, 30),
    nama: data.nama.trim().slice(0, 120),
    jenis: data.jenis,
    nomorRekening: (data.nomorRekening || '').trim().slice(0, 60),
    bankNama: (data.bankNama || '').trim().slice(0, 80),
    saldoAwal: Math.round(Number(data.saldoAwal) || 0),
    saldoBerjalan: newSaldoBerjalan,
    coaKode: data.coaKode.trim().slice(0, 20),
    aktif: Boolean(data.aktif),
    updatedAt: ts,
    ...(existingAccount ? {} : { createdAt: ts }),
  };

  try {
    const batch = writeBatch(db);
    if (existingAccount) {
      batch.update(doc(db, 'cashAccounts', id), payload);
      addAuditToBatch(batch, actor, 'EDIT', 'Kas & Bank', id, `Memperbarui akun ${payload.nama} (Saldo awal: ${payload.saldoAwal})`);
    } else {
      batch.set(doc(db, 'cashAccounts', id), payload);
      addAuditToBatch(batch, actor, 'TAMBAH', 'Kas & Bank', id, `Menambah akun ${payload.nama} (Saldo awal: ${payload.saldoAwal})`);
    }
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, existingAccount ? OperationType.UPDATE : OperationType.CREATE, `cashAccounts/${id}`);
  }
}

export async function saveCoa(data: ChartOfAccount, actor: Actor): Promise<void> {
  const kode = data.kode.trim().slice(0, 20);
  if (!kode || !data.nama.trim()) throw new Error('Kode dan nama akun COA wajib diisi.');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'coa', kode), {
      kode,
      nama: data.nama.trim().slice(0, 120),
      tipe: data.tipe,
      saldoNormal: data.saldoNormal,
      kategori: (data.kategori || '').trim().slice(0, 80),
      aktif: Boolean(data.aktif),
    });
    addAuditToBatch(batch, actor, 'SIMPAN', 'Chart of Accounts', kode, `Menyimpan akun COA ${kode} – ${data.nama}`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `coa/${kode}`);
  }
}

// ---------- Manual Income (Atomic + Double Entry) ----------
export async function saveIncome(
  input: {
    tanggal: string;
    kategori: string;
    sumber: string;
    keterangan: string;
    nominal: number;
    metodePembayaran: string;
    akun: CashAccount;
    petugas: string;
    buktiRef?: string;
  },
  coaList: ChartOfAccount[],
  actor: Actor
): Promise<string> {
  const nominal = Math.round(Number(input.nominal));
  assertPositive(nominal, 'Nominal pemasukan');
  const id = generateId('INC');
  const journalId = generateId('JRN');
  const mutId = generateId('MUT');
  const nomorTransaksi = generateTxNumber('IN');
  const nomorJurnal = generateTxNumber('JU');
  const ts = nowISO();
  const revCoaKode = getIncomeCoaKode(input.kategori);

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

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'incomes', id), {
      nomorTransaksi,
      tanggal: input.tanggal,
      kategori: input.kategori.slice(0, 100),
      sumber: (input.sumber || '').trim().slice(0, 160),
      keterangan: (input.keterangan || '').trim().slice(0, 400),
      nominal,
      metodePembayaran: input.metodePembayaran.slice(0, 40),
      akunId: input.akun.id,
      akunNama: input.akun.nama.slice(0, 120),
      coaKode: revCoaKode,
      petugas: (input.petugas || actor.displayName).slice(0, 120),
      buktiRef: (input.buktiRef || '').trim().slice(0, 500),
      sumberModul: 'manual',
      refId: id,
      journalId,
      status: 'sah',
      createdAt: ts,
      updatedAt: ts,
      createdBy: actor.uid,
    });

    batch.set(doc(db, 'cashMutations', mutId), {
      nomorTransaksi,
      tanggal: input.tanggal,
      tipe: 'masuk',
      keAkunId: input.akun.id,
      keAkunNama: input.akun.nama,
      nominal,
      keterangan: `Pemasukan: ${input.kategori} – ${input.keterangan || input.sumber}`.slice(0, 300),
      refModul: 'pemasukan',
      refId: id,
      journalId,
      status: 'sah',
      createdAt: ts,
      createdBy: actor.uid,
    });

    batch.set(doc(db, 'journals', journalId), {
      nomorJurnal,
      tanggal: input.tanggal,
      keterangan: `Pemasukan ${nomorTransaksi}: ${input.kategori} (${input.sumber || input.keterangan})`.slice(0, 400),
      refModul: 'pemasukan',
      refId: id,
      totalDebit,
      totalKredit,
      status: 'sah',
      entries,
      createdAt: ts,
      createdBy: actor.uid,
    });

    batch.update(doc(db, 'cashAccounts', input.akun.id), {
      saldoBerjalan: increment(nominal),
      updatedAt: ts,
    });

    addAuditToBatch(batch, actor, 'TAMBAH', 'Pemasukan', id, `Mencatat pemasukan ${nomorTransaksi} sebesar ${nominal} (${input.kategori})`);
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `incomes/${id}`);
  }
}

export async function updateIncomeMetadata(
  income: Income,
  updates: { tanggal: string; sumber: string; keterangan: string; metodePembayaran: string; petugas: string; buktiRef: string },
  actor: Actor
): Promise<void> {
  if (income.status !== 'sah') throw new Error('Transaksi yang sudah dibatalkan tidak dapat diubah.');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'incomes', income.id), {
      tanggal: updates.tanggal,
      sumber: updates.sumber.trim().slice(0, 160),
      keterangan: updates.keterangan.trim().slice(0, 400),
      metodePembayaran: updates.metodePembayaran.slice(0, 40),
      petugas: updates.petugas.trim().slice(0, 120),
      buktiRef: updates.buktiRef.trim().slice(0, 500),
      updatedAt: nowISO(),
    });
    addAuditToBatch(batch, actor, 'EDIT', 'Pemasukan', income.id, `Memperbarui detail pemasukan ${income.nomorTransaksi}`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `incomes/${income.id}`);
  }
}

export async function voidIncome(
  income: Income,
  alasan: string,
  allMutations: CashMutation[],
  allJournals: JournalEntry[],
  actor: Actor
): Promise<void> {
  if (income.status === 'dibatalkan') throw new Error('Transaksi sudah dibatalkan sebelumnya.');
  if (income.sumberModul === 'pembayaran_siswa') {
    throw new Error('Pemasukan ini berasal dari Pembayaran Siswa. Lakukan pembatalan dari modul Pembayaran Siswa agar data tetap sinkron.');
  }
  const ts = nowISO();
  const reason = alasan.trim().slice(0, 300) || 'Dibatalkan oleh petugas';

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'incomes', income.id), {
      status: 'dibatalkan',
      alasanBatal: reason,
      updatedAt: ts,
    });
    batch.update(doc(db, 'cashAccounts', income.akunId), {
      saldoBerjalan: increment(-income.nominal),
      updatedAt: ts,
    });

    const relatedMuts = allMutations.filter((m) => m.refId === income.id && m.status === 'sah');
    for (const m of relatedMuts) {
      batch.update(doc(db, 'cashMutations', m.id), { status: 'dibatalkan' });
    }

    const origJournal = allJournals.find((j) => j.id === income.journalId);
    if (origJournal) {
      batch.update(doc(db, 'journals', origJournal.id), { status: 'dibatalkan' });
      const revEntries: JournalLine[] = origJournal.entries.map((e) => ({
        coaKode: e.coaKode,
        coaNama: e.coaNama,
        debit: e.kredit,
        kredit: e.debit,
      }));
      const revJId = generateId('JRN');
      const { totalDebit, totalKredit } = assertBalanced(revEntries);
      batch.set(doc(db, 'journals', revJId), {
        nomorJurnal: generateTxNumber('JK'),
        tanggal: ts.slice(0, 10),
        keterangan: `Jurnal Koreksi / Batal ${income.nomorTransaksi}: ${reason}`.slice(0, 400),
        refModul: 'koreksi',
        refId: income.id,
        totalDebit,
        totalKredit,
        status: 'koreksi',
        entries: revEntries,
        createdAt: ts,
        createdBy: actor.uid,
      });
    }

    addAuditToBatch(batch, actor, 'BATAL', 'Pemasukan', income.id, `Membatalkan pemasukan ${income.nomorTransaksi} (${income.nominal}) – Alasan: ${reason}`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `incomes/${income.id}`);
  }
}

// ---------- Manual Expense (Atomic + Double Entry) ----------
export async function saveExpense(
  input: {
    tanggal: string;
    kategori: string;
    keterangan: string;
    nominal: number;
    metodePembayaran: string;
    akun: CashAccount;
    penerima: string;
    petugas: string;
    buktiRef?: string;
  },
  coaList: ChartOfAccount[],
  actor: Actor
): Promise<string> {
  const nominal = Math.round(Number(input.nominal));
  assertPositive(nominal, 'Nominal pengeluaran');
  const id = generateId('EXP');
  const journalId = generateId('JRN');
  const mutId = generateId('MUT');
  const nomorTransaksi = generateTxNumber('OUT');
  const nomorJurnal = generateTxNumber('JU');
  const ts = nowISO();
  const expCoaKode = getExpenseCoaKode(input.kategori);

  const entries: JournalLine[] = [
    {
      coaKode: expCoaKode,
      coaNama: getCoaName(coaList, expCoaKode),
      debit: nominal,
      kredit: 0,
    },
    {
      coaKode: input.akun.coaKode,
      coaNama: getCoaName(coaList, input.akun.coaKode),
      debit: 0,
      kredit: nominal,
    },
  ];
  const { totalDebit, totalKredit } = assertBalanced(entries);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'expenses', id), {
      nomorTransaksi,
      tanggal: input.tanggal,
      kategori: input.kategori.slice(0, 100),
      keterangan: (input.keterangan || '').trim().slice(0, 400),
      nominal,
      metodePembayaran: input.metodePembayaran.slice(0, 40),
      akunId: input.akun.id,
      akunNama: input.akun.nama.slice(0, 120),
      coaKode: expCoaKode,
      penerima: (input.penerima || '').trim().slice(0, 160),
      petugas: (input.petugas || actor.displayName).slice(0, 120),
      buktiRef: (input.buktiRef || '').trim().slice(0, 500),
      sumberModul: 'manual',
      refId: id,
      journalId,
      status: 'sah',
      createdAt: ts,
      updatedAt: ts,
      createdBy: actor.uid,
    });

    batch.set(doc(db, 'cashMutations', mutId), {
      nomorTransaksi,
      tanggal: input.tanggal,
      tipe: 'keluar',
      dariAkunId: input.akun.id,
      dariAkunNama: input.akun.nama,
      nominal,
      keterangan: `Pengeluaran: ${input.kategori} – ${input.penerima || input.keterangan}`.slice(0, 300),
      refModul: 'pengeluaran',
      refId: id,
      journalId,
      status: 'sah',
      createdAt: ts,
      createdBy: actor.uid,
    });

    batch.set(doc(db, 'journals', journalId), {
      nomorJurnal,
      tanggal: input.tanggal,
      keterangan: `Pengeluaran ${nomorTransaksi}: ${input.kategori} (${input.penerima || input.keterangan})`.slice(0, 400),
      refModul: 'pengeluaran',
      refId: id,
      totalDebit,
      totalKredit,
      status: 'sah',
      entries,
      createdAt: ts,
      createdBy: actor.uid,
    });

    batch.update(doc(db, 'cashAccounts', input.akun.id), {
      saldoBerjalan: increment(-nominal),
      updatedAt: ts,
    });

    addAuditToBatch(batch, actor, 'TAMBAH', 'Pengeluaran', id, `Mencatat pengeluaran ${nomorTransaksi} sebesar ${nominal} (${input.kategori})`);
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `expenses/${id}`);
  }
}

export async function updateExpenseMetadata(
  expense: Expense,
  updates: { tanggal: string; keterangan: string; metodePembayaran: string; penerima: string; petugas: string; buktiRef: string },
  actor: Actor
): Promise<void> {
  if (expense.status !== 'sah') throw new Error('Transaksi yang sudah dibatalkan tidak dapat diubah.');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'expenses', expense.id), {
      tanggal: updates.tanggal,
      keterangan: updates.keterangan.trim().slice(0, 400),
      metodePembayaran: updates.metodePembayaran.slice(0, 40),
      penerima: updates.penerima.trim().slice(0, 160),
      petugas: updates.petugas.trim().slice(0, 120),
      buktiRef: updates.buktiRef.trim().slice(0, 500),
      updatedAt: nowISO(),
    });
    addAuditToBatch(batch, actor, 'EDIT', 'Pengeluaran', expense.id, `Memperbarui detail pengeluaran ${expense.nomorTransaksi}`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `expenses/${expense.id}`);
  }
}

export async function voidExpense(
  expense: Expense,
  alasan: string,
  allMutations: CashMutation[],
  allJournals: JournalEntry[],
  actor: Actor
): Promise<void> {
  if (expense.status === 'dibatalkan') throw new Error('Transaksi sudah dibatalkan.');
  if (expense.sumberModul !== 'manual') {
    throw new Error('Pengeluaran ini berasal dari Honor/Gaji. Batalkan dari modul Honor & Gaji agar jurnal tetap sinkron.');
  }
  const ts = nowISO();
  const reason = alasan.trim().slice(0, 300) || 'Dibatalkan oleh petugas';

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'expenses', expense.id), {
      status: 'dibatalkan',
      alasanBatal: reason,
      updatedAt: ts,
    });
    batch.update(doc(db, 'cashAccounts', expense.akunId), {
      saldoBerjalan: increment(expense.nominal),
      updatedAt: ts,
    });

    const relatedMuts = allMutations.filter((m) => m.refId === expense.id && m.status === 'sah');
    for (const m of relatedMuts) {
      batch.update(doc(db, 'cashMutations', m.id), { status: 'dibatalkan' });
    }

    const origJournal = allJournals.find((j) => j.id === expense.journalId);
    if (origJournal) {
      batch.update(doc(db, 'journals', origJournal.id), { status: 'dibatalkan' });
      const revEntries: JournalLine[] = origJournal.entries.map((e) => ({
        coaKode: e.coaKode,
        coaNama: e.coaNama,
        debit: e.kredit,
        kredit: e.debit,
      }));
      const { totalDebit, totalKredit } = assertBalanced(revEntries);
      batch.set(doc(db, 'journals', generateId('JRN')), {
        nomorJurnal: generateTxNumber('JK'),
        tanggal: ts.slice(0, 10),
        keterangan: `Jurnal Koreksi / Batal ${expense.nomorTransaksi}: ${reason}`.slice(0, 400),
        refModul: 'koreksi',
        refId: expense.id,
        totalDebit,
        totalKredit,
        status: 'koreksi',
        entries: revEntries,
        createdAt: ts,
        createdBy: actor.uid,
      });
    }

    addAuditToBatch(batch, actor, 'BATAL', 'Pengeluaran', expense.id, `Membatalkan pengeluaran ${expense.nomorTransaksi} (${expense.nominal}) – Alasan: ${reason}`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `expenses/${expense.id}`);
  }
}

// ---------- Student Payment (Auto-creates Income + Mutation + Balanced Journal ONCE) ----------
export async function saveStudentPayment(
  input: {
    student: Student;
    jenisPembayaran: PaymentType;
    tanggal: string;
    nominal: number;
    metodePembayaran: string;
    akun: CashAccount;
    keterangan: string;
    petugas: string;
    buktiRef?: string;
  },
  coaList: ChartOfAccount[],
  actor: Actor
): Promise<StudentPayment> {
  const nominal = Math.round(Number(input.nominal));
  assertPositive(nominal, 'Nominal pembayaran siswa');

  const paymentId = generateId('PAY');
  const incomeId = generateId('INC');
  const mutId = generateId('MUT');
  const journalId = generateId('JRN');
  const nomorKuitansi = generateTxNumber('KWT');
  const nomorJurnal = generateTxNumber('JU');
  const ts = nowISO();

  const kategoriPemasukan =
    input.jenisPembayaran === 'pendaftaran' ? 'Uang pendaftaran siswa' : 'Biaya pendidikan';
  const revCoaKode = input.jenisPembayaran === 'pendaftaran' ? '4101' : '4102';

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

  const paymentDoc: Omit<StudentPayment, 'id'> = {
    nomorKuitansi,
    studentId: input.student.id,
    studentNis: input.student.nis,
    studentNama: input.student.nama,
    program: input.student.program,
    angkatan: input.student.angkatan,
    jenisPembayaran: input.jenisPembayaran,
    tanggal: input.tanggal,
    nominal,
    metodePembayaran: input.metodePembayaran.slice(0, 40),
    akunId: input.akun.id,
    akunNama: input.akun.nama.slice(0, 120),
    keterangan: (input.keterangan || `${paymentTypeLabel(input.jenisPembayaran)} – ${input.student.nama}`).slice(0, 300),
    petugas: (input.petugas || actor.displayName).slice(0, 120),
    buktiRef: (input.buktiRef || '').trim().slice(0, 500),
    incomeId,
    journalId,
    status: 'sah',
    createdAt: ts,
    updatedAt: ts,
    createdBy: actor.uid,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'studentPayments', paymentId), paymentDoc);

    // Automatically link into incomes ONCE with sumberModul = 'pembayaran_siswa'
    batch.set(doc(db, 'incomes', incomeId), {
      nomorTransaksi: nomorKuitansi,
      tanggal: input.tanggal,
      kategori: kategoriPemasukan,
      sumber: `${input.student.nama} (${input.student.nis})`,
      keterangan: `${paymentTypeLabel(input.jenisPembayaran)} – ${input.student.program} Angk. ${input.student.angkatan}`.slice(0, 400),
      nominal,
      metodePembayaran: input.metodePembayaran.slice(0, 40),
      akunId: input.akun.id,
      akunNama: input.akun.nama.slice(0, 120),
      coaKode: revCoaKode,
      petugas: (input.petugas || actor.displayName).slice(0, 120),
      buktiRef: (input.buktiRef || '').trim().slice(0, 500),
      sumberModul: 'pembayaran_siswa',
      refId: paymentId,
      journalId,
      status: 'sah',
      createdAt: ts,
      updatedAt: ts,
      createdBy: actor.uid,
    });

    batch.set(doc(db, 'cashMutations', mutId), {
      nomorTransaksi: nomorKuitansi,
      tanggal: input.tanggal,
      tipe: 'masuk',
      keAkunId: input.akun.id,
      keAkunNama: input.akun.nama,
      nominal,
      keterangan: `Pembayaran Siswa: ${input.student.nama} (${paymentTypeLabel(input.jenisPembayaran)})`.slice(0, 300),
      refModul: 'pembayaran_siswa',
      refId: paymentId,
      journalId,
      status: 'sah',
      createdAt: ts,
      createdBy: actor.uid,
    });

    batch.set(doc(db, 'journals', journalId), {
      nomorJurnal,
      tanggal: input.tanggal,
      keterangan: `Pembayaran Siswa ${nomorKuitansi}: ${input.student.nama} (${paymentTypeLabel(input.jenisPembayaran)})`.slice(0, 400),
      refModul: 'pembayaran_siswa',
      refId: paymentId,
      totalDebit,
      totalKredit,
      status: 'sah',
      entries,
      createdAt: ts,
      createdBy: actor.uid,
    });

    batch.update(doc(db, 'cashAccounts', input.akun.id), {
      saldoBerjalan: increment(nominal),
      updatedAt: ts,
    });

    addAuditToBatch(batch, actor, 'BAYAR_SISWA', 'Pembayaran Siswa', paymentId, `Menerima ${paymentTypeLabel(input.jenisPembayaran)} dari ${input.student.nama} sebesar ${nominal} (${nomorKuitansi})`);
    await batch.commit();
    return { id: paymentId, ...paymentDoc };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `studentPayments/${paymentId}`);
  }
}

export async function voidStudentPayment(
  payment: StudentPayment,
  alasan: string,
  allMutations: CashMutation[],
  allJournals: JournalEntry[],
  actor: Actor
): Promise<void> {
  if (payment.status === 'dibatalkan') throw new Error('Pembayaran sudah dibatalkan.');
  const ts = nowISO();
  const reason = alasan.trim().slice(0, 300) || 'Dibatalkan oleh petugas';

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'studentPayments', payment.id), {
      status: 'dibatalkan',
      alasanBatal: reason,
      updatedAt: ts,
    });
    if (payment.incomeId) {
      batch.update(doc(db, 'incomes', payment.incomeId), {
        status: 'dibatalkan',
        alasanBatal: reason,
        updatedAt: ts,
      });
    }
    batch.update(doc(db, 'cashAccounts', payment.akunId), {
      saldoBerjalan: increment(-payment.nominal),
      updatedAt: ts,
    });
    for (const m of allMutations.filter((x) => x.refId === payment.id && x.status === 'sah')) {
      batch.update(doc(db, 'cashMutations', m.id), { status: 'dibatalkan' });
    }
    const origJournal = allJournals.find((j) => j.id === payment.journalId);
    if (origJournal) {
      batch.update(doc(db, 'journals', origJournal.id), { status: 'dibatalkan' });
      const revEntries: JournalLine[] = origJournal.entries.map((e) => ({
        coaKode: e.coaKode,
        coaNama: e.coaNama,
        debit: e.kredit,
        kredit: e.debit,
      }));
      const { totalDebit, totalKredit } = assertBalanced(revEntries);
      batch.set(doc(db, 'journals', generateId('JRN')), {
        nomorJurnal: generateTxNumber('JK'),
        tanggal: ts.slice(0, 10),
        keterangan: `Jurnal Koreksi / Batal Kuitansi ${payment.nomorKuitansi} (${payment.studentNama}): ${reason}`.slice(0, 400),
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
    addAuditToBatch(batch, actor, 'BATAL', 'Pembayaran Siswa', payment.id, `Membatalkan kuitansi ${payment.nomorKuitansi} (${payment.studentNama}, ${payment.nominal}) – Alasan: ${reason}`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `studentPayments/${payment.id}`);
  }
}

// ---------- Teacher Honor (Auto-creates Expense + Mutation + Journal when dibayar) ----------
export async function saveTeacherHonor(
  input: {
    teacher: Teacher;
    periode: string;
    jumlahJam: number;
    tarifPerJam: number;
    tanggalBayar: string;
    akun?: CashAccount;
    metodePembayaran: string;
    status: 'belum_dibayar' | 'dibayar';
    keterangan: string;
  },
  coaList: ChartOfAccount[],
  actor: Actor
): Promise<string> {
  const jumlahJam = Number(input.jumlahJam);
  const tarifPerJam = Math.round(Number(input.tarifPerJam));
  assertPositive(jumlahJam, 'Jumlah jam mengajar');
  assertPositive(tarifPerJam, 'Tarif per jam');
  const totalHonor = Math.round(jumlahJam * tarifPerJam);

  if (input.status === 'dibayar' && !input.akun) {
    throw new Error('Pilih akun kas/bank sumber dana untuk status Dibayar.');
  }

  const id = generateId('HNR');
  const nomorTransaksi = generateTxNumber('HNR');
  const ts = nowISO();
  const expenseId = input.status === 'dibayar' ? generateId('EXP') : '';
  const journalId = input.status === 'dibayar' ? generateId('JRN') : '';
  const mutId = generateId('MUT');

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'teacherHonors', id), {
      nomorTransaksi,
      teacherId: input.teacher.id,
      teacherNama: input.teacher.nama,
      mataPelajaran: input.teacher.mataPelajaran,
      periode: input.periode.trim().slice(0, 40),
      jumlahJam,
      tarifPerJam,
      totalHonor,
      tanggalBayar: input.tanggalBayar || ts.slice(0, 10),
      akunId: input.akun?.id || '',
      akunNama: input.akun?.nama || '',
      metodePembayaran: input.metodePembayaran.slice(0, 40),
      status: input.status,
      expenseId,
      journalId,
      keterangan: (input.keterangan || `Honor ${input.teacher.nama} – ${input.periode}`).slice(0, 300),
      createdAt: ts,
      updatedAt: ts,
      createdBy: actor.uid,
    });

    if (input.status === 'dibayar' && input.akun) {
      const entries: JournalLine[] = [
        { coaKode: '5101', coaNama: getCoaName(coaList, '5101'), debit: totalHonor, kredit: 0 },
        { coaKode: input.akun.coaKode, coaNama: getCoaName(coaList, input.akun.coaKode), debit: 0, kredit: totalHonor },
      ];
      const { totalDebit, totalKredit } = assertBalanced(entries);

      batch.set(doc(db, 'expenses', expenseId), {
        nomorTransaksi,
        tanggal: input.tanggalBayar || ts.slice(0, 10),
        kategori: 'Honor pengajar',
        keterangan: `Honor ${input.teacher.nama} (${jumlahJam} jam x ${tarifPerJam}) – Periode ${input.periode}`.slice(0, 400),
        nominal: totalHonor,
        metodePembayaran: input.metodePembayaran.slice(0, 40),
        akunId: input.akun.id,
        akunNama: input.akun.nama,
        coaKode: '5101',
        penerima: input.teacher.nama,
        petugas: actor.displayName,
        buktiRef: '',
        sumberModul: 'honor_pengajar',
        refId: id,
        journalId,
        status: 'sah',
        createdAt: ts,
        updatedAt: ts,
        createdBy: actor.uid,
      });

      batch.set(doc(db, 'cashMutations', mutId), {
        nomorTransaksi,
        tanggal: input.tanggalBayar || ts.slice(0, 10),
        tipe: 'keluar',
        dariAkunId: input.akun.id,
        dariAkunNama: input.akun.nama,
        nominal: totalHonor,
        keterangan: `Honor Pengajar: ${input.teacher.nama} (${input.periode})`.slice(0, 300),
        refModul: 'honor_pengajar',
        refId: id,
        journalId,
        status: 'sah',
        createdAt: ts,
        createdBy: actor.uid,
      });

      batch.set(doc(db, 'journals', journalId), {
        nomorJurnal: generateTxNumber('JU'),
        tanggal: input.tanggalBayar || ts.slice(0, 10),
        keterangan: `Pembayaran Honor ${nomorTransaksi}: ${input.teacher.nama} (${input.periode})`.slice(0, 400),
        refModul: 'honor_pengajar',
        refId: id,
        totalDebit,
        totalKredit,
        status: 'sah',
        entries,
        createdAt: ts,
        createdBy: actor.uid,
      });

      batch.update(doc(db, 'cashAccounts', input.akun.id), {
        saldoBerjalan: increment(-totalHonor),
        updatedAt: ts,
      });
    }

    addAuditToBatch(batch, actor, 'TAMBAH', 'Honor Pengajar', id, `Mencatat honor ${input.teacher.nama} periode ${input.periode} sebesar ${totalHonor} (${input.status})`);
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `teacherHonors/${id}`);
  }
}

export async function payPendingTeacherHonor(
  honor: TeacherHonor,
  akun: CashAccount,
  tanggalBayar: string,
  metodePembayaran: string,
  coaList: ChartOfAccount[],
  actor: Actor
): Promise<void> {
  if (honor.status !== 'belum_dibayar') throw new Error('Honor ini tidak dalam status Belum Dibayar.');
  const ts = nowISO();
  const expenseId = generateId('EXP');
  const journalId = generateId('JRN');
  const mutId = generateId('MUT');
  const entries: JournalLine[] = [
    { coaKode: '5101', coaNama: getCoaName(coaList, '5101'), debit: honor.totalHonor, kredit: 0 },
    { coaKode: akun.coaKode, coaNama: getCoaName(coaList, akun.coaKode), debit: 0, kredit: honor.totalHonor },
  ];
  const { totalDebit, totalKredit } = assertBalanced(entries);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'teacherHonors', honor.id), {
      status: 'dibayar',
      tanggalBayar,
      akunId: akun.id,
      akunNama: akun.nama,
      metodePembayaran: metodePembayaran.slice(0, 40),
      expenseId,
      journalId,
      updatedAt: ts,
    });
    batch.set(doc(db, 'expenses', expenseId), {
      nomorTransaksi: honor.nomorTransaksi,
      tanggal: tanggalBayar,
      kategori: 'Honor pengajar',
      keterangan: `Honor ${honor.teacherNama} (${honor.jumlahJam} jam x ${honor.tarifPerJam}) – Periode ${honor.periode}`.slice(0, 400),
      nominal: honor.totalHonor,
      metodePembayaran: metodePembayaran.slice(0, 40),
      akunId: akun.id,
      akunNama: akun.nama,
      coaKode: '5101',
      penerima: honor.teacherNama,
      petugas: actor.displayName,
      buktiRef: '',
      sumberModul: 'honor_pengajar',
      refId: honor.id,
      journalId,
      status: 'sah',
      createdAt: ts,
      updatedAt: ts,
      createdBy: actor.uid,
    });
    batch.set(doc(db, 'cashMutations', mutId), {
      nomorTransaksi: honor.nomorTransaksi,
      tanggal: tanggalBayar,
      tipe: 'keluar',
      dariAkunId: akun.id,
      dariAkunNama: akun.nama,
      nominal: honor.totalHonor,
      keterangan: `Honor Pengajar: ${honor.teacherNama} (${honor.periode})`.slice(0, 300),
      refModul: 'honor_pengajar',
      refId: honor.id,
      journalId,
      status: 'sah',
      createdAt: ts,
      createdBy: actor.uid,
    });
    batch.set(doc(db, 'journals', journalId), {
      nomorJurnal: generateTxNumber('JU'),
      tanggal: tanggalBayar,
      keterangan: `Pembayaran Honor ${honor.nomorTransaksi}: ${honor.teacherNama} (${honor.periode})`.slice(0, 400),
      refModul: 'honor_pengajar',
      refId: honor.id,
      totalDebit,
      totalKredit,
      status: 'sah',
      entries,
      createdAt: ts,
      createdBy: actor.uid,
    });
    batch.update(doc(db, 'cashAccounts', akun.id), { saldoBerjalan: increment(-honor.totalHonor), updatedAt: ts });
    addAuditToBatch(batch, actor, 'BAYAR', 'Honor Pengajar', honor.id, `Membayar honor ${honor.teacherNama} (${honor.totalHonor})`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `teacherHonors/${honor.id}`);
  }
}

export async function voidTeacherHonor(
  honor: TeacherHonor,
  alasan: string,
  allMutations: CashMutation[],
  allJournals: JournalEntry[],
  actor: Actor
): Promise<void> {
  if (honor.status === 'dibatalkan') return;
  const ts = nowISO();
  const reason = alasan.trim().slice(0, 300) || 'Dibatalkan oleh petugas';
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'teacherHonors', honor.id), { status: 'dibatalkan', alasanBatal: reason, updatedAt: ts });
    if (honor.status === 'dibayar' && honor.akunId) {
      if (honor.expenseId) {
        batch.update(doc(db, 'expenses', honor.expenseId), { status: 'dibatalkan', alasanBatal: reason, updatedAt: ts });
      }
      batch.update(doc(db, 'cashAccounts', honor.akunId), { saldoBerjalan: increment(honor.totalHonor), updatedAt: ts });
      for (const m of allMutations.filter((x) => x.refId === honor.id && x.status === 'sah')) {
        batch.update(doc(db, 'cashMutations', m.id), { status: 'dibatalkan' });
      }
      const origJournal = allJournals.find((j) => j.id === honor.journalId);
      if (origJournal) {
        batch.update(doc(db, 'journals', origJournal.id), { status: 'dibatalkan' });
        const revEntries = origJournal.entries.map((e) => ({ coaKode: e.coaKode, coaNama: e.coaNama, debit: e.kredit, kredit: e.debit }));
        const { totalDebit, totalKredit } = assertBalanced(revEntries);
        batch.set(doc(db, 'journals', generateId('JRN')), {
          nomorJurnal: generateTxNumber('JK'),
          tanggal: ts.slice(0, 10),
          keterangan: `Jurnal Koreksi / Batal Honor ${honor.nomorTransaksi}: ${reason}`.slice(0, 400),
          refModul: 'koreksi',
          refId: honor.id,
          totalDebit,
          totalKredit,
          status: 'koreksi',
          entries: revEntries,
          createdAt: ts,
          createdBy: actor.uid,
        });
      }
    }
    addAuditToBatch(batch, actor, 'BATAL', 'Honor Pengajar', honor.id, `Membatalkan honor ${honor.nomorTransaksi} (${honor.teacherNama})`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `teacherHonors/${honor.id}`);
  }
}

// ---------- Staff Salary ----------
export async function saveStaffSalary(
  input: {
    staff: Staff;
    periode: string;
    gajiPokok: number;
    tunjangan: number;
    potongan: number;
    tanggalBayar: string;
    akun?: CashAccount;
    metodePembayaran: string;
    status: 'belum_dibayar' | 'dibayar';
    keterangan: string;
  },
  coaList: ChartOfAccount[],
  actor: Actor
): Promise<string> {
  const gajiPokok = Math.round(Number(input.gajiPokok) || 0);
  const tunjangan = Math.round(Number(input.tunjangan) || 0);
  const potongan = Math.round(Number(input.potongan) || 0);
  const totalBayar = Math.round(gajiPokok + tunjangan - potongan);
  assertPositive(totalBayar, 'Total pembayaran gaji');
  if (input.status === 'dibayar' && !input.akun) {
    throw new Error('Pilih akun kas/bank sumber dana untuk status Dibayar.');
  }

  const id = generateId('GJI');
  const nomorTransaksi = generateTxNumber('GJI');
  const ts = nowISO();
  const expenseId = input.status === 'dibayar' ? generateId('EXP') : '';
  const journalId = input.status === 'dibayar' ? generateId('JRN') : '';
  const mutId = generateId('MUT');

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'staffSalaries', id), {
      nomorTransaksi,
      staffId: input.staff.id,
      staffNama: input.staff.nama,
      jabatan: input.staff.jabatan,
      periode: input.periode.trim().slice(0, 40),
      gajiPokok,
      tunjangan,
      potongan,
      totalBayar,
      tanggalBayar: input.tanggalBayar || ts.slice(0, 10),
      akunId: input.akun?.id || '',
      akunNama: input.akun?.nama || '',
      metodePembayaran: input.metodePembayaran.slice(0, 40),
      status: input.status,
      expenseId,
      journalId,
      keterangan: (input.keterangan || `Gaji ${input.staff.nama} – ${input.periode}`).slice(0, 300),
      createdAt: ts,
      updatedAt: ts,
      createdBy: actor.uid,
    });

    if (input.status === 'dibayar' && input.akun) {
      const entries: JournalLine[] = [
        { coaKode: '5102', coaNama: getCoaName(coaList, '5102'), debit: totalBayar, kredit: 0 },
        { coaKode: input.akun.coaKode, coaNama: getCoaName(coaList, input.akun.coaKode), debit: 0, kredit: totalBayar },
      ];
      const { totalDebit, totalKredit } = assertBalanced(entries);

      batch.set(doc(db, 'expenses', expenseId), {
        nomorTransaksi,
        tanggal: input.tanggalBayar || ts.slice(0, 10),
        kategori: 'Gaji staf',
        keterangan: `Gaji ${input.staff.nama} (${input.staff.jabatan}) – Periode ${input.periode}`.slice(0, 400),
        nominal: totalBayar,
        metodePembayaran: input.metodePembayaran.slice(0, 40),
        akunId: input.akun.id,
        akunNama: input.akun.nama,
        coaKode: '5102',
        penerima: input.staff.nama,
        petugas: actor.displayName,
        buktiRef: '',
        sumberModul: 'gaji_staf',
        refId: id,
        journalId,
        status: 'sah',
        createdAt: ts,
        updatedAt: ts,
        createdBy: actor.uid,
      });

      batch.set(doc(db, 'cashMutations', mutId), {
        nomorTransaksi,
        tanggal: input.tanggalBayar || ts.slice(0, 10),
        tipe: 'keluar',
        dariAkunId: input.akun.id,
        dariAkunNama: input.akun.nama,
        nominal: totalBayar,
        keterangan: `Gaji Staf: ${input.staff.nama} (${input.periode})`.slice(0, 300),
        refModul: 'gaji_staf',
        refId: id,
        journalId,
        status: 'sah',
        createdAt: ts,
        createdBy: actor.uid,
      });

      batch.set(doc(db, 'journals', journalId), {
        nomorJurnal: generateTxNumber('JU'),
        tanggal: input.tanggalBayar || ts.slice(0, 10),
        keterangan: `Pembayaran Gaji ${nomorTransaksi}: ${input.staff.nama} (${input.periode})`.slice(0, 400),
        refModul: 'gaji_staf',
        refId: id,
        totalDebit,
        totalKredit,
        status: 'sah',
        entries,
        createdAt: ts,
        createdBy: actor.uid,
      });

      batch.update(doc(db, 'cashAccounts', input.akun.id), {
        saldoBerjalan: increment(-totalBayar),
        updatedAt: ts,
      });
    }

    addAuditToBatch(batch, actor, 'TAMBAH', 'Gaji Staf', id, `Mencatat gaji ${input.staff.nama} periode ${input.periode} sebesar ${totalBayar} (${input.status})`);
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `staffSalaries/${id}`);
  }
}

export async function payPendingStaffSalary(
  salary: StaffSalary,
  akun: CashAccount,
  tanggalBayar: string,
  metodePembayaran: string,
  coaList: ChartOfAccount[],
  actor: Actor
): Promise<void> {
  if (salary.status !== 'belum_dibayar') throw new Error('Gaji ini tidak dalam status Belum Dibayar.');
  const ts = nowISO();
  const expenseId = generateId('EXP');
  const journalId = generateId('JRN');
  const mutId = generateId('MUT');
  const entries: JournalLine[] = [
    { coaKode: '5102', coaNama: getCoaName(coaList, '5102'), debit: salary.totalBayar, kredit: 0 },
    { coaKode: akun.coaKode, coaNama: getCoaName(coaList, akun.coaKode), debit: 0, kredit: salary.totalBayar },
  ];
  const { totalDebit, totalKredit } = assertBalanced(entries);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'staffSalaries', salary.id), {
      status: 'dibayar',
      tanggalBayar,
      akunId: akun.id,
      akunNama: akun.nama,
      metodePembayaran: metodePembayaran.slice(0, 40),
      expenseId,
      journalId,
      updatedAt: ts,
    });
    batch.set(doc(db, 'expenses', expenseId), {
      nomorTransaksi: salary.nomorTransaksi,
      tanggal: tanggalBayar,
      kategori: 'Gaji staf',
      keterangan: `Gaji ${salary.staffNama} (${salary.jabatan}) – Periode ${salary.periode}`.slice(0, 400),
      nominal: salary.totalBayar,
      metodePembayaran: metodePembayaran.slice(0, 40),
      akunId: akun.id,
      akunNama: akun.nama,
      coaKode: '5102',
      penerima: salary.staffNama,
      petugas: actor.displayName,
      buktiRef: '',
      sumberModul: 'gaji_staf',
      refId: salary.id,
      journalId,
      status: 'sah',
      createdAt: ts,
      updatedAt: ts,
      createdBy: actor.uid,
    });
    batch.set(doc(db, 'cashMutations', mutId), {
      nomorTransaksi: salary.nomorTransaksi,
      tanggal: tanggalBayar,
      tipe: 'keluar',
      dariAkunId: akun.id,
      dariAkunNama: akun.nama,
      nominal: salary.totalBayar,
      keterangan: `Gaji Staf: ${salary.staffNama} (${salary.periode})`.slice(0, 300),
      refModul: 'gaji_staf',
      refId: salary.id,
      journalId,
      status: 'sah',
      createdAt: ts,
      createdBy: actor.uid,
    });
    batch.set(doc(db, 'journals', journalId), {
      nomorJurnal: generateTxNumber('JU'),
      tanggal: tanggalBayar,
      keterangan: `Pembayaran Gaji ${salary.nomorTransaksi}: ${salary.staffNama} (${salary.periode})`.slice(0, 400),
      refModul: 'gaji_staf',
      refId: salary.id,
      totalDebit,
      totalKredit,
      status: 'sah',
      entries,
      createdAt: ts,
      createdBy: actor.uid,
    });
    batch.update(doc(db, 'cashAccounts', akun.id), { saldoBerjalan: increment(-salary.totalBayar), updatedAt: ts });
    addAuditToBatch(batch, actor, 'BAYAR', 'Gaji Staf', salary.id, `Membayar gaji ${salary.staffNama} (${salary.totalBayar})`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `staffSalaries/${salary.id}`);
  }
}

export async function voidStaffSalary(
  salary: StaffSalary,
  alasan: string,
  allMutations: CashMutation[],
  allJournals: JournalEntry[],
  actor: Actor
): Promise<void> {
  if (salary.status === 'dibatalkan') return;
  const ts = nowISO();
  const reason = alasan.trim().slice(0, 300) || 'Dibatalkan oleh petugas';
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'staffSalaries', salary.id), { status: 'dibatalkan', alasanBatal: reason, updatedAt: ts });
    if (salary.status === 'dibayar' && salary.akunId) {
      if (salary.expenseId) {
        batch.update(doc(db, 'expenses', salary.expenseId), { status: 'dibatalkan', alasanBatal: reason, updatedAt: ts });
      }
      batch.update(doc(db, 'cashAccounts', salary.akunId), { saldoBerjalan: increment(salary.totalBayar), updatedAt: ts });
      for (const m of allMutations.filter((x) => x.refId === salary.id && x.status === 'sah')) {
        batch.update(doc(db, 'cashMutations', m.id), { status: 'dibatalkan' });
      }
      const origJournal = allJournals.find((j) => j.id === salary.journalId);
      if (origJournal) {
        batch.update(doc(db, 'journals', origJournal.id), { status: 'dibatalkan' });
        const revEntries = origJournal.entries.map((e) => ({ coaKode: e.coaKode, coaNama: e.coaNama, debit: e.kredit, kredit: e.debit }));
        const { totalDebit, totalKredit } = assertBalanced(revEntries);
        batch.set(doc(db, 'journals', generateId('JRN')), {
          nomorJurnal: generateTxNumber('JK'),
          tanggal: ts.slice(0, 10),
          keterangan: `Jurnal Koreksi / Batal Gaji ${salary.nomorTransaksi}: ${reason}`.slice(0, 400),
          refModul: 'koreksi',
          refId: salary.id,
          totalDebit,
          totalKredit,
          status: 'koreksi',
          entries: revEntries,
          createdAt: ts,
          createdBy: actor.uid,
        });
      }
    }
    addAuditToBatch(batch, actor, 'BATAL', 'Gaji Staf', salary.id, `Membatalkan gaji ${salary.nomorTransaksi} (${salary.staffNama})`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `staffSalaries/${salary.id}`);
  }
}

// ---------- Transfer Antar Rekening (NOT income, NOT expense!) ----------
export async function saveCashTransfer(
  input: {
    tanggal: string;
    dariAkun: CashAccount;
    keAkun: CashAccount;
    nominal: number;
    keterangan: string;
  },
  coaList: ChartOfAccount[],
  actor: Actor
): Promise<string> {
  const nominal = Math.round(Number(input.nominal));
  assertPositive(nominal, 'Nominal transfer');
  if (input.dariAkun.id === input.keAkun.id) {
    throw new Error('Akun asal dan akun tujuan tidak boleh sama.');
  }

  const mutId = generateId('TRF');
  const journalId = generateId('JRN');
  const nomorTransaksi = generateTxNumber('TRF');
  const ts = nowISO();

  const entries: JournalLine[] = [
    { coaKode: input.keAkun.coaKode, coaNama: getCoaName(coaList, input.keAkun.coaKode), debit: nominal, kredit: 0 },
    { coaKode: input.dariAkun.coaKode, coaNama: getCoaName(coaList, input.dariAkun.coaKode), debit: 0, kredit: nominal },
  ];
  const { totalDebit, totalKredit } = assertBalanced(entries);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'cashMutations', mutId), {
      nomorTransaksi,
      tanggal: input.tanggal,
      tipe: 'transfer',
      dariAkunId: input.dariAkun.id,
      dariAkunNama: input.dariAkun.nama,
      keAkunId: input.keAkun.id,
      keAkunNama: input.keAkun.nama,
      nominal,
      keterangan: (input.keterangan || `Transfer dari ${input.dariAkun.nama} ke ${input.keAkun.nama}`).slice(0, 300),
      refModul: 'transfer',
      refId: mutId,
      journalId,
      status: 'sah',
      createdAt: ts,
      createdBy: actor.uid,
    });

    batch.set(doc(db, 'journals', journalId), {
      nomorJurnal: generateTxNumber('JU'),
      tanggal: input.tanggal,
      keterangan: `Transfer Antar Rekening ${nomorTransaksi}: ${input.dariAkun.nama} → ${input.keAkun.nama}`.slice(0, 400),
      refModul: 'transfer',
      refId: mutId,
      totalDebit,
      totalKredit,
      status: 'sah',
      entries,
      createdAt: ts,
      createdBy: actor.uid,
    });

    batch.update(doc(db, 'cashAccounts', input.dariAkun.id), {
      saldoBerjalan: increment(-nominal),
      updatedAt: ts,
    });
    batch.update(doc(db, 'cashAccounts', input.keAkun.id), {
      saldoBerjalan: increment(nominal),
      updatedAt: ts,
    });

    addAuditToBatch(batch, actor, 'TRANSFER', 'Kas & Bank', mutId, `Transfer ${nominal} dari ${input.dariAkun.nama} ke ${input.keAkun.nama}`);
    await batch.commit();
    return mutId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `cashMutations/${mutId}`);
  }
}

// ---------- Manual Journal Entry ----------
export async function saveManualJournal(
  input: { tanggal: string; keterangan: string; entries: JournalLine[] },
  actor: Actor
): Promise<string> {
  const validLines = input.entries.filter((e) => e.coaKode && (Number(e.debit) > 0 || Number(e.kredit) > 0));
  if (validLines.length < 2 || validLines.length > 10) {
    throw new Error('Jurnal manual harus memiliki antara 2 hingga 10 baris akun.');
  }
  const { totalDebit, totalKredit } = assertBalanced(validLines);
  const id = generateId('JRN');
  const nomorJurnal = generateTxNumber('JU');
  const ts = nowISO();

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'journals', id), {
      nomorJurnal,
      tanggal: input.tanggal,
      keterangan: input.keterangan.trim().slice(0, 400),
      refModul: 'manual',
      refId: id,
      totalDebit,
      totalKredit,
      status: 'sah',
      entries: validLines.map((e) => ({
        coaKode: e.coaKode,
        coaNama: e.coaNama,
        debit: Math.round(Number(e.debit) || 0),
        kredit: Math.round(Number(e.kredit) || 0),
      })),
      createdAt: ts,
      createdBy: actor.uid,
    });
    addAuditToBatch(batch, actor, 'TAMBAH', 'Jurnal Umum', id, `Mencatat jurnal manual ${nomorJurnal} sebesar ${totalDebit}`);
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `journals/${id}`);
  }
}

// ---------- Bulk Student Import ----------
export async function importStudentsBulk(
  rows: Omit<Student, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>[],
  actor: Actor
): Promise<number> {
  if (!rows.length) return 0;
  const ts = nowISO();
  let count = 0;
  const chunkSize = 200;
  try {
    for (let i = 0; i < rows.length; i += chunkSize) {
      const slice = rows.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const row of slice) {
        if (!row.nis || !row.nama) continue;
        const id = generateId('SSW');
        batch.set(doc(db, 'students', id), {
          nis: String(row.nis).trim().slice(0, 40),
          nama: String(row.nama).trim().slice(0, 160),
          jenisKelamin: row.jenisKelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
          alamat: String(row.alamat || '').trim().slice(0, 400),
          whatsapp: String(row.whatsapp || '').trim().slice(0, 30),
          program: String(row.program || 'Hospitality').trim().slice(0, 120),
          angkatan: String(row.angkatan || String(new Date().getFullYear())).trim().slice(0, 40),
          tanggalMasuk: row.tanggalMasuk || ts.slice(0, 10),
          totalBiaya: Math.max(0, Math.round(Number(row.totalBiaya) || 0)),
          status: (['Aktif', 'Lulus', 'Cuti', 'Nonaktif'].includes(row.status) ? row.status : 'Aktif') as Student['status'],
          createdAt: ts,
          updatedAt: ts,
          createdBy: actor.uid,
        });
        count += 1;
      }
      addAuditToBatch(batch, actor, 'IMPORT', 'Data Siswa', 'bulk', `Mengimpor ${slice.length} data siswa dari Excel`);
      await batch.commit();
    }
    return count;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'students');
  }
}

// ---------- Profile & Role Checks ----------
export async function checkUserRoleAssignment(email: string): Promise<RoleAssignment | null> {
  const key = emailToKey(email);
  try {
    const snap = await getDoc(doc(db, 'roleAssignments', key));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<RoleAssignment, 'id'>) };
  } catch {
    return null;
  }
}

export async function ensureUserProfileDoc(profile: UserProfile): Promise<void> {
  try {
    const ts = nowISO();
    await setDoc(
      doc(db, 'users', profile.uid),
      {
        uid: profile.uid,
        email: profile.email,
        displayName: profile.displayName.slice(0, 120),
        role: profile.role,
        active: profile.active,
        createdAt: profile.createdAt || ts,
        updatedAt: ts,
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${profile.uid}`);
  }
}

export async function updateOwnDisplayName(uid: string, displayName: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: displayName.trim().slice(0, 120),
      updatedAt: nowISO(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}
