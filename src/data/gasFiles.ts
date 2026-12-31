export interface GasFileSpec {
  filename: string;
  description: string;
  content: string;
}

export const GAS_SETUP_GUIDE: { step: string; title: string; detail: string }[] = [
  {
    step: '01',
    title: 'Membuat Google Spreadsheet',
    detail: 'Buka Google Sheets (sheets.google.com), buat spreadsheet baru dan beri nama "DB_LP-GHI_FINANCE". Biarkan kosong karena seluruh 19 sheet akan dibuat otomatis oleh SetupDatabase().',
  },
  {
    step: '02',
    title: 'Membuka Apps Script & Memasukkan File',
    detail: 'Di dalam spreadsheet, klik Ekstensi → Apps Script. Buat file script (.gs) dan HTML (.html) sesuai daftar 11 file di samping (Code.gs, Database.gs, Auth.gs, Finance.gs, Student.gs, Invoice.gs, Payroll.gs, Report.gs, Index.html, Style.html, Script.html), lalu tempelkan seluruh isinya.',
  },
  {
    step: '03',
    title: 'Menjalankan SetupDatabase() / SetupInvoiceSheets()',
    detail: 'Untuk instalasi baru, jalankan SetupDatabase() untuk membuat 19 sheet otomatis. Untuk database yang sudah berjalan, cukup jalankan SetupInvoiceSheets() agar sheet Invoice, Detail_Invoice, dan Pembayaran_Invoice ditambahkan tanpa menghapus data lama.',
  },
  {
    step: '04',
    title: 'Konfigurasi Super Admin di Script Properties',
    detail: 'Buka Setelan Project → Properti Skrip (Script Properties), lalu tambahkan properti SUPER_ADMIN_EMAILS dengan nilai "acehilman678@gmail.com" (pisahkan dengan koma jika lebih dari satu email). Opsional: jalankan BootstrapSuperAdminConfig() untuk membuat nilai default otomatis, serta ADMIN_USERNAME & ADMIN_PASSWORD + BootstrapFirstAdmin() jika juga ingin login password.',
  },
  {
    step: '05',
    title: 'Deploy / Deployment Ulang Web App',
    detail: 'Untuk deploy pertama: klik Terapkan (Deploy) → Deployment baru → pilih "Aplikasi web" → Jalankan sebagai: "Saya" atau "Pengguna yang mengakses aplikasi web" (untuk membaca Session.getActiveUser().getEmail() saat login Google, pastikan domain/akses terverifikasi) → Siapa yang memiliki akses sesuai kebijakan lembaga. Untuk pembaruan: klik Terapkan → Kelola deployment → ikon pensil (Edit) → pilih "Versi baru" → Terapkan.',
  },
  {
    step: '06',
    title: 'Mengelola Pengguna & Hak Akses',
    detail: 'Masuk sebagai Super Admin (acehilman678@gmail.com). Buka menu Manajemen Pengguna untuk menambah, mengubah role (Admin/Bendahara/Pimpinan), atau menonaktifkan akun. Pengguna biasa tidak dapat mengangkat dirinya sendiri menjadi Admin karena seluruh validasi dijaga di server (Auth.gs).',
  },
  {
    step: '07',
    title: 'Pengujian Alur Transaksi',
    detail: 'Uji login Admin/Bendahara/Pimpinan, pastikan email tidak terdaftar ditolak, tambah siswa, catat pembayaran siswa (masuk Pemasukan satu kali dan Jurnal Umum seimbang Debit=Kredit), input honor pengajar, transfer antar rekening, pembatalan/koreksi, serta unduh laporan.',
  },
  {
    step: '08',
    title: 'Mengubah Email Super Admin & Backup',
    detail: 'Pemilik aplikasi dapat mengubah atau menambah email Super Admin kapan saja melalui Properti Skrip SUPER_ADMIN_EMAILS atau fungsi SetSuperAdminEmails() dari sesi Super Admin tanpa menghapus data keuangan. Jalankan BackupDatabase() secara berkala untuk cadangan di Google Drive.',
  },
];

export const GAS_FILES: GasFileSpec[] = [
  {
    filename: 'Code.gs',
    description: 'Entry point doGet(), include helper, routing API aman, dan wrapper LockService.',
    content: `/**
 * LP-GHI FINANCE – Grand Hospitality Institute
 * Entry Point Web App & API Router
 */

function doGet() {
  var template = HtmlService.createTemplateFromFile('Index');
  return template.evaluate()
    .setTitle('LP-GHI FINANCE – Grand Hospitality Institute')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    throw new Error('Sistem sedang sibuk memproses transaksi lain. Silakan coba beberapa saat lagi.');
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function nowISO_() {
  return new Date().toISOString();
}

function genId_(prefix) {
  return prefix + '_' + new Date().getTime() + '_' + Math.random().toString(36).slice(2, 8).toUpperCase();
}

function genTxNo_(prefix) {
  var d = new Date();
  var ym = d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2);
  var rnd = Math.floor(1000 + Math.random() * 9000);
  return prefix + '-' + ym + '-' + rnd;
}

function assertPositive_(val, label) {
  var num = Number(val);
  if (!isFinite(num) || num <= 0) {
    throw new Error((label || 'Nominal') + ' harus angka positif lebih dari 0.');
  }
  return Math.round(num);
}

function logAudit_(session, aksi, modul, refId, ringkasan) {
  appendRowObj_('Audit_Log', {
    ID: genId_('LOG'),
    Waktu: nowISO_(),
    User_ID: session ? session.userId : 'SYSTEM',
    Username: session ? session.username : 'system',
    Role: session ? session.role : 'system',
    Aksi: aksi,
    Modul: modul,
    Ref_ID: refId || '',
    Ringkasan: String(ringkasan || '').slice(0, 500)
  });
}
`,
  },
  {
    filename: 'Database.gs',
    description: 'SetupDatabase() untuk membuat 19 sheet otomatis, SetupInvoiceSheets(), CRUD helper, dan BackupDatabase().',
    content: `/**
 * Database.gs – Pengelola Google Sheets & Script Properties
 */

var SHEET_SCHEMAS = {
  Users: ['ID', 'Username', 'Nama_Lengkap', 'Role', 'Salt', 'Password_Hash', 'Aktif', 'Created_At', 'Updated_At', 'Email'],
  Pengaturan: ['Key', 'Value', 'Updated_At'],
  Data_Siswa: ['ID', 'NIS', 'Nama_Lengkap', 'Jenis_Kelamin', 'Alamat', 'WhatsApp', 'Program', 'Angkatan', 'Tanggal_Masuk', 'Total_Biaya', 'Status', 'Created_At', 'Updated_At'],
  Data_Pengajar: ['ID', 'Nama_Pengajar', 'Mata_Pelajaran', 'Tarif_Per_Jam', 'WhatsApp', 'Aktif', 'Created_At', 'Updated_At'],
  Data_Staf: ['ID', 'Nama_Staf', 'Jabatan', 'Gaji_Pokok', 'Tunjangan_Default', 'WhatsApp', 'Aktif', 'Created_At', 'Updated_At'],
  Pemasukan: ['ID', 'Nomor_Transaksi', 'Tanggal', 'Kategori', 'Sumber', 'Keterangan', 'Nominal', 'Metode', 'Akun_ID', 'Akun_Nama', 'Petugas', 'Bukti_URL', 'Sumber_Modul', 'Ref_ID', 'Journal_ID', 'Status', 'Alasan_Batal', 'Created_At', 'Updated_At'],
  Pengeluaran: ['ID', 'Nomor_Transaksi', 'Tanggal', 'Kategori', 'Keterangan', 'Nominal', 'Metode', 'Akun_ID', 'Akun_Nama', 'Penerima', 'Petugas', 'Bukti_URL', 'Sumber_Modul', 'Ref_ID', 'Journal_ID', 'Status', 'Alasan_Batal', 'Created_At', 'Updated_At'],
  Pembayaran_Siswa: ['ID', 'Nomor_Kuitansi', 'Student_ID', 'NIS', 'Nama_Siswa', 'Program', 'Angkatan', 'Jenis', 'Tanggal', 'Nominal', 'Metode', 'Akun_ID', 'Akun_Nama', 'Keterangan', 'Petugas', 'Bukti_URL', 'Income_ID', 'Journal_ID', 'Status', 'Alasan_Batal', 'Created_At', 'Updated_At'],
  Honor_Pengajar: ['ID', 'Nomor_Transaksi', 'Teacher_ID', 'Nama_Pengajar', 'Periode', 'Jumlah_Jam', 'Tarif_Per_Jam', 'Total_Honor', 'Tanggal_Bayar', 'Akun_ID', 'Metode', 'Status', 'Expense_ID', 'Journal_ID', 'Keterangan', 'Created_At', 'Updated_At'],
  Gaji_Staf: ['ID', 'Nomor_Transaksi', 'Staff_ID', 'Nama_Staf', 'Jabatan', 'Periode', 'Gaji_Pokok', 'Tunjangan', 'Potongan', 'Total_Bayar', 'Tanggal_Bayar', 'Akun_ID', 'Metode', 'Status', 'Expense_ID', 'Journal_ID', 'Keterangan', 'Created_At', 'Updated_At'],
  Akun_Kas: ['ID', 'Kode', 'Nama_Akun', 'Jenis', 'Bank', 'No_Rekening', 'Saldo_Awal', 'Saldo_Berjalan', 'COA_Kode', 'Aktif', 'Created_At', 'Updated_At'],
  Mutasi_Kas: ['ID', 'Nomor_Transaksi', 'Tanggal', 'Tipe', 'Dari_Akun_ID', 'Ke_Akun_ID', 'Nominal', 'Keterangan', 'Ref_Modul', 'Ref_ID', 'Journal_ID', 'Status', 'Created_At'],
  Chart_of_Accounts: ['Kode', 'Nama_Akun', 'Tipe', 'Saldo_Normal', 'Kategori', 'Aktif'],
  Jurnal_Umum: ['ID', 'Nomor_Jurnal', 'Tanggal', 'Keterangan', 'Ref_Modul', 'Ref_ID', 'Total_Debit', 'Total_Kredit', 'Status', 'Created_At', 'Created_By'],
  Detail_Jurnal: ['ID', 'Journal_ID', 'COA_Kode', 'COA_Nama', 'Debit', 'Kredit'],
  Audit_Log: ['ID', 'Waktu', 'User_ID', 'Username', 'Role', 'Aksi', 'Modul', 'Ref_ID', 'Ringkasan'],
  Invoice: ['ID_Invoice', 'Nomor_Invoice', 'Tanggal_Invoice', 'Tanggal_Jatuh_Tempo', 'ID_Siswa', 'Nama_Siswa', 'Program', 'Total_Tagihan', 'Total_Pembayaran', 'Sisa_Tagihan', 'Status', 'Catatan', 'Dibuat_Oleh', 'Timestamp', 'NIS', 'Angkatan', 'WhatsApp', 'Total_Biaya', 'Diskon', 'Biaya_Pendidikan', 'Uang_Pendaftaran', 'Biaya_Pelatihan', 'Biaya_Lainnya', 'Alasan_Batal', 'Alasan_Duplikat'],
  Detail_Invoice: ['ID_Detail', 'ID_Invoice', 'Deskripsi', 'Qty', 'Harga', 'Diskon', 'Subtotal'],
  Pembayaran_Invoice: ['ID_Pembayaran', 'ID_Invoice', 'Nomor_Kwitansi', 'Tanggal_Pembayaran', 'Nominal', 'Metode', 'Akun_Kas', 'Petugas', 'Status_Transaksi', 'Timestamp', 'Akun_ID', 'Idempotency_Key', 'Income_ID', 'Journal_ID', 'Student_Payment_ID', 'Keterangan', 'Alasan_Batal']
};

function getSpreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SPREADSHEET_ID');
  if (id) {
    return SpreadsheetApp.openById(id);
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    props.setProperty('SPREADSHEET_ID', active.getId());
    return active;
  }
  throw new Error('SPREADSHEET_ID belum diset. Jalankan SetupDatabase() terlebih dahulu.');
}

function SetupDatabase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    ss = SpreadsheetApp.create('DB_LP-GHI_FINANCE');
  }
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', ss.getId());

  Object.keys(SHEET_SCHEMAS).forEach(function(name) {
    var sheet = ss.getSheetByName(name);
    var headers = SHEET_SCHEMAS[name];
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length)
        .setBackground('#10243A')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  });

  // Seed default COA if empty
  if (readAll_('Chart_of_Accounts').length === 0) {
    var defaultCoa = [
      ['1101', 'Kas Tunai', 'aset', 'debit', 'Aset Lancar', true],
      ['1102', 'Bank Operasional', 'aset', 'debit', 'Aset Lancar', true],
      ['1201', 'Piutang Pendidikan Siswa', 'aset', 'debit', 'Aset Lancar', true],
      ['3101', 'Modal / Ekuitas Awal', 'ekuitas', 'kredit', 'Ekuitas', true],
      ['4101', 'Pendapatan Uang Pendaftaran', 'pendapatan', 'kredit', 'Pendapatan', true],
      ['4102', 'Pendapatan Biaya Pendidikan', 'pendapatan', 'kredit', 'Pendapatan', true],
      ['4103', 'Pendapatan Biaya Pelatihan', 'pendapatan', 'kredit', 'Pendapatan', true],
      ['4201', 'Pendapatan Kerja Sama Hotel', 'pendapatan', 'kredit', 'Pendapatan', true],
      ['4202', 'Pendapatan Pelatihan Eksternal', 'pendapatan', 'kredit', 'Pendapatan', true],
      ['4901', 'Pendapatan Lainnya', 'pendapatan', 'kredit', 'Pendapatan', true],
      ['5101', 'Beban Honor Pengajar', 'beban', 'debit', 'Beban SDM', true],
      ['5102', 'Beban Gaji Staf', 'beban', 'debit', 'Beban SDM', true],
      ['5201', 'Beban ATK', 'beban', 'debit', 'Operasional', true],
      ['5202', 'Beban Listrik dan Internet', 'beban', 'debit', 'Operasional', true],
      ['5203', 'Beban Sewa Gedung', 'beban', 'debit', 'Operasional', true],
      ['5204', 'Beban Transportasi', 'beban', 'debit', 'Operasional', true],
      ['5205', 'Beban Konsumsi', 'beban', 'debit', 'Operasional', true],
      ['5206', 'Beban Peralatan Pembelajaran', 'beban', 'debit', 'Operasional', true],
      ['5207', 'Beban Perawatan Fasilitas', 'beban', 'debit', 'Operasional', true],
      ['5208', 'Beban Operasional Kantor', 'beban', 'debit', 'Operasional', true],
      ['5209', 'Beban Pajak dan Administrasi', 'beban', 'debit', 'Operasional', true],
      ['5901', 'Beban Lainnya', 'beban', 'debit', 'Operasional', true]
    ];
    var coaSheet = ss.getSheetByName('Chart_of_Accounts');
    coaSheet.getRange(2, 1, defaultCoa.length, 6).setValues(defaultCoa);
  }

  // Seed default cash accounts if empty
  if (readAll_('Akun_Kas').length === 0) {
    var ts = nowISO_();
    appendRowObj_('Akun_Kas', { ID: 'akun_kas_01', Kode: 'KAS-01', Nama_Akun: 'Kas Tunai Operasional', Jenis: 'kas', Bank: '', No_Rekening: '', Saldo_Awal: 0, Saldo_Berjalan: 0, COA_Kode: '1101', Aktif: true, Created_At: ts, Updated_At: ts });
    appendRowObj_('Akun_Kas', { ID: 'akun_bank_01', Kode: 'BANK-01', Nama_Akun: 'Rekening Bank Operasional', Jenis: 'bank', Bank: 'Bank Mandiri', No_Rekening: '-', Saldo_Awal: 0, Saldo_Berjalan: 0, COA_Kode: '1102', Aktif: true, Created_At: ts, Updated_At: ts });
  }

  return { ok: true, spreadsheetId: ss.getId(), message: 'SetupDatabase selesai. 19 sheet siap digunakan.' };
}

/**
 * Jalankan untuk menambahkan 3 sheet Invoice ke spreadsheet lama TANPA menghapus data yang ada.
 */
function SetupInvoiceSheets() {
  var ss = getSpreadsheet_();
  var target = ['Invoice', 'Detail_Invoice', 'Pembayaran_Invoice'];
  target.forEach(function(name) {
    var sheet = ss.getSheetByName(name);
    var headers = SHEET_SCHEMAS[name];
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length)
        .setBackground('#10243A')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  });
  return { ok: true, message: 'Sheet Invoice, Detail_Invoice, dan Pembayaran_Invoice siap digunakan tanpa mengubah data lama.' };
}

function readAll_(sheetName) {
  var sheet = getSpreadsheet_().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  return values.slice(1).map(function(row, idx) {
    var obj = { _row: idx + 2 };
    headers.forEach(function(h, ci) { obj[h] = row[ci]; });
    return obj;
  });
}

function appendRowObj_(sheetName, obj) {
  var sheet = getSpreadsheet_().getSheetByName(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  var row = headers.map(function(h) { return obj[h] !== undefined ? obj[h] : ''; });
  sheet.appendRow(row);
}

function updateRowById_(sheetName, idCol, idVal, patch) {
  var sheet = getSpreadsheet_().getSheetByName(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  var rows = readAll_(sheetName);
  var target = rows.find(function(r) { return String(r[idCol]) === String(idVal); });
  if (!target) throw new Error('Data tidak ditemukan di ' + sheetName + ': ' + idVal);
  var rowVals = headers.map(function(h) {
    return patch[h] !== undefined ? patch[h] : target[h];
  });
  sheet.getRange(target._row, 1, 1, headers.length).setValues([rowVals]);
}

function BackupDatabase() {
  var ss = getSpreadsheet_();
  var stamp = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyyMMdd_HHmm');
  var copy = ss.copy('BACKUP_LP-GHI_' + stamp);
  return { ok: true, backupId: copy.getId(), url: copy.getUrl() };
}
`,
  },
  {
    filename: 'Auth.gs',
    description: 'Super Admin via Script Properties, login Google terverifikasi, SHA-256 + salt, session CacheService, RBAC, dan manajemen pengguna.',
    content: `/**
 * Auth.gs – Super Admin (Script Properties), Login Google, SHA-256 + Salt & Manajemen Pengguna
 */

var DEFAULT_PRIMARY_SUPER_ADMIN = 'acehilman678@gmail.com';

function normalizeEmail_(email) {
  return String(email || '').trim().toLowerCase();
}

function parseEmailList_(raw) {
  return String(raw || '')
    .split(/[,;\\n]+/)
    .map(normalizeEmail_)
    .filter(function(e, i, arr) { return e && e.indexOf('@') > 0 && arr.indexOf(e) === i; });
}

function getSuperAdminEmails_() {
  var props = PropertiesService.getScriptProperties();
  var raw = props.getProperty('SUPER_ADMIN_EMAILS');
  if (!raw || !String(raw).trim()) {
    return [DEFAULT_PRIMARY_SUPER_ADMIN];
  }
  var list = parseEmailList_(raw);
  return list.length > 0 ? list : [DEFAULT_PRIMARY_SUPER_ADMIN];
}

function isSuperAdminEmail_(email) {
  var e = normalizeEmail_(email);
  if (!e) return false;
  return getSuperAdminEmails_().indexOf(e) !== -1;
}

/**
 * Jalankan satu kali (atau setelah update) untuk menyiapkan properti SUPER_ADMIN_EMAILS.
 * Tidak menghapus data keuangan atau akun pengguna yang sudah ada.
 */
function BootstrapSuperAdminConfig() {
  var props = PropertiesService.getScriptProperties();
  var current = props.getProperty('SUPER_ADMIN_EMAILS');
  if (!current || !String(current).trim()) {
    props.setProperty('SUPER_ADMIN_EMAILS', DEFAULT_PRIMARY_SUPER_ADMIN);
  }
  var list = getSuperAdminEmails_();
  return { ok: true, superAdminEmails: list, message: 'SUPER_ADMIN_EMAILS aktif: ' + list.join(', ') };
}

function hashPassword_(password, salt) {
  var raw = salt + ':' + String(password);
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
  return bytes.map(function(b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function randomSalt_() {
  return Utilities.getUuid().replace(/-/g, '');
}

function createSession_(user, email) {
  var token = Utilities.getUuid();
  var session = {
    userId: user.ID,
    username: user.Username,
    email: normalizeEmail_(email || user.Email || ''),
    namaLengkap: user.Nama_Lengkap,
    role: user.Role,
    isSuperAdmin: isSuperAdminEmail_(email || user.Email || '')
  };
  CacheService.getScriptCache().put('SES_' + token, JSON.stringify(session), 21600); // 6 jam
  return { token: token, session: session };
}

/**
 * Login otomatis menggunakan akun Google yang sedang aktif (terverifikasi).
 * Email Super Admin dari Script Properties selalu mendapat role "admin".
 */
function LoginWithGoogle() {
  var activeEmail = normalizeEmail_(Session.getActiveUser().getEmail());
  if (!activeEmail) {
    throw new Error('Email Google tidak terdeteksi. Pastikan Web App dijalankan dengan akses email terverifikasi atau gunakan login username/password.');
  }

  return withLock_(function() {
    var users = readAll_('Users');
    var matched = users.find(function(u) {
      return normalizeEmail_(u.Email) === activeEmail || normalizeEmail_(u.Username) === activeEmail;
    });

    if (isSuperAdminEmail_(activeEmail)) {
      var ts = nowISO_();
      if (!matched) {
        var newId = genId_('USR');
        var newUser = {
          ID: newId,
          Username: activeEmail,
          Email: activeEmail,
          Nama_Lengkap: 'Super Admin LP-GHI',
          Role: 'admin',
          Salt: randomSalt_(),
          Password_Hash: '',
          Aktif: true,
          Created_At: ts,
          Updated_At: ts
        };
        appendRowObj_('Users', newUser);
        matched = newUser;
      } else if (matched.Role !== 'admin' || matched.Aktif === false || String(matched.Aktif).toUpperCase() === 'FALSE') {
        updateRowById_('Users', 'ID', matched.ID, { Role: 'admin', Aktif: true, Email: activeEmail, Updated_At: ts });
        matched.Role = 'admin';
        matched.Aktif = true;
        matched.Email = activeEmail;
      }
      var superCreated = createSession_(matched, activeEmail);
      logAudit_(superCreated.session, 'LOGIN_GOOGLE', 'Auth', matched.ID, 'Super Admin masuk dengan Google: ' + activeEmail);
      return { ok: true, token: superCreated.token, user: superCreated.session };
    }

    if (!matched) {
      throw new Error('Akses ditolak. Email ' + activeEmail + ' belum terdaftar oleh Administrator.');
    }
    if (matched.Aktif === false || String(matched.Aktif).toUpperCase() === 'FALSE') {
      throw new Error('Akun ' + activeEmail + ' sedang dinonaktifkan oleh Administrator.');
    }
    // Pastikan pengguna biasa tidak bisa otomatis menjadi admin
    var role = ['admin', 'bendahara', 'pimpinan'].indexOf(matched.Role) >= 0 ? matched.Role : 'pimpinan';
    matched.Role = role;
    var created = createSession_(matched, activeEmail);
    logAudit_(created.session, 'LOGIN_GOOGLE', 'Auth', matched.ID, 'Pengguna masuk dengan Google: ' + activeEmail);
    return { ok: true, token: created.token, user: created.session };
  });
}

/**
 * Jalankan SATU KALI setelah mengisi ADMIN_USERNAME & ADMIN_PASSWORD di Script Properties
 */
function BootstrapFirstAdmin() {
  var props = PropertiesService.getScriptProperties();
  var username = props.getProperty('ADMIN_USERNAME');
  var password = props.getProperty('ADMIN_PASSWORD');
  var email = normalizeEmail_(props.getProperty('ADMIN_EMAIL') || DEFAULT_PRIMARY_SUPER_ADMIN);
  if (!username || !password) {
    throw new Error('Set properti ADMIN_USERNAME dan ADMIN_PASSWORD pada Script Properties terlebih dahulu.');
  }
  var users = readAll_('Users');
  if (users.some(function(u) { return String(u.Username).toLowerCase() === String(username).toLowerCase(); })) {
    throw new Error('Admin ' + username + ' sudah terdaftar.');
  }
  var salt = randomSalt_();
  var ts = nowISO_();
  appendRowObj_('Users', {
    ID: genId_('USR'),
    Username: username,
    Email: email,
    Nama_Lengkap: 'Administrator LP-GHI',
    Role: 'admin',
    Salt: salt,
    Password_Hash: hashPassword_(password, salt),
    Aktif: true,
    Created_At: ts,
    Updated_At: ts
  });
  props.deleteProperty('ADMIN_PASSWORD');
  return { ok: true, message: 'Admin pertama berhasil dibuat dan properti password sementara telah dibersihkan.' };
}

function Login(username, password) {
  var uName = String(username || '').trim();
  if (!uName || !password) throw new Error('Username dan password wajib diisi.');
  var users = readAll_('Users');
  var user = users.find(function(u) { return String(u.Username).toLowerCase() === uName.toLowerCase(); });
  if (!user || user.Aktif === false || String(user.Aktif).toUpperCase() === 'FALSE') {
    throw new Error('Username tidak ditemukan atau akun dinonaktifkan.');
  }
  if (!user.Password_Hash) {
    throw new Error('Akun ini menggunakan Login Google. Silakan klik "Masuk dengan Akun Google".');
  }
  var computed = hashPassword_(password, user.Salt);
  if (computed !== user.Password_Hash) throw new Error('Password salah.');

  var created = createSession_(user, user.Email);
  logAudit_(created.session, 'LOGIN', 'Auth', user.ID, 'Pengguna berhasil masuk ke sistem');
  return { ok: true, token: created.token, user: created.session };
}

function Logout(token) {
  if (token) CacheService.getScriptCache().remove('SES_' + token);
  return { ok: true };
}

function requireAuth_(token, allowedRoles) {
  if (!token) throw new Error('Sesi berakhir. Silakan login kembali.');
  var raw = CacheService.getScriptCache().get('SES_' + token);
  if (!raw) throw new Error('Sesi tidak valid atau kedaluwarsa. Silakan login kembali.');
  var session = JSON.parse(raw);

  // Verifikasi ulang status aktif & role terbaru dari sheet Users agar perubahan langsung berlaku
  var users = readAll_('Users');
  var current = users.find(function(u) { return u.ID === session.userId; });
  if (!current || current.Aktif === false || String(current.Aktif).toUpperCase() === 'FALSE') {
    CacheService.getScriptCache().remove('SES_' + token);
    throw new Error('Akun telah dinonaktifkan. Silakan hubungi Administrator.');
  }
  session.role = isSuperAdminEmail_(current.Email) ? 'admin' : current.Role;
  session.isSuperAdmin = isSuperAdminEmail_(current.Email);

  if (allowedRoles && allowedRoles.indexOf(session.role) === -1) {
    throw new Error('Akses ditolak. Role "' + session.role + '" tidak memiliki izin untuk aksi ini.');
  }
  return session;
}

function GetSuperAdminEmails(token) {
  requireAuth_(token, ['admin']);
  return { ok: true, emails: getSuperAdminEmails_() };
}

function SetSuperAdminEmails(token, emailsInput) {
  var session = requireAuth_(token, ['admin']);
  if (!session.isSuperAdmin) {
    throw new Error('Hanya Super Admin Utama yang dapat mengubah daftar email Super Admin.');
  }
  var list = Array.isArray(emailsInput) ? parseEmailList_(emailsInput.join(',')) : parseEmailList_(emailsInput);
  if (list.length === 0) {
    throw new Error('Minimal satu email Super Admin yang valid harus ditentukan.');
  }
  PropertiesService.getScriptProperties().setProperty('SUPER_ADMIN_EMAILS', list.join(','));
  logAudit_(session, 'UPDATE_SUPER_ADMIN', 'Users', 'SCRIPT_PROPERTIES', 'Memperbarui SUPER_ADMIN_EMAILS: ' + list.join(', '));
  return { ok: true, emails: list };
}

function GetUsers(token) {
  requireAuth_(token, ['admin']);
  return readAll_('Users').map(function(u) {
    return {
      id: u.ID,
      username: u.Username,
      email: normalizeEmail_(u.Email),
      namaLengkap: u.Nama_Lengkap,
      role: u.Role,
      aktif: !(u.Aktif === false || String(u.Aktif).toUpperCase() === 'FALSE'),
      isSuperAdmin: isSuperAdminEmail_(u.Email),
      updatedAt: u.Updated_At
    };
  });
}

function CreateUser(token, payload) {
  var session = requireAuth_(token, ['admin']);
  return withLock_(function() {
    var users = readAll_('Users');
    var username = String(payload.username || payload.email || '').trim();
    var email = normalizeEmail_(payload.email || '');
    if (!username) throw new Error('Username atau Email wajib diisi.');
    if (users.some(function(u) { return String(u.Username).toLowerCase() === username.toLowerCase(); })) {
      throw new Error('Username sudah digunakan.');
    }
    if (email && users.some(function(u) { return normalizeEmail_(u.Email) === email; })) {
      throw new Error('Email sudah terdaftar.');
    }
    var safeRole = ['admin', 'bendahara', 'pimpinan'].indexOf(payload.role) >= 0 ? payload.role : 'pimpinan';
    var hasPass = payload.password && String(payload.password).length >= 6;
    var salt = randomSalt_();
    var id = genId_('USR');
    var ts = nowISO_();
    appendRowObj_('Users', {
      ID: id,
      Username: username,
      Email: email,
      Nama_Lengkap: String(payload.namaLengkap || username).trim(),
      Role: safeRole,
      Salt: salt,
      Password_Hash: hasPass ? hashPassword_(payload.password, salt) : '',
      Aktif: payload.aktif !== false,
      Created_At: ts,
      Updated_At: ts
    });
    logAudit_(session, 'TAMBAH_USER', 'Users', id, 'Menambah pengguna ' + username + ' (' + safeRole + ')');
    return { ok: true, id: id };
  });
}

function UpdateUser(token, payload) {
  var session = requireAuth_(token, ['admin']);
  return withLock_(function() {
    var users = readAll_('Users');
    var target = users.find(function(u) { return u.ID === payload.id; });
    if (!target) throw new Error('Pengguna tidak ditemukan.');

    var targetEmail = normalizeEmail_(payload.email !== undefined ? payload.email : target.Email);
    var safeRole = ['admin', 'bendahara', 'pimpinan'].indexOf(payload.role) >= 0 ? payload.role : target.Role;
    var aktif = payload.aktif !== undefined ? Boolean(payload.aktif) : !(target.Aktif === false || String(target.Aktif).toUpperCase() === 'FALSE');

    if (isSuperAdminEmail_(target.Email) && (safeRole !== 'admin' || !aktif)) {
      throw new Error('Super Admin Utama tidak dapat diturunkan hak aksesnya atau dinonaktifkan.');
    }
    if (target.ID === session.userId && (!aktif || safeRole !== session.role)) {
      throw new Error('Anda tidak dapat menurunkan role atau menonaktifkan akun sendiri.');
    }

    var patch = {
      Nama_Lengkap: String(payload.namaLengkap || target.Nama_Lengkap).trim(),
      Email: targetEmail,
      Role: safeRole,
      Aktif: aktif,
      Updated_At: nowISO_()
    };
    if (payload.password && String(payload.password).length >= 6) {
      var salt = randomSalt_();
      patch.Salt = salt;
      patch.Password_Hash = hashPassword_(payload.password, salt);
    }
    updateRowById_('Users', 'ID', target.ID, patch);
    logAudit_(session, 'EDIT_USER', 'Users', target.ID, 'Memperbarui pengguna ' + target.Username + ' (' + safeRole + ', ' + (aktif ? 'Aktif' : 'Nonaktif') + ')');
    return { ok: true };
  });
}

function ToggleUserActive(token, userId, aktif) {
  var session = requireAuth_(token, ['admin']);
  return withLock_(function() {
    var users = readAll_('Users');
    var target = users.find(function(u) { return u.ID === userId; });
    if (!target) throw new Error('Pengguna tidak ditemukan.');
    if (isSuperAdminEmail_(target.Email) && !aktif) {
      throw new Error('Super Admin Utama tidak dapat dinonaktifkan.');
    }
    if (target.ID === session.userId && !aktif) {
      throw new Error('Anda tidak dapat menonaktifkan akun sendiri.');
    }
    updateRowById_('Users', 'ID', target.ID, { Aktif: Boolean(aktif), Updated_At: nowISO_() });
    logAudit_(session, 'STATUS_USER', 'Users', target.ID, 'Mengubah status ' + target.Username + ' menjadi ' + (aktif ? 'Aktif' : 'Nonaktif'));
    return { ok: true };
  });
}
`,
  },
  {
    filename: 'Finance.gs',
    description: 'SaveIncome, SaveExpense, GetCashBalance, GetJournal, Transfer, dan Void transaksi.',
    content: `/**
 * Finance.gs – Pemasukan, Pengeluaran, Kas/Bank, & Jurnal Double-Entry
 */

function postJournal_(session, tanggal, keterangan, refModul, refId, lines, status) {
  var totalDebit = 0;
  var totalKredit = 0;
  lines.forEach(function(l) {
    totalDebit += Number(l.debit) || 0;
    totalKredit += Number(l.kredit) || 0;
  });
  if (totalDebit <= 0 || Math.round(totalDebit) !== Math.round(totalKredit)) {
    throw new Error('Jurnal tidak seimbang! Debit=' + totalDebit + ', Kredit=' + totalKredit);
  }
  var journalId = genId_('JRN');
  appendRowObj_('Jurnal_Umum', {
    ID: journalId,
    Nomor_Jurnal: genTxNo_(status === 'koreksi' ? 'JK' : 'JU'),
    Tanggal: tanggal,
    Keterangan: keterangan,
    Ref_Modul: refModul,
    Ref_ID: refId,
    Total_Debit: Math.round(totalDebit),
    Total_Kredit: Math.round(totalKredit),
    Status: status || 'sah',
    Created_At: nowISO_(),
    Created_By: session.username
  });
  lines.forEach(function(l) {
    appendRowObj_('Detail_Jurnal', {
      ID: genId_('DJ'),
      Journal_ID: journalId,
      COA_Kode: l.coaKode,
      COA_Nama: l.coaNama,
      Debit: Math.round(Number(l.debit) || 0),
      Kredit: Math.round(Number(l.kredit) || 0)
    });
  });
  return journalId;
}

function adjustCashBalance_(akunId, delta) {
  var akuns = readAll_('Akun_Kas');
  var akun = akuns.find(function(a) { return a.ID === akunId; });
  if (!akun) throw new Error('Akun kas/bank tidak ditemukan.');
  var next = Math.round((Number(akun.Saldo_Berjalan) || 0) + Number(delta));
  updateRowById_('Akun_Kas', 'ID', akunId, { Saldo_Berjalan: next, Updated_At: nowISO_() });
  return akun;
}

function SaveIncome(token, payload) {
  var session = requireAuth_(token, ['admin', 'bendahara']);
  return withLock_(function() {
    var nominal = assertPositive_(payload.nominal, 'Nominal pemasukan');
    var akun = adjustCashBalance_(payload.akunId, nominal);
    var id = genId_('INC');
    var noTx = genTxNo_('IN');
    var ts = nowISO_();
    var journalId = postJournal_(session, payload.tanggal, 'Pemasukan ' + noTx + ': ' + payload.kategori, 'pemasukan', id, [
      { coaKode: akun.COA_Kode, coaNama: akun.Nama_Akun, debit: nominal, kredit: 0 },
      { coaKode: payload.coaKode || '4901', coaNama: payload.kategori, debit: 0, kredit: nominal }
    ], 'sah');
    appendRowObj_('Pemasukan', {
      ID: id, Nomor_Transaksi: noTx, Tanggal: payload.tanggal, Kategori: payload.kategori,
      Sumber: payload.sumber || '', Keterangan: payload.keterangan || '', Nominal: nominal,
      Metode: payload.metode || 'Tunai', Akun_ID: akun.ID, Akun_Nama: akun.Nama_Akun,
      Petugas: session.namaLengkap, Bukti_URL: payload.buktiUrl || '',
      Sumber_Modul: 'manual', Ref_ID: id, Journal_ID: journalId, Status: 'sah',
      Alasan_Batal: '', Created_At: ts, Updated_At: ts
    });
    appendRowObj_('Mutasi_Kas', {
      ID: genId_('MUT'), Nomor_Transaksi: noTx, Tanggal: payload.tanggal, Tipe: 'masuk',
      Dari_Akun_ID: '', Ke_Akun_ID: akun.ID, Nominal: nominal, Keterangan: payload.kategori,
      Ref_Modul: 'pemasukan', Ref_ID: id, Journal_ID: journalId, Status: 'sah', Created_At: ts
    });
    logAudit_(session, 'TAMBAH', 'Pemasukan', id, noTx + ' Rp ' + nominal);
    return { ok: true, id: id, nomorTransaksi: noTx };
  });
}

function SaveExpense(token, payload) {
  var session = requireAuth_(token, ['admin', 'bendahara']);
  return withLock_(function() {
    var nominal = assertPositive_(payload.nominal, 'Nominal pengeluaran');
    var akun = adjustCashBalance_(payload.akunId, -nominal);
    var id = genId_('EXP');
    var noTx = genTxNo_('OUT');
    var ts = nowISO_();
    var journalId = postJournal_(session, payload.tanggal, 'Pengeluaran ' + noTx + ': ' + payload.kategori, 'pengeluaran', id, [
      { coaKode: payload.coaKode || '5901', coaNama: payload.kategori, debit: nominal, kredit: 0 },
      { coaKode: akun.COA_Kode, coaNama: akun.Nama_Akun, debit: 0, kredit: nominal }
    ], 'sah');
    appendRowObj_('Pengeluaran', {
      ID: id, Nomor_Transaksi: noTx, Tanggal: payload.tanggal, Kategori: payload.kategori,
      Keterangan: payload.keterangan || '', Nominal: nominal, Metode: payload.metode || 'Tunai',
      Akun_ID: akun.ID, Akun_Nama: akun.Nama_Akun, Penerima: payload.penerima || '',
      Petugas: session.namaLengkap, Bukti_URL: payload.buktiUrl || '',
      Sumber_Modul: 'manual', Ref_ID: id, Journal_ID: journalId, Status: 'sah',
      Alasan_Batal: '', Created_At: ts, Updated_At: ts
    });
    appendRowObj_('Mutasi_Kas', {
      ID: genId_('MUT'), Nomor_Transaksi: noTx, Tanggal: payload.tanggal, Tipe: 'keluar',
      Dari_Akun_ID: akun.ID, Ke_Akun_ID: '', Nominal: nominal, Keterangan: payload.kategori,
      Ref_Modul: 'pengeluaran', Ref_ID: id, Journal_ID: journalId, Status: 'sah', Created_At: ts
    });
    logAudit_(session, 'TAMBAH', 'Pengeluaran', id, noTx + ' Rp ' + nominal);
    return { ok: true, id: id, nomorTransaksi: noTx };
  });
}

function SaveTransfer(token, payload) {
  var session = requireAuth_(token, ['admin', 'bendahara']);
  return withLock_(function() {
    if (payload.dariAkunId === payload.keAkunId) throw new Error('Akun asal dan tujuan tidak boleh sama.');
    var nominal = assertPositive_(payload.nominal, 'Nominal transfer');
    var dari = adjustCashBalance_(payload.dariAkunId, -nominal);
    var ke = adjustCashBalance_(payload.keAkunId, nominal);
    var id = genId_('TRF');
    var noTx = genTxNo_('TRF');
    var journalId = postJournal_(session, payload.tanggal, 'Transfer ' + dari.Nama_Akun + ' -> ' + ke.Nama_Akun, 'transfer', id, [
      { coaKode: ke.COA_Kode, coaNama: ke.Nama_Akun, debit: nominal, kredit: 0 },
      { coaKode: dari.COA_Kode, coaNama: dari.Nama_Akun, debit: 0, kredit: nominal }
    ], 'sah');
    appendRowObj_('Mutasi_Kas', {
      ID: id, Nomor_Transaksi: noTx, Tanggal: payload.tanggal, Tipe: 'transfer',
      Dari_Akun_ID: dari.ID, Ke_Akun_ID: ke.ID, Nominal: nominal,
      Keterangan: payload.keterangan || 'Transfer antar rekening',
      Ref_Modul: 'transfer', Ref_ID: id, Journal_ID: journalId, Status: 'sah', Created_At: nowISO_()
    });
    logAudit_(session, 'TRANSFER', 'Kas_Bank', id, noTx + ' Rp ' + nominal);
    return { ok: true, id: id };
  });
}

function GetCashBalance(token) {
  requireAuth_(token, ['admin', 'bendahara', 'pimpinan']);
  return readAll_('Akun_Kas');
}

function GetJournal(token) {
  requireAuth_(token, ['admin', 'bendahara', 'pimpinan']);
  var headers = readAll_('Jurnal_Umum');
  var details = readAll_('Detail_Jurnal');
  return headers.map(function(h) {
    h.lines = details.filter(function(d) { return d.Journal_ID === h.ID; });
    return h;
  });
}
`,
  },
  {
    filename: 'Student.gs',
    description: 'SaveStudent() dan SavePayment() yang otomatis terhubung ke Pemasukan & Jurnal tanpa duplikasi.',
    content: `/**
 * Student.gs – Data Siswa & Pembayaran Pendidikan Terintegrasi
 */

function SaveStudent(token, payload) {
  var session = requireAuth_(token, ['admin', 'bendahara']);
  return withLock_(function() {
    var ts = nowISO_();
    var id = payload.id || genId_('SSW');
    if (payload.id) {
      updateRowById_('Data_Siswa', 'ID', id, {
        NIS: payload.nis, Nama_Lengkap: payload.nama, Jenis_Kelamin: payload.jenisKelamin,
        Alamat: payload.alamat || '', WhatsApp: payload.whatsapp || '', Program: payload.program,
        Angkatan: payload.angkatan, Tanggal_Masuk: payload.tanggalMasuk,
        Total_Biaya: Math.round(Number(payload.totalBiaya) || 0), Status: payload.status || 'Aktif',
        Updated_At: ts
      });
      logAudit_(session, 'EDIT', 'Data_Siswa', id, 'Edit siswa ' + payload.nama);
    } else {
      appendRowObj_('Data_Siswa', {
        ID: id, NIS: payload.nis, Nama_Lengkap: payload.nama, Jenis_Kelamin: payload.jenisKelamin,
        Alamat: payload.alamat || '', WhatsApp: payload.whatsapp || '', Program: payload.program,
        Angkatan: payload.angkatan, Tanggal_Masuk: payload.tanggalMasuk,
        Total_Biaya: Math.round(Number(payload.totalBiaya) || 0), Status: payload.status || 'Aktif',
        Created_At: ts, Updated_At: ts
      });
      logAudit_(session, 'TAMBAH', 'Data_Siswa', id, 'Tambah siswa ' + payload.nama);
    }
    return { ok: true, id: id };
  });
}

function SavePayment(token, payload) {
  var session = requireAuth_(token, ['admin', 'bendahara']);
  return withLock_(function() {
    var nominal = assertPositive_(payload.nominal, 'Nominal pembayaran');
    var student = readAll_('Data_Siswa').find(function(s) { return s.ID === payload.studentId; });
    if (!student) throw new Error('Siswa tidak ditemukan.');
    var akun = adjustCashBalance_(payload.akunId, nominal);
    var payId = genId_('PAY');
    var incId = genId_('INC');
    var kuitansi = genTxNo_('KWT');
    var ts = nowISO_();
    var kategori = payload.jenis === 'pendaftaran' ? 'Uang pendaftaran siswa' : 'Biaya pendidikan';
    var coaKode = payload.jenis === 'pendaftaran' ? '4101' : '4102';

    var journalId = postJournal_(session, payload.tanggal, 'Pembayaran Siswa ' + kuitansi + ' – ' + student.Nama_Lengkap, 'pembayaran_siswa', payId, [
      { coaKode: akun.COA_Kode, coaNama: akun.Nama_Akun, debit: nominal, kredit: 0 },
      { coaKode: coaKode, coaNama: kategori, debit: 0, kredit: nominal }
    ], 'sah');

    appendRowObj_('Pembayaran_Siswa', {
      ID: payId, Nomor_Kuitansi: kuitansi, Student_ID: student.ID, NIS: student.NIS,
      Nama_Siswa: student.Nama_Lengkap, Program: student.Program, Angkatan: student.Angkatan,
      Jenis: payload.jenis, Tanggal: payload.tanggal, Nominal: nominal,
      Metode: payload.metode || 'Tunai', Akun_ID: akun.ID, Akun_Nama: akun.Nama_Akun,
      Keterangan: payload.keterangan || '', Petugas: session.namaLengkap, Bukti_URL: payload.buktiUrl || '',
      Income_ID: incId, Journal_ID: journalId, Status: 'sah', Alasan_Batal: '', Created_At: ts, Updated_At: ts
    });

    // Otomatis tercatat di Pemasukan SEKALI saja dengan Sumber_Modul = 'pembayaran_siswa'
    appendRowObj_('Pemasukan', {
      ID: incId, Nomor_Transaksi: kuitansi, Tanggal: payload.tanggal, Kategori: kategori,
      Sumber: student.Nama_Lengkap + ' (' + student.NIS + ')',
      Keterangan: payload.jenis + ' – ' + student.Program, Nominal: nominal,
      Metode: payload.metode || 'Tunai', Akun_ID: akun.ID, Akun_Nama: akun.Nama_Akun,
      Petugas: session.namaLengkap, Bukti_URL: payload.buktiUrl || '',
      Sumber_Modul: 'pembayaran_siswa', Ref_ID: payId, Journal_ID: journalId, Status: 'sah',
      Alasan_Batal: '', Created_At: ts, Updated_At: ts
    });

    appendRowObj_('Mutasi_Kas', {
      ID: genId_('MUT'), Nomor_Transaksi: kuitansi, Tanggal: payload.tanggal, Tipe: 'masuk',
      Dari_Akun_ID: '', Ke_Akun_ID: akun.ID, Nominal: nominal,
      Keterangan: 'Pembayaran Siswa ' + student.Nama_Lengkap,
      Ref_Modul: 'pembayaran_siswa', Ref_ID: payId, Journal_ID: journalId, Status: 'sah', Created_At: ts
    });

    logAudit_(session, 'BAYAR_SISWA', 'Pembayaran_Siswa', payId, kuitansi + ' Rp ' + nominal);
    return { ok: true, id: payId, nomorKuitansi: kuitansi };
  });
}
`,
  },
  {
    filename: 'Invoice.gs',
    description: 'Modul lengkap Invoice Pembayaran Siswa: penomoran atomik LockService, CRUD draft, pembayaran idempoten, pembatalan, PDF A4, dan kwitansi.',
    content: `/**
 * Invoice.gs – Modul Invoice Pembayaran Siswa LP-GHI FINANCE
 * Terintegrasi penuh dengan Data_Siswa, Pembayaran_Siswa, Pemasukan, Mutasi_Kas, Jurnal_Umum, Akun_Kas & Audit_Log.
 */

function invTodayISO_() {
  return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
}

function invRp_(n) {
  return 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');
}

function invTerbilang_(angka) {
  var n = Math.floor(Math.abs(Number(angka) || 0));
  if (n === 0) return 'Nol Rupiah';
  var satuan = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
  function cv(x) {
    if (x < 12) return satuan[x];
    if (x < 20) return cv(x - 10) + ' Belas';
    if (x < 100) return (cv(Math.floor(x / 10)) + ' Puluh ' + cv(x % 10)).trim();
    if (x < 200) return ('Seratus ' + cv(x - 100)).trim();
    if (x < 1000) return (cv(Math.floor(x / 100)) + ' Ratus ' + cv(x % 100)).trim();
    if (x < 2000) return ('Seribu ' + cv(x - 1000)).trim();
    if (x < 1000000) return (cv(Math.floor(x / 1000)) + ' Ribu ' + cv(x % 1000)).trim();
    if (x < 1000000000) return (cv(Math.floor(x / 1000000)) + ' Juta ' + cv(x % 1000000)).trim();
    if (x < 1000000000000) return (cv(Math.floor(x / 1000000000)) + ' Miliar ' + cv(x % 1000000000)).trim();
    return String(x);
  }
  return cv(n) + ' Rupiah';
}

function resolveInvStatus_(status, totalTagihan, totalPembayaran, jatuhTempo) {
  if (status === 'DRAFT' || status === 'DIBATALKAN') return status;
  var total = Math.max(0, Math.round(Number(totalTagihan) || 0));
  var paid = Math.max(0, Math.round(Number(totalPembayaran) || 0));
  if (total > 0 && paid >= total) return 'LUNAS';
  var jt = String(jatuhTempo || '').slice(0, 10);
  if (jt && jt < invTodayISO_()) return 'JATUH TEMPO';
  if (paid > 0) return 'DIBAYAR SEBAGIAN';
  return 'BELUM LUNAS';
}

/**
 * Menghasilkan nomor invoice otomatis: INV/LP-GHI/TAHUN/NOMOR (dimulai dari 001 tiap tahun).
 * Harus dipanggil di dalam LockService agar bebas duplikasi. Nomor dibatalkan tidak pernah dipakai ulang.
 */
function GenerateInvoiceNumber(tanggalInvoice) {
  var yr = String(tanggalInvoice || invTodayISO_()).slice(0, 4);
  if (!/^\\d{4}$/.test(yr)) yr = String(new Date().getFullYear());
  var prefix = PropertiesService.getScriptProperties().getProperty('INVOICE_PREFIX') || 'INV/LP-GHI';
  var fullPrefix = prefix.replace(/\\/+$/, '') + '/' + yr + '/';

  var rows = readAll_('Invoice');
  var maxSeq = 0;
  rows.forEach(function(r) {
    var no = String(r.Nomor_Invoice || '');
    if (no.indexOf(fullPrefix) === 0) {
      var seq = parseInt(no.slice(fullPrefix.length), 10);
      if (isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  });
  var next = ('000' + (maxSeq + 1)).slice(-3);
  return fullPrefix + next;
}

/**
 * Menghasilkan nomor kwitansi resmi otomatis: KWT/LP-GHI/TAHUN/NOMOR.
 */
function GenerateReceiptNumber(tanggalPembayaran) {
  var yr = String(tanggalPembayaran || invTodayISO_()).slice(0, 4);
  if (!/^\\d{4}$/.test(yr)) yr = String(new Date().getFullYear());
  var prefix = PropertiesService.getScriptProperties().getProperty('RECEIPT_PREFIX') || 'KWT/LP-GHI';
  var fullPrefix = prefix.replace(/\\/+$/, '') + '/' + yr + '/';

  var rows = readAll_('Pembayaran_Invoice');
  var maxSeq = 0;
  rows.forEach(function(r) {
    var no = String(r.Nomor_Kwitansi || '');
    if (no.indexOf(fullPrefix) === 0) {
      var seq = parseInt(no.slice(fullPrefix.length), 10);
      if (isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  });
  var next = ('000' + (maxSeq + 1)).slice(-3);
  return fullPrefix + next;
}

function buildInvoiceItems_(idInvoice, p) {
  var bp = Math.max(0, Math.round(Number(p.biayaPendidikan) || 0));
  var up = Math.max(0, Math.round(Number(p.uangPendaftaran) || 0));
  var bt = Math.max(0, Math.round(Number(p.biayaPelatihan) || 0));
  var bl = Math.max(0, Math.round(Number(p.biayaLainnya) || 0));
  var disc = Math.max(0, Math.round(Number(p.diskon) || 0));
  var totalBiaya = bp + up + bt + bl;
  if (disc > totalBiaya) throw new Error('Diskon tidak boleh melebihi total biaya.');
  var totalTagihan = totalBiaya - disc;

  var items = [];
  if (bp > 0) items.push({ ID_Detail: genId_('DTL'), ID_Invoice: idInvoice, Deskripsi: 'Biaya Pendidikan', Qty: 1, Harga: bp, Diskon: 0, Subtotal: bp });
  if (up > 0) items.push({ ID_Detail: genId_('DTL'), ID_Invoice: idInvoice, Deskripsi: 'Uang Pendaftaran', Qty: 1, Harga: up, Diskon: 0, Subtotal: up });
  if (bt > 0) items.push({ ID_Detail: genId_('DTL'), ID_Invoice: idInvoice, Deskripsi: 'Biaya Pelatihan', Qty: 1, Harga: bt, Diskon: 0, Subtotal: bt });
  if (bl > 0) items.push({ ID_Detail: genId_('DTL'), ID_Invoice: idInvoice, Deskripsi: p.deskripsiLainnya || 'Biaya Lainnya', Qty: 1, Harga: bl, Diskon: 0, Subtotal: bl });
  if (disc > 0 && items.length > 0) {
    var last = items[items.length - 1];
    var applied = Math.min(disc, last.Harga);
    last.Diskon = applied;
    last.Subtotal = last.Harga - applied;
  }
  return { bp: bp, up: up, bt: bt, bl: bl, disc: disc, totalBiaya: totalBiaya, totalTagihan: totalTagihan, items: items };
}

/**
 * Membuat invoice baru (belum dicatat sebagai pemasukan kas sampai ada pembayaran diterima).
 */
function CreateInvoice(token, payload) {
  var session = requireAuth_(token, ['admin', 'bendahara']);
  return withLock_(function() {
    var student = readAll_('Data_Siswa').find(function(s) { return s.ID === payload.studentId; });
    if (!student) throw new Error('Siswa tidak ditemukan di Data_Siswa.');

    var tglInv = String(payload.tanggalInvoice || invTodayISO_()).slice(0, 10);
    var tglJT = String(payload.tanggalJatuhTempo || tglInv).slice(0, 10);
    var idInvoice = genId_('INV');
    var calc = buildInvoiceItems_(idInvoice, payload);
    if (calc.totalTagihan <= 0) throw new Error('Total tagihan harus lebih dari Rp0.');

    // Pencegahan duplikasi invoice aktif untuk tagihan yang sama
    var dup = readAll_('Invoice').find(function(i) {
      return i.ID_Siswa === student.ID && i.Status !== 'DIBATALKAN' && Math.round(Number(i.Total_Tagihan) || 0) === calc.totalTagihan;
    });
    if (dup) {
      if (!payload.allowDuplicate) {
        throw new Error('Siswa sudah memiliki invoice aktif ' + dup.Nomor_Invoice + ' dengan nominal sama.');
      }
      if (session.role !== 'admin') {
        throw new Error('Persetujuan Admin diperlukan untuk membuat invoice duplikat.');
      }
      if (!String(payload.alasanDuplikat || '').trim()) {
        throw new Error('Alasan pembuatan invoice duplikat wajib diisi.');
      }
    }

    var nomor = GenerateInvoiceNumber(tglInv);
    var statusAwal = payload.status === 'DRAFT' ? 'DRAFT' : resolveInvStatus_('BELUM LUNAS', calc.totalTagihan, 0, tglJT);
    var ts = nowISO_();

    appendRowObj_('Invoice', {
      ID_Invoice: idInvoice,
      Nomor_Invoice: nomor,
      Tanggal_Invoice: tglInv,
      Tanggal_Jatuh_Tempo: tglJT,
      ID_Siswa: student.ID,
      Nama_Siswa: student.Nama_Lengkap,
      Program: student.Program,
      Total_Tagihan: calc.totalTagihan,
      Total_Pembayaran: 0,
      Sisa_Tagihan: calc.totalTagihan,
      Status: statusAwal,
      Catatan: String(payload.catatan || ''),
      Dibuat_Oleh: session.namaLengkap,
      Timestamp: ts,
      NIS: student.NIS,
      Angkatan: student.Angkatan,
      WhatsApp: student.WhatsApp || '',
      Total_Biaya: calc.totalBiaya,
      Diskon: calc.disc,
      Biaya_Pendidikan: calc.bp,
      Uang_Pendaftaran: calc.up,
      Biaya_Pelatihan: calc.bt,
      Biaya_Lainnya: calc.bl,
      Alasan_Batal: '',
      Alasan_Duplikat: String(payload.alasanDuplikat || '')
    });

    calc.items.forEach(function(it) { appendRowObj_('Detail_Invoice', it); });
    logAudit_(session, 'BUAT_INVOICE', 'Invoice', idInvoice, nomor + ' – ' + student.Nama_Lengkap + ' Rp ' + calc.totalTagihan + ' (' + statusAwal + ')');
    return { ok: true, idInvoice: idInvoice, nomorInvoice: nomor, status: statusAwal, totalTagihan: calc.totalTagihan };
  });
}

function GetInvoiceList(token, filters) {
  requireAuth_(token, ['admin', 'bendahara', 'pimpinan']);
  var f = filters || {};
  var rows = readAll_('Invoice').map(function(r) {
    r.Status_Efektif = resolveInvStatus_(r.Status, r.Total_Tagihan, r.Total_Pembayaran, r.Tanggal_Jatuh_Tempo);
    return r;
  });
  return rows.filter(function(r) {
    if (f.status && f.status !== 'ALL' && r.Status_Efektif !== f.status) return false;
    if (f.tahun && f.tahun !== 'ALL' && String(r.Tanggal_Invoice).slice(0, 4) !== String(f.tahun)) return false;
    if (f.program && f.program !== 'ALL' && r.Program !== f.program) return false;
    if (f.angkatan && f.angkatan !== 'ALL' && String(r.Angkatan) !== String(f.angkatan)) return false;
    if (f.q) {
      var q = String(f.q).toLowerCase();
      var hay = (r.Nomor_Invoice + ' ' + r.Nama_Siswa + ' ' + r.NIS + ' ' + r.Program).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });
}

function GetInvoiceDetail(token, idInvoice) {
  requireAuth_(token, ['admin', 'bendahara', 'pimpinan']);
  var inv = readAll_('Invoice').find(function(i) { return i.ID_Invoice === idInvoice; });
  if (!inv) throw new Error('Invoice tidak ditemukan.');
  inv.Status_Efektif = resolveInvStatus_(inv.Status, inv.Total_Tagihan, inv.Total_Pembayaran, inv.Tanggal_Jatuh_Tempo);
  var details = readAll_('Detail_Invoice').filter(function(d) { return d.ID_Invoice === idInvoice; });
  var payments = readAll_('Pembayaran_Invoice').filter(function(p) { return p.ID_Invoice === idInvoice; });
  return { ok: true, invoice: inv, details: details, payments: payments };
}

function UpdateInvoiceDraft(token, payload) {
  var session = requireAuth_(token, ['admin', 'bendahara']);
  return withLock_(function() {
    var inv = readAll_('Invoice').find(function(i) { return i.ID_Invoice === payload.idInvoice; });
    if (!inv) throw new Error('Invoice tidak ditemukan.');
    if (inv.Status !== 'DRAFT') throw new Error('Hanya invoice berstatus DRAFT yang dapat diedit.');

    var calc = buildInvoiceItems_(inv.ID_Invoice, payload);
    if (calc.totalTagihan <= 0) throw new Error('Total tagihan harus lebih dari Rp0.');
    var tglInv = String(payload.tanggalInvoice || inv.Tanggal_Invoice).slice(0, 10);
    var tglJT = String(payload.tanggalJatuhTempo || inv.Tanggal_Jatuh_Tempo).slice(0, 10);
    var nextStatus = payload.publishNow ? resolveInvStatus_('BELUM LUNAS', calc.totalTagihan, 0, tglJT) : 'DRAFT';

    updateRowById_('Invoice', 'ID_Invoice', inv.ID_Invoice, {
      Tanggal_Invoice: tglInv,
      Tanggal_Jatuh_Tempo: tglJT,
      Total_Biaya: calc.totalBiaya,
      Diskon: calc.disc,
      Total_Tagihan: calc.totalTagihan,
      Sisa_Tagihan: calc.totalTagihan,
      Status: nextStatus,
      Catatan: String(payload.catatan !== undefined ? payload.catatan : inv.Catatan),
      Biaya_Pendidikan: calc.bp,
      Uang_Pendaftaran: calc.up,
      Biaya_Pelatihan: calc.bt,
      Biaya_Lainnya: calc.bl
    });

    // Replace detail rows for this draft
    var sheet = getSpreadsheet_().getSheetByName('Detail_Invoice');
    var allDetails = readAll_('Detail_Invoice').filter(function(d) { return d.ID_Invoice === inv.ID_Invoice; });
    for (var i = allDetails.length - 1; i >= 0; i--) {
      sheet.deleteRow(allDetails[i]._row);
    }
    calc.items.forEach(function(it) { appendRowObj_('Detail_Invoice', it); });

    logAudit_(session, 'EDIT_DRAFT_INVOICE', 'Invoice', inv.ID_Invoice, inv.Nomor_Invoice + ' diperbarui (' + nextStatus + ')');
    return { ok: true, status: nextStatus, totalTagihan: calc.totalTagihan };
  });
}

function CancelInvoice(token, idInvoice, alasan) {
  var session = requireAuth_(token, ['admin']);
  return withLock_(function() {
    var inv = readAll_('Invoice').find(function(i) { return i.ID_Invoice === idInvoice; });
    if (!inv) throw new Error('Invoice tidak ditemukan.');
    if (inv.Status === 'DIBATALKAN') throw new Error('Invoice sudah dibatalkan.');
    if (Number(inv.Total_Pembayaran) > 0) {
      throw new Error('Invoice memiliki pembayaran sah. Batalkan pembayaran terkait terlebih dahulu.');
    }
    var reason = String(alasan || 'Dibatalkan oleh Administrator').slice(0, 300);
    updateRowById_('Invoice', 'ID_Invoice', idInvoice, { Status: 'DIBATALKAN', Alasan_Batal: reason });
    logAudit_(session, 'BATAL_INVOICE', 'Invoice', idInvoice, inv.Nomor_Invoice + ' dibatalkan: ' + reason);
    return { ok: true };
  });
}

/**
 * Mencatat pembayaran invoice secara atomik (LockService + Idempotency Key)
 * Otomatis memperbarui Invoice, Pembayaran_Invoice, Pembayaran_Siswa, Pemasukan (SEKALI), Mutasi_Kas, Jurnal_Umum, Akun_Kas & Audit_Log.
 */
function SaveInvoicePayment(token, payload) {
  var session = requireAuth_(token, ['admin', 'bendahara']);
  return withLock_(function() {
    var nominal = assertPositive_(payload.nominal, 'Nominal pembayaran');
    var idemKey = String(payload.idempotencyKey || genId_('IDEM')).trim();

    // Idempotency check: cegah pencatatan pemasukan & jurnal ganda
    var existingPay = readAll_('Pembayaran_Invoice').find(function(p) { return p.Idempotency_Key === idemKey; });
    if (existingPay) {
      return { ok: true, alreadyProcessed: true, idPembayaran: existingPay.ID_Pembayaran, nomorKwitansi: existingPay.Nomor_Kwitansi };
    }

    var inv = readAll_('Invoice').find(function(i) { return i.ID_Invoice === payload.idInvoice; });
    if (!inv) throw new Error('Invoice tidak ditemukan.');
    if (inv.Status === 'DRAFT') throw new Error('Invoice DRAFT harus diterbitkan terlebih dahulu.');
    if (inv.Status === 'DIBATALKAN') throw new Error('Invoice sudah dibatalkan.');
    var sisaSaatIni = Math.max(0, Math.round(Number(inv.Total_Tagihan) - Number(inv.Total_Pembayaran)));
    if (sisaSaatIni <= 0) throw new Error('Invoice sudah LUNAS.');
    if (nominal > sisaSaatIni) throw new Error('Nominal melebihi sisa tagihan (' + invRp_(sisaSaatIni) + ').');

    var tglBayar = String(payload.tanggalPembayaran || invTodayISO_()).slice(0, 10);
    var payId = genId_('INVP');
    var incId = genId_('INC');
    var kwitansi = GenerateReceiptNumber(tglBayar);
    var ts = nowISO_();
    var kategori = Number(inv.Biaya_Pendidikan) > 0 ? 'Biaya pendidikan' : (Number(inv.Uang_Pendaftaran) > 0 ? 'Uang pendaftaran siswa' : 'Biaya pelatihan');
    var coaKode = kategori === 'Uang pendaftaran siswa' ? '4101' : (kategori === 'Biaya pelatihan' ? '4103' : '4102');

    // Validasi akun kas terlebih dahulu sebelum mutasi
    var akun = readAll_('Akun_Kas').find(function(a) { return a.ID === payload.akunId; });
    if (!akun) throw new Error('Akun kas/bank tidak ditemukan.');

    var journalId = postJournal_(session, tglBayar, 'Pembayaran Invoice ' + inv.Nomor_Invoice + ' (' + kwitansi + ')', 'pembayaran_invoice', payId, [
      { coaKode: akun.COA_Kode, coaNama: akun.Nama_Akun, debit: nominal, kredit: 0 },
      { coaKode: coaKode, coaNama: kategori, debit: 0, kredit: nominal }
    ], 'sah');

    adjustCashBalance_(akun.ID, nominal);

    var totalBayarBaru = Math.round(Number(inv.Total_Pembayaran) || 0) + nominal;
    var sisaBaru = Math.max(0, Math.round(Number(inv.Total_Tagihan) || 0) - totalBayarBaru);
    var statusBaru = resolveInvStatus_('BELUM LUNAS', inv.Total_Tagihan, totalBayarBaru, inv.Tanggal_Jatuh_Tempo);

    updateRowById_('Invoice', 'ID_Invoice', inv.ID_Invoice, {
      Total_Pembayaran: totalBayarBaru,
      Sisa_Tagihan: sisaBaru,
      Status: statusBaru
    });

    appendRowObj_('Pembayaran_Invoice', {
      ID_Pembayaran: payId,
      ID_Invoice: inv.ID_Invoice,
      Nomor_Kwitansi: kwitansi,
      Tanggal_Pembayaran: tglBayar,
      Nominal: nominal,
      Metode: payload.metode || 'Transfer Bank',
      Akun_Kas: akun.Nama_Akun,
      Petugas: session.namaLengkap,
      Status_Transaksi: 'sah',
      Timestamp: ts,
      Akun_ID: akun.ID,
      Idempotency_Key: idemKey,
      Income_ID: incId,
      Journal_ID: journalId,
      Student_Payment_ID: payId,
      Keterangan: String(payload.keterangan || 'Pembayaran invoice ' + inv.Nomor_Invoice),
      Alasan_Batal: ''
    });

    // Sinkron ke Pembayaran_Siswa (ID sama) & Pemasukan (SEKALI saja!)
    appendRowObj_('Pembayaran_Siswa', {
      ID: payId, Nomor_Kuitansi: kwitansi, Student_ID: inv.ID_Siswa, NIS: inv.NIS,
      Nama_Siswa: inv.Nama_Siswa, Program: inv.Program, Angkatan: inv.Angkatan,
      Jenis: sisaBaru === 0 ? 'pelunasan' : (Number(inv.Total_Pembayaran) === 0 ? 'dp' : 'cicilan'),
      Tanggal: tglBayar, Nominal: nominal, Metode: payload.metode || 'Transfer Bank',
      Akun_ID: akun.ID, Akun_Nama: akun.Nama_Akun,
      Keterangan: 'Invoice ' + inv.Nomor_Invoice, Petugas: session.namaLengkap,
      Bukti_URL: inv.Nomor_Invoice, Income_ID: incId, Journal_ID: journalId,
      Status: 'sah', Alasan_Batal: '', Created_At: ts, Updated_At: ts
    });

    appendRowObj_('Pemasukan', {
      ID: incId, Nomor_Transaksi: kwitansi, Tanggal: tglBayar, Kategori: kategori,
      Sumber: inv.Nama_Siswa + ' (' + inv.NIS + ')',
      Keterangan: 'Pembayaran Invoice ' + inv.Nomor_Invoice, Nominal: nominal,
      Metode: payload.metode || 'Transfer Bank', Akun_ID: akun.ID, Akun_Nama: akun.Nama_Akun,
      Petugas: session.namaLengkap, Bukti_URL: inv.Nomor_Invoice,
      Sumber_Modul: 'pembayaran_siswa', Ref_ID: payId, Journal_ID: journalId,
      Status: 'sah', Alasan_Batal: '', Created_At: ts, Updated_At: ts
    });

    appendRowObj_('Mutasi_Kas', {
      ID: genId_('MUT'), Nomor_Transaksi: kwitansi, Tanggal: tglBayar, Tipe: 'masuk',
      Dari_Akun_ID: '', Ke_Akun_ID: akun.ID, Nominal: nominal,
      Keterangan: 'Pembayaran Invoice ' + inv.Nomor_Invoice + ' – ' + inv.Nama_Siswa,
      Ref_Modul: 'pembayaran_invoice', Ref_ID: payId, Journal_ID: journalId, Status: 'sah', Created_At: ts
    });

    logAudit_(session, 'BAYAR_INVOICE', 'Invoice', payId, kwitansi + ' ' + inv.Nomor_Invoice + ' Rp ' + nominal + ' -> ' + statusBaru);
    return { ok: true, idPembayaran: payId, nomorKwitansi: kwitansi, statusInvoice: statusBaru, sisaTagihan: sisaBaru };
  });
}

function GetInvoicePaymentHistory(token, filters) {
  requireAuth_(token, ['admin', 'bendahara', 'pimpinan']);
  var f = filters || {};
  var invMap = {};
  readAll_('Invoice').forEach(function(i) { invMap[i.ID_Invoice] = i; });
  return readAll_('Pembayaran_Invoice').filter(function(p) {
    if (f.idInvoice && p.ID_Invoice !== f.idInvoice) return false;
    return true;
  }).map(function(p) {
    var inv = invMap[p.ID_Invoice] || {};
    p.Nomor_Invoice = inv.Nomor_Invoice || '';
    p.Nama_Siswa = inv.Nama_Siswa || '';
    p.Program = inv.Program || '';
    return p;
  });
}

function UpdateInvoiceStatus(token) {
  var session = requireAuth_(token, ['admin', 'bendahara']);
  return withLock_(function() {
    var rows = readAll_('Invoice');
    var updated = 0;
    rows.forEach(function(r) {
      if (r.Status === 'DRAFT' || r.Status === 'DIBATALKAN') return;
      var effective = resolveInvStatus_(r.Status, r.Total_Tagihan, r.Total_Pembayaran, r.Tanggal_Jatuh_Tempo);
      if (effective !== r.Status) {
        updateRowById_('Invoice', 'ID_Invoice', r.ID_Invoice, { Status: effective });
        updated++;
      }
    });
    if (updated > 0) logAudit_(session, 'SYNC_STATUS_INVOICE', 'Invoice', 'batch', updated + ' invoice diperbarui');
    return { ok: true, updatedCount: updated };
  });
}

function invEscHtml_(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function invBasePrintCss_() {
  return '@page { size: A4 portrait; margin: 15mm; @top-left{content:none;} @top-center{content:none;} @top-right{content:none;} @bottom-left{content:none;} @bottom-center{content:none;} @bottom-right{content:none;} } ' +
    '* { box-sizing: border-box; font-family: "Inter", Arial, sans-serif; } ' +
    'body { margin: 0; padding: 0; background: #FFFFFF; color: #10243A; font-size: 10.5px; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact; } ' +
    '.invoice-container { width: 100%; background: #FFFFFF; margin: 0; box-shadow: none; } ' +
    '.keep { break-inside: avoid; page-break-inside: avoid; } ' +
    '.hdr { background: #10243A; color: #FFFFFF; padding: 16px 20px; border-bottom: 5px solid #D4AF37; display: table; width: 100%; } ' +
    '.hdr-l, .hdr-r { display: table-cell; vertical-align: middle; } ' +
    '.hdr-r { text-align: right; width: 38%; } ' +
    '.tbl { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 10px; } ' +
    '.tbl th { background: #10243A; color: #FFFFFF; padding: 7px 8px; border: 1px solid #10243A; } ' +
    '.tbl td { padding: 6px 8px; border: 1px solid #E2E8F0; } ' +
    '.tbl tr { break-inside: avoid; page-break-inside: avoid; } ' +
    '.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; } ' +
    '.muted { color: #475569; } ' +
    '.ftr { margin-top: 18px; padding-top: 8px; border-top: 1px solid #E2E8F0; font-size: 8.5px; color: #94A3B8; display: table; width: 100%; } ' +
    '@media print { body { background: white; } .no-print { display: none !important; } .invoice-container { width: 100%; box-shadow: none; margin: 0; } }';
}

function GenerateInvoicePDF(token, idInvoice) {
  requireAuth_(token, ['admin', 'bendahara', 'pimpinan']);
  var data = GetInvoiceDetail(token, idInvoice);
  var inv = data.invoice;
  var sahPays = (data.payments || []).filter(function(p) { return p.Status_Transaksi === 'sah'; });
  var rowsHtml = data.details.map(function(d, idx) {
    return '<tr><td style="text-align:center;">' + (idx + 1) + '</td><td>' + invEscHtml_(d.Deskripsi) + '</td><td style="text-align:center;">' + (d.Qty || 1) + '</td><td class="num">' + invRp_(d.Harga) + '</td><td class="num" style="color:#B91C1C;">' + invRp_(d.Diskon || 0) + '</td><td class="num"><strong>' + invRp_(d.Subtotal) + '</strong></td></tr>';
  }).join('');
  var payRows = sahPays.length ? '<div class="keep" style="margin-top:14px;"><div style="font-size:9px;font-weight:bold;letter-spacing:0.06em;margin-bottom:4px;">RIWAYAT PEMBAYARAN SAH</div>' +
    '<table class="tbl" style="margin-top:0;"><thead><tr style="background:#1A3654;"><th style="background:#1A3654;text-align:left;">No. Kwitansi</th><th style="background:#1A3654;text-align:left;">Tanggal</th><th style="background:#1A3654;text-align:left;">Metode</th><th style="background:#1A3654;text-align:left;">Akun</th><th style="background:#1A3654;text-align:right;">Nominal</th></tr></thead><tbody>' +
    sahPays.map(function(p) { return '<tr><td>' + invEscHtml_(p.Nomor_Kwitansi) + '</td><td>' + invEscHtml_(p.Tanggal_Pembayaran) + '</td><td>' + invEscHtml_(p.Metode) + '</td><td>' + invEscHtml_(p.Akun_Kas) + '</td><td class="num"><strong>' + invRp_(p.Nominal) + '</strong></td></tr>'; }).join('') +
    '</tbody></table></div>' : '';
  var html = '<!doctype html><html><head><meta charset="utf-8"/><style>' + invBasePrintCss_() + '</style></head><body>' +
    '<div class="invoice-container">' +
    '<div class="hdr keep"><div class="hdr-l"><h2 style="margin:0;font-size:15px;letter-spacing:0.02em;">GRAND HOSPITALITY INSTITUTE</h2>' +
    '<div style="color:#E7CC6B;font-size:9.5px;font-weight:bold;margin-top:2px;">LP-GHI FINANCE</div></div>' +
    '<div class="hdr-r"><div style="font-size:20px;font-weight:800;letter-spacing:0.12em;">INVOICE</div>' +
    '<div style="color:#E7CC6B;font-size:10px;font-weight:bold;margin-top:3px;">' + invEscHtml_(inv.Nomor_Invoice) + '</div>' +
    '<div style="font-size:8.5px;font-weight:bold;margin-top:2px;">STATUS: ' + invEscHtml_(inv.Status_Efektif || inv.Status) + '</div></div></div>' +
    '<table style="width:100%;margin-top:16px;border-bottom:1px solid #E2E8F0;padding-bottom:10px;" class="keep"><tr>' +
    '<td style="vertical-align:top;width:55%;">' +
    '<div style="font-size:8.5px;font-weight:bold;color:#B08E22;letter-spacing:0.08em;">TAGIHAN KEPADA</div>' +
    '<div style="font-size:13px;font-weight:bold;margin-top:2px;">' + invEscHtml_(inv.Nama_Siswa) + '</div>' +
    '<div class="muted">NIS: ' + invEscHtml_(inv.NIS) + '</div>' +
    '<div class="muted">Program: ' + invEscHtml_(inv.Program) + '</div>' +
    '<div class="muted">Angkatan: ' + invEscHtml_(inv.Angkatan) + '</div>' +
    '</td>' +
    '<td style="vertical-align:top;width:45%;background:#F4F6F9;border:1px solid #E2E8F0;padding:10px 12px;border-radius:6px;">' +
    '<div style="margin-bottom:4px;"><span class="muted">Tanggal Penerbitan:</span> <strong style="float:right;">' + invEscHtml_(inv.Tanggal_Invoice) + '</strong></div>' +
    '<div style="margin-bottom:4px;"><span class="muted">Jatuh Tempo:</span> <strong style="float:right;">' + invEscHtml_(inv.Tanggal_Jatuh_Tempo) + '</strong></div>' +
    '<div><span class="muted">Petugas:</span> <strong style="float:right;">' + invEscHtml_(inv.Dibuat_Oleh || '-') + '</strong></div>' +
    '</td></tr></table>' +
    '<table class="tbl"><thead><tr><th style="width:32px;text-align:center;">No</th><th style="text-align:left;">Deskripsi Tagihan</th><th style="width:40px;text-align:center;">Qty</th><th style="width:92px;text-align:right;">Harga</th><th style="width:82px;text-align:right;">Diskon</th><th style="width:96px;text-align:right;">Subtotal</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
    '<table style="width:100%;margin-top:16px;" class="keep"><tr>' +
    '<td style="vertical-align:top;width:52%;padding-right:16px;">' +
    '<div style="font-size:8.5px;font-weight:bold;color:#B08E22;letter-spacing:0.08em;">TERBILANG</div>' +
    '<div style="font-style:italic;margin-top:2px;">' + invEscHtml_(invTerbilang_(inv.Total_Tagihan)) + '</div>' +
    '</td>' +
    '<td style="vertical-align:top;width:48%;">' +
    '<div style="display:flex;justify-content:space-between;padding:4px 6px;"><span class="muted">Total Biaya</span><strong>' + invRp_(inv.Total_Biaya || inv.Total_Tagihan) + '</strong></div>' +
    '<div style="background:#10243A;color:#FFFFFF;padding:8px 10px;border-radius:4px;font-weight:bold;margin-top:4px;">TOTAL TAGIHAN <span style="float:right;">' + invRp_(inv.Total_Tagihan) + '</span></div>' +
    '<div style="padding:5px 6px;"><span class="muted">Total Pembayaran</span><strong style="float:right;color:#047857;">' + invRp_(inv.Total_Pembayaran) + '</strong></div>' +
    '<div style="background:#F4F6F9;border:1px solid #E2E8F0;padding:8px 10px;border-radius:4px;font-weight:bold;">SISA TAGIHAN <span style="float:right;">' + invRp_(inv.Sisa_Tagihan) + '</span></div>' +
    '</td></tr></table>' +
    payRows +
    (inv.Catatan ? '<div class="keep" style="margin-top:14px;padding-top:8px;border-top:1px solid #E2E8F0;" ><strong>Catatan:</strong> ' + invEscHtml_(inv.Catatan) + '</div>' : '') +
    '<div class="keep" style="margin-top:34px;text-align:right;"><div style="display:inline-block;width:190px;text-align:center;">' +
    '<div class="muted">Hormat kami,</div><div style="font-weight:bold;margin-bottom:46px;">Petugas Keuangan</div>' +
    '<div style="border-top:1px solid #10243A;padding-top:4px;font-weight:bold;">' + invEscHtml_(inv.Dibuat_Oleh || '-') + '</div></div></div>' +
    '<div class="ftr keep"><span style="display:table-cell;">Grand Hospitality Institute – Financial Management System</span><span style="display:table-cell;text-align:right;">Dokumen resmi LP-GHI FINANCE</span></div>' +
    '</div></body></html>';
  var blob = Utilities.newBlob(html, 'text/html', inv.Nomor_Invoice.replace(/[^\\w-]/g, '_') + '.html').getAs('application/pdf');
  blob.setName('Invoice_' + inv.Nomor_Invoice.replace(/[^\\w-]/g, '_') + '.pdf');
  return { ok: true, filename: blob.getName(), base64: Utilities.base64Encode(blob.getBytes()) };
}

function GenerateReceiptPDF(token, idPembayaran) {
  requireAuth_(token, ['admin', 'bendahara', 'pimpinan']);
  var pay = readAll_('Pembayaran_Invoice').find(function(p) { return p.ID_Pembayaran === idPembayaran; });
  if (!pay) throw new Error('Pembayaran tidak ditemukan.');
  var inv = readAll_('Invoice').find(function(i) { return i.ID_Invoice === pay.ID_Invoice; }) || {};
  var html = '<!doctype html><html><head><meta charset="utf-8"/><style>' + invBasePrintCss_() + '</style></head><body>' +
    '<div class="invoice-container">' +
    '<div class="hdr keep"><div class="hdr-l"><h2 style="margin:0;font-size:15px;">GRAND HOSPITALITY INSTITUTE</h2>' +
    '<div style="color:#E7CC6B;font-size:9.5px;font-weight:bold;margin-top:2px;">KWITANSI PEMBAYARAN RESMI</div></div>' +
    '<div class="hdr-r"><div style="font-size:19px;font-weight:800;letter-spacing:0.12em;">KWITANSI</div>' +
    '<div style="color:#E7CC6B;font-size:10px;font-weight:bold;margin-top:3px;">' + invEscHtml_(pay.Nomor_Kwitansi) + '</div>' +
    '<div style="font-size:8.5px;color:#E7CC6B;margin-top:2px;">Ref: ' + invEscHtml_(inv.Nomor_Invoice || '') + '</div></div></div>' +
    '<table style="width:100%;border-collapse:collapse;margin-top:18px;font-size:11px;" class="keep">' +
    '<tr><td style="width:32%;padding:9px 4px;border-bottom:1px solid #E2E8F0;font-weight:bold;color:#475569;">Nomor Kwitansi</td><td style="padding:9px 4px;border-bottom:1px solid #E2E8F0;font-weight:bold;">' + invEscHtml_(pay.Nomor_Kwitansi) + '</td></tr>' +
    '<tr><td style="padding:9px 4px;border-bottom:1px solid #E2E8F0;font-weight:bold;color:#475569;">Nomor Invoice</td><td style="padding:9px 4px;border-bottom:1px solid #E2E8F0;">' + invEscHtml_(inv.Nomor_Invoice || '-') + '</td></tr>' +
    '<tr><td style="padding:9px 4px;border-bottom:1px solid #E2E8F0;font-weight:bold;color:#475569;">Tanggal Pembayaran</td><td style="padding:9px 4px;border-bottom:1px solid #E2E8F0;">' + invEscHtml_(pay.Tanggal_Pembayaran) + '</td></tr>' +
    '<tr><td style="padding:9px 4px;border-bottom:1px solid #E2E8F0;font-weight:bold;color:#475569;">Nama Siswa</td><td style="padding:9px 4px;border-bottom:1px solid #E2E8F0;font-weight:bold;">' + invEscHtml_(inv.Nama_Siswa || '') + ' (NIS: ' + invEscHtml_(inv.NIS || '-') + ')</td></tr>' +
    '<tr><td style="padding:9px 4px;border-bottom:1px solid #E2E8F0;font-weight:bold;color:#475569;">Program Pelatihan</td><td style="padding:9px 4px;border-bottom:1px solid #E2E8F0;">' + invEscHtml_(inv.Program || '-') + '</td></tr>' +
    '<tr><td style="padding:9px 4px;border-bottom:1px solid #E2E8F0;font-weight:bold;color:#475569;">Metode Pembayaran</td><td style="padding:9px 4px;border-bottom:1px solid #E2E8F0;">' + invEscHtml_(pay.Metode) + ' (' + invEscHtml_(pay.Akun_Kas) + ')</td></tr>' +
    '<tr><td style="padding:9px 4px;border-bottom:1px solid #E2E8F0;font-weight:bold;color:#475569;">Sisa Tagihan Invoice</td><td style="padding:9px 4px;border-bottom:1px solid #E2E8F0;font-weight:bold;">' + invRp_(inv.Sisa_Tagihan || 0) + '</td></tr>' +
    '<tr><td style="padding:9px 4px;border-bottom:1px solid #E2E8F0;font-weight:bold;color:#475569;">Petugas Penerima</td><td style="padding:9px 4px;border-bottom:1px solid #E2E8F0;">' + invEscHtml_(pay.Petugas) + '</td></tr>' +
    '</table>' +
    '<div class="keep" style="margin-top:20px;background:#10243A;color:#FFFFFF;border-left:6px solid #D4AF37;border-radius:6px;padding:16px 20px;display:table;width:100%;">' +
    '<div style="display:table-cell;vertical-align:middle;"><div style="font-size:8.5px;font-weight:bold;color:#E7CC6B;letter-spacing:0.08em;">NOMINAL PEMBAYARAN DITERIMA</div>' +
    '<div style="font-size:20px;font-weight:bold;margin-top:3px;">' + invRp_(pay.Nominal) + '</div></div>' +
    '<div style="display:table-cell;vertical-align:middle;text-align:right;font-style:italic;color:#E2E8F0;width:45%;font-size:9.5px;">' + invEscHtml_(invTerbilang_(pay.Nominal)) + '</div></div>' +
    '<table style="width:100%;margin-top:52px;text-align:center;" class="keep"><tr>' +
    '<td style="width:50%;"><div class="muted">Penyetor / Siswa,</div><div style="height:48px;"></div><div style="display:inline-block;width:180px;border-top:1px solid #10243A;padding-top:4px;font-weight:bold;">' + invEscHtml_(inv.Nama_Siswa || '-') + '</div></td>' +
    '<td style="width:50%;"><div class="muted">' + invEscHtml_(pay.Tanggal_Pembayaran) + '</div><div class="muted">Petugas Keuangan,</div><div style="height:36px;"></div><div style="display:inline-block;width:180px;border-top:1px solid #10243A;padding-top:4px;font-weight:bold;">' + invEscHtml_(pay.Petugas || '-') + '</div></td>' +
    '</tr></table>' +
    '<div class="keep" style="margin-top:28px;background:#F4F6F9;border-radius:6px;padding:10px;text-align:center;font-size:9px;color:#475569;">Catatan: Kwitansi ini adalah bukti pembayaran sah yang diterbitkan secara elektronik oleh sistem keuangan LP-GHI FINANCE.</div>' +
    '<div class="ftr keep"><span style="display:table-cell;">Grand Hospitality Institute – Financial Management System</span><span style="display:table-cell;text-align:right;">Sah apabila tercatat di sistem LP-GHI FINANCE</span></div>' +
    '</div></body></html>';
  var blob = Utilities.newBlob(html, 'text/html', 'Kwitansi.html').getAs('application/pdf');
  blob.setName('Kwitansi_' + pay.Nomor_Kwitansi.replace(/[^\\w-]/g, '_') + '.pdf');
  return { ok: true, filename: blob.getName(), base64: Utilities.base64Encode(blob.getBytes()) };
}
`,
  },
  {
    filename: 'Payroll.gs',
    description: 'SaveHonor() dan SaveSalary() yang otomatis tercatat ke Pengeluaran & Jurnal.',
    content: `/**
 * Payroll.gs – Honor Pengajar & Gaji Staf Terintegrasi
 */

function SaveHonor(token, payload) {
  var session = requireAuth_(token, ['admin', 'bendahara']);
  return withLock_(function() {
    var jam = assertPositive_(payload.jumlahJam, 'Jumlah jam mengajar');
    var tarif = assertPositive_(payload.tarifPerJam, 'Tarif per jam');
    var total = Math.round(jam * tarif);
    var teacher = readAll_('Data_Pengajar').find(function(t) { return t.ID === payload.teacherId; });
    if (!teacher) throw new Error('Pengajar tidak ditemukan.');

    var id = genId_('HNR');
    var noTx = genTxNo_('HNR');
    var ts = nowISO_();
    var expId = '';
    var journalId = '';

    if (payload.status === 'dibayar') {
      var akun = adjustCashBalance_(payload.akunId, -total);
      expId = genId_('EXP');
      journalId = postJournal_(session, payload.tanggalBayar, 'Honor ' + teacher.Nama_Pengajar + ' (' + payload.periode + ')', 'honor_pengajar', id, [
        { coaKode: '5101', coaNama: 'Beban Honor Pengajar', debit: total, kredit: 0 },
        { coaKode: akun.COA_Kode, coaNama: akun.Nama_Akun, debit: 0, kredit: total }
      ], 'sah');
      appendRowObj_('Pengeluaran', {
        ID: expId, Nomor_Transaksi: noTx, Tanggal: payload.tanggalBayar, Kategori: 'Honor pengajar',
        Keterangan: 'Honor ' + teacher.Nama_Pengajar + ' (' + jam + ' jam x ' + tarif + ')',
        Nominal: total, Metode: payload.metode || 'Transfer Bank', Akun_ID: akun.ID, Akun_Nama: akun.Nama_Akun,
        Penerima: teacher.Nama_Pengajar, Petugas: session.namaLengkap, Bukti_URL: '',
        Sumber_Modul: 'honor_pengajar', Ref_ID: id, Journal_ID: journalId, Status: 'sah',
        Alasan_Batal: '', Created_At: ts, Updated_At: ts
      });
    }

    appendRowObj_('Honor_Pengajar', {
      ID: id, Nomor_Transaksi: noTx, Teacher_ID: teacher.ID, Nama_Pengajar: teacher.Nama_Pengajar,
      Periode: payload.periode, Jumlah_Jam: jam, Tarif_Per_Jam: tarif, Total_Honor: total,
      Tanggal_Bayar: payload.tanggalBayar || '', Akun_ID: payload.akunId || '',
      Metode: payload.metode || 'Transfer Bank', Status: payload.status || 'belum_dibayar',
      Expense_ID: expId, Journal_ID: journalId, Keterangan: payload.keterangan || '',
      Created_At: ts, Updated_At: ts
    });
    logAudit_(session, 'HONOR', 'Honor_Pengajar', id, noTx + ' Rp ' + total);
    return { ok: true, id: id, nomorTransaksi: noTx, totalHonor: total };
  });
}
`,
  },
  {
    filename: 'Report.gs',
    description: 'GetDashboard() dan GetFinancialReport() real-time dari Google Sheets.',
    content: `/**
 * Report.gs – Dashboard & Laporan Keuangan Real-Time
 */

function GetDashboard(token) {
  requireAuth_(token, ['admin', 'bendahara', 'pimpinan']);
  var accounts = readAll_('Akun_Kas').filter(function(a) { return a.Aktif === true || a.Aktif === 'TRUE'; });
  var incomes = readAll_('Pemasukan').filter(function(i) { return i.Status === 'sah'; });
  var expenses = readAll_('Pengeluaran').filter(function(e) { return e.Status === 'sah'; });
  var students = readAll_('Data_Siswa').filter(function(s) { return s.Status === 'Aktif'; });
  var payments = readAll_('Pembayaran_Siswa').filter(function(p) { return p.Status === 'sah'; });

  var ym = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM');
  var totalSaldo = accounts.reduce(function(s, a) { return s + (Number(a.Saldo_Berjalan) || 0); }, 0);
  var saldoKas = accounts.filter(function(a) { return a.Jenis === 'kas'; }).reduce(function(s, a) { return s + (Number(a.Saldo_Berjalan) || 0); }, 0);
  var saldoBank = accounts.filter(function(a) { return a.Jenis === 'bank'; }).reduce(function(s, a) { return s + (Number(a.Saldo_Berjalan) || 0); }, 0);

  var pemasukanBulan = incomes.filter(function(i) { return String(i.Tanggal).indexOf(ym) === 0; }).reduce(function(s, i) { return s + (Number(i.Nominal) || 0); }, 0);
  var pengeluaranBulan = expenses.filter(function(e) { return String(e.Tanggal).indexOf(ym) === 0; }).reduce(function(s, e) { return s + (Number(e.Nominal) || 0); }, 0);

  var paidByStudent = {};
  payments.forEach(function(p) {
    paidByStudent[p.Student_ID] = (paidByStudent[p.Student_ID] || 0) + (Number(p.Nominal) || 0);
  });
  var totalPiutang = students.reduce(function(s, st) {
    var sisa = Math.max(0, (Number(st.Total_Biaya) || 0) - (paidByStudent[st.ID] || 0));
    return s + sisa;
  }, 0);

  return {
    totalSaldo: totalSaldo,
    saldoKas: saldoKas,
    saldoBank: saldoBank,
    pemasukanBulan: pemasukanBulan,
    pengeluaranBulan: pengeluaranBulan,
    surplusBulan: pemasukanBulan - pengeluaranBulan,
    totalPiutang: totalPiutang,
    jumlahSiswaAktif: students.length,
    jumlahTransaksi: incomes.length + expenses.length
  };
}

function GetFinancialReport(token, jenis, periode) {
  requireAuth_(token, ['admin', 'bendahara', 'pimpinan']);
  if (jenis === 'pemasukan') {
    return readAll_('Pemasukan').filter(function(i) { return i.Status === 'sah' && (!periode || String(i.Tanggal).indexOf(periode) === 0); });
  }
  if (jenis === 'pengeluaran') {
    return readAll_('Pengeluaran').filter(function(e) { return e.Status === 'sah' && (!periode || String(e.Tanggal).indexOf(periode) === 0); });
  }
  if (jenis === 'jurnal') return GetJournal(token);
  if (jenis === 'kas') return GetCashBalance(token);
  return [];
}
`,
  },
  {
    filename: 'Index.html',
    description: 'Antarmuka Web App LP-GHI FINANCE dengan identitas Navy #10243A & Gold #D4AF37.',
    content: `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>LP-GHI FINANCE</title>
  <?!= include('Style'); ?>
  <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
</head>
<body>
  <div id="loginView" class="login-wrap">
    <div class="login-card">
      <h1>LP-GHI FINANCE</h1>
      <p class="subtitle">Grand Hospitality Institute – Financial Management System</p>
      <div id="loginErr" class="error-box" style="display:none;"></div>
      <input id="loginUser" type="text" placeholder="Username" />
      <input id="loginPass" type="password" placeholder="Password" />
      <button id="btnLogin" onclick="doLogin()">Masuk</button>
      <div class="divider">atau</div>
      <button id="btnGoogleLogin" class="btn-gold" onclick="doGoogleLogin()">Masuk dengan Akun Google</button>
    </div>
  </div>

  <div id="appView" style="display:none;">
    <aside class="sidebar">
      <div class="brand">
        <strong>LP-GHI FINANCE</strong>
        <small>Grand Hospitality Institute</small>
      </div>
      <nav>
        <button onclick="showDashboard()">Dashboard</button>
        <button onclick="loadInvoices('ALL')">Invoice Siswa</button>
        <button onclick="loadCash()">Kas &amp; Bank</button>
        <button onclick="loadJournal()">Jurnal Umum</button>
        <button id="navUsers" style="display:none;" onclick="loadUsers()">Manajemen Pengguna</button>
        <button onclick="doLogout()">Keluar</button>
      </nav>
    </aside>
    <main class="main-content">
      <header class="topbar">
        <h2 id="pageTitle">Dashboard Keuangan</h2>
        <span id="userBadge"></span>
      </header>
      <section id="contentArea" class="content-area"></section>
    </main>
  </div>

  <?!= include('Script'); ?>
</body>
</html>
`,
  },
  {
    filename: 'Style.html',
    description: 'Stylesheet responsif Navy Blue (#10243A), Gold (#D4AF37), White, Light Gray (#F4F6F9).',
    content: `<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Plus Jakarta Sans', system-ui, sans-serif; }
  body { background: #F4F6F9; color: #10243A; }
  .login-wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #10243A; padding: 24px; }
  .login-card { width: 100%; max-width: 400px; background: #FFFFFF; padding: 32px; border-radius: 12px; text-align: center; }
  .login-card h1 { color: #10243A; font-size: 22px; }
  .subtitle { color: #B08E22; font-size: 12px; margin: 6px 0 20px; }
  .login-card input { width: 100%; padding: 11px 14px; border: 1px solid #CBD5E1; border-radius: 8px; margin-bottom: 12px; }
  .login-card button { width: 100%; padding: 12px; background: #10243A; color: #FFFFFF; border: none; border-radius: 8px; font-weight: 600; cursor: pointer; }
  .login-card .btn-gold { background: #D4AF37; color: #10243A; }
  .divider { font-size: 11px; color: #64748B; margin: 10px 0; text-transform: uppercase; letter-spacing: 0.08em; }
  .btn-sm { padding: 6px 10px; border-radius: 6px; border: 1px solid #CBD5E1; background: #FFFFFF; color: #10243A; font-size: 12px; cursor: pointer; margin-left: 4px; }
  .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin-bottom: 12px; }
  .form-grid input, .form-grid select { padding: 9px 10px; border: 1px solid #CBD5E1; border-radius: 6px; font-size: 13px; }
  .error-box { background: #FEF2F2; color: #B91C1C; border: 1px solid #FECACA; padding: 10px; border-radius: 8px; font-size: 12px; margin-bottom: 12px; }
  .sidebar { position: fixed; left: 0; top: 0; bottom: 0; width: 240px; background: #10243A; color: #FFFFFF; padding: 20px 14px; }
  .brand { padding-bottom: 18px; border-bottom: 1px solid rgba(255,255,255,0.12); margin-bottom: 16px; }
  .brand small { display: block; color: #D4AF37; font-size: 11px; margin-top: 2px; }
  .sidebar nav button { width: 100%; text-align: left; background: transparent; border: none; color: #CBD5E1; padding: 10px 12px; border-radius: 8px; cursor: pointer; margin-bottom: 4px; font-weight: 500; }
  .sidebar nav button:hover { background: #1A3654; color: #D4AF37; }
  .main-content { margin-left: 240px; }
  .topbar { height: 58px; background: #FFFFFF; border-bottom: 1px solid #E2E8F0; padding: 0 24px; display: flex; align-items: center; justify-content: space-between; }
  .content-area { padding: 24px; }
  .grid-kpi { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
  .card { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 10px; padding: 18px; }
  .card-navy { background: #10243A; color: #FFFFFF; border-color: #10243A; }
  .card .label { font-size: 12px; color: #64748B; }
  .card-navy .label { color: #CBD5E1; }
  .card .value { font-size: 20px; font-weight: 700; margin-top: 6px; font-variant-numeric: tabular-nums; }
  table { width: 100%; border-collapse: collapse; background: #FFFFFF; border-radius: 10px; overflow: hidden; }
  th { background: #10243A; color: #FFFFFF; padding: 10px 12px; font-size: 12px; text-align: left; }
  td { padding: 10px 12px; border-bottom: 1px solid #F1F5F9; font-size: 13px; }
  @media (max-width: 768px) { .sidebar { position: static; width: 100%; } .main-content { margin-left: 0; } }
  @page {
    size: A4 portrait;
    margin: 15mm;
    @top-left { content: none; }
    @top-center { content: none; }
    @top-right { content: none; }
    @bottom-left { content: none; }
    @bottom-center { content: none; }
    @bottom-right { content: none; }
  }
  .invoice-container {
    width: 210mm;
    min-height: 297mm;
    padding: 15mm;
    margin: 0 auto;
    background: #FFFFFF;
    color: #10243A;
    font-family: 'Inter', Arial, sans-serif;
  }
  @media print {
    body { background: white !important; margin: 0 !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    .no-print, .sidebar, .topbar { display: none !important; }
    .main-content { margin-left: 0 !important; }
    .content-area { padding: 0 !important; }
    .invoice-container { width: 100% !important; min-height: auto !important; padding: 0 !important; box-shadow: none !important; margin: 0 !important; }
  }
</style>
`,
  },
  {
    filename: 'Script.html',
    description: 'Klien JavaScript terhubung langsung ke google.script.run untuk Login, Dashboard, Kas & Jurnal.',
    content: `<script>
  var SESSION_TOKEN = null;

  function rp(n) {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(n) || 0);
  }

  var CURRENT_USER = null;

  function onLoginSuccess(res) {
    SESSION_TOKEN = res.token;
    CURRENT_USER = res.user;
    document.getElementById('loginView').style.display = 'none';
    document.getElementById('appView').style.display = 'block';
    document.getElementById('userBadge').textContent = res.user.namaLengkap + ' (' + res.user.role + ')';
    document.getElementById('navUsers').style.display = res.user.role === 'admin' ? 'block' : 'none';
    showDashboard();
  }

  function doLogin() {
    var u = document.getElementById('loginUser').value.trim();
    var p = document.getElementById('loginPass').value;
    var err = document.getElementById('loginErr');
    err.style.display = 'none';
    google.script.run
      .withSuccessHandler(onLoginSuccess)
      .withFailureHandler(function(e) {
        err.textContent = e.message;
        err.style.display = 'block';
      })
      .Login(u, p);
  }

  function doGoogleLogin() {
    var err = document.getElementById('loginErr');
    err.style.display = 'none';
    google.script.run
      .withSuccessHandler(onLoginSuccess)
      .withFailureHandler(function(e) {
        err.textContent = e.message;
        err.style.display = 'block';
      })
      .LoginWithGoogle();
  }

  function doLogout() {
    google.script.run.Logout(SESSION_TOKEN);
    SESSION_TOKEN = null;
    CURRENT_USER = null;
    document.getElementById('appView').style.display = 'none';
    document.getElementById('loginView').style.display = 'flex';
  }

  function esc(v) {
    return String(v || '').replace(/[&<>"']/g, function(c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function showDashboard() {
    document.getElementById('pageTitle').textContent = 'Dashboard Keuangan';
    google.script.run.withSuccessHandler(function(d) {
      document.getElementById('contentArea').innerHTML =
        '<div class="grid-kpi">' +
        '<div class="card card-navy"><div class="label">Total Saldo</div><div class="value">' + rp(d.totalSaldo) + '</div></div>' +
        '<div class="card"><div class="label">Saldo Kas Tunai</div><div class="value">' + rp(d.saldoKas) + '</div></div>' +
        '<div class="card"><div class="label">Saldo Bank</div><div class="value">' + rp(d.saldoBank) + '</div></div>' +
        '<div class="card"><div class="label">Pemasukan Bulan Ini</div><div class="value">' + rp(d.pemasukanBulan) + '</div></div>' +
        '<div class="card"><div class="label">Pengeluaran Bulan Ini</div><div class="value">' + rp(d.pengeluaranBulan) + '</div></div>' +
        '<div class="card"><div class="label">Surplus / Defisit</div><div class="value">' + rp(d.surplusBulan) + '</div></div>' +
        '<div class="card"><div class="label">Piutang Siswa</div><div class="value">' + rp(d.totalPiutang) + '</div></div>' +
        '<div class="card"><div class="label">Siswa Aktif</div><div class="value">' + d.jumlahSiswaAktif + '</div></div>' +
        '</div>';
    }).GetDashboard(SESSION_TOKEN);
  }

  function loadCash() {
    document.getElementById('pageTitle').textContent = 'Kas & Bank';
    google.script.run.withSuccessHandler(function(rows) {
      var html = '<table><thead><tr><th>Kode</th><th>Nama Akun</th><th>Jenis</th><th>Saldo Awal</th><th>Saldo Berjalan</th></tr></thead><tbody>';
      rows.forEach(function(r) {
        html += '<tr><td>' + esc(r.Kode) + '</td><td>' + esc(r.Nama_Akun) + '</td><td>' + esc(r.Jenis) + '</td><td>' + rp(r.Saldo_Awal) + '</td><td><strong>' + rp(r.Saldo_Berjalan) + '</strong></td></tr>';
      });
      document.getElementById('contentArea').innerHTML = html + '</tbody></table>';
    }).GetCashBalance(SESSION_TOKEN);
  }

  function loadJournal() {
    document.getElementById('pageTitle').textContent = 'Jurnal Umum';
    google.script.run.withSuccessHandler(function(rows) {
      var html = '<table><thead><tr><th>No. Jurnal</th><th>Tanggal</th><th>Keterangan</th><th>Debit</th><th>Kredit</th><th>Status</th></tr></thead><tbody>';
      rows.forEach(function(r) {
        html += '<tr><td>' + esc(r.Nomor_Jurnal) + '</td><td>' + esc(r.Tanggal) + '</td><td>' + esc(r.Keterangan) + '</td><td>' + rp(r.Total_Debit) + '</td><td>' + rp(r.Total_Kredit) + '</td><td>' + esc(r.Status) + '</td></tr>';
      });
      document.getElementById('contentArea').innerHTML = html + '</tbody></table>';
    }).GetJournal(SESSION_TOKEN);
  }

  function showUserErr(msg) {
    var box = document.getElementById('userErr');
    if (box) {
      box.textContent = msg;
      box.style.display = 'block';
    }
  }

  function loadUsers() {
    document.getElementById('pageTitle').textContent = 'Manajemen Pengguna';
    google.script.run.withSuccessHandler(function(rows) {
      var html = '<div class="card" style="margin-bottom:16px;">' +
        '<h3 style="margin-bottom:10px;font-size:14px;">Tambah Pengguna</h3>' +
        '<div id="userErr" class="error-box" style="display:none;"></div>' +
        '<div class="form-grid">' +
        '<input id="nuName" placeholder="Nama Lengkap" />' +
        '<input id="nuEmail" type="email" placeholder="Email Google" />' +
        '<input id="nuUser" placeholder="Username (opsional)" />' +
        '<input id="nuPass" type="password" placeholder="Password min. 6 (opsional)" />' +
        '<select id="nuRole"><option value="bendahara">Bendahara</option><option value="pimpinan">Pimpinan</option><option value="admin">Admin</option></select>' +
        '</div>' +
        '<button class="btn-sm" style="background:#10243A;color:#fff;margin-left:0;" onclick="addGasUser()">Simpan Pengguna</button>' +
        '</div>';
      html += '<table><thead><tr><th>Nama</th><th>Email</th><th>Role</th><th>Status</th><th>Aksi</th></tr></thead><tbody>';
      rows.forEach(function(u) {
        var locked = u.isSuperAdmin || (CURRENT_USER && u.id === CURRENT_USER.userId);
        html += '<tr>' +
          '<td>' + esc(u.namaLengkap) + (u.isSuperAdmin ? ' <small style="color:#B08E22;font-weight:700;">(SUPER ADMIN)</small>' : '') + '</td>' +
          '<td>' + esc(u.email || u.username) + '</td>' +
          '<td>' + (locked ? esc(u.role) :
            '<select class="btn-sm" style="margin-left:0;" data-uid="' + esc(u.id) + '" onchange="changeGasUserRole(this)">' +
            '<option value="admin"' + (u.role === 'admin' ? ' selected' : '') + '>admin</option>' +
            '<option value="bendahara"' + (u.role === 'bendahara' ? ' selected' : '') + '>bendahara</option>' +
            '<option value="pimpinan"' + (u.role === 'pimpinan' ? ' selected' : '') + '>pimpinan</option>' +
            '</select>') +
          '</td>' +
          '<td>' + (u.aktif ? 'Aktif' : 'Nonaktif') + '</td>' +
          '<td>' + (locked ? '<small>Dilindungi</small>' :
            '<button class="btn-sm" data-uid="' + esc(u.id) + '" data-next="' + (!u.aktif) + '" onclick="toggleGasUser(this)">' + (u.aktif ? 'Nonaktifkan' : 'Aktifkan') + '</button>') +
          '</td></tr>';
      });
      document.getElementById('contentArea').innerHTML = html + '</tbody></table>';
    }).withFailureHandler(function(e) {
      document.getElementById('contentArea').innerHTML = '<div class="error-box">' + esc(e.message) + '</div>';
    }).GetUsers(SESSION_TOKEN);
  }

  function addGasUser() {
    var payload = {
      namaLengkap: document.getElementById('nuName').value.trim(),
      email: document.getElementById('nuEmail').value.trim(),
      username: document.getElementById('nuUser').value.trim() || document.getElementById('nuEmail').value.trim(),
      password: document.getElementById('nuPass').value,
      role: document.getElementById('nuRole').value
    };
    google.script.run.withSuccessHandler(function() {
      loadUsers();
    }).withFailureHandler(function(e) {
      showUserErr(e.message);
    }).CreateUser(SESSION_TOKEN, payload);
  }

  function changeGasUserRole(el) {
    var uid = el.getAttribute('data-uid');
    var role = el.value;
    google.script.run.withSuccessHandler(function() {
      loadUsers();
    }).withFailureHandler(function(e) {
      showUserErr(e.message);
    }).UpdateUser(SESSION_TOKEN, { id: uid, role: role });
  }

  function toggleGasUser(el) {
    var userId = el.getAttribute('data-uid');
    var aktif = el.getAttribute('data-next') === 'true';
    google.script.run.withSuccessHandler(function() {
      loadUsers();
    }).withFailureHandler(function(e) {
      showUserErr(e.message);
    }).ToggleUserActive(SESSION_TOKEN, userId, aktif);
  }

  function loadInvoices(statusFilter) {
    document.getElementById('pageTitle').textContent = 'Invoice Siswa';
    google.script.run.withSuccessHandler(function(rows) {
      var html = '<div style="margin-bottom:12px;display:flex;gap:6px;flex-wrap:wrap;">' +
        '<button class="btn-sm" onclick="loadInvoices(\\'ALL\\')">Semua</button>' +
        '<button class="btn-sm" onclick="loadInvoices(\\'BELUM LUNAS\\')">Belum Lunas</button>' +
        '<button class="btn-sm" onclick="loadInvoices(\\'DIBAYAR SEBAGIAN\\')">Sebagian</button>' +
        '<button class="btn-sm" onclick="loadInvoices(\\'LUNAS\\')">Lunas</button>' +
        '<button class="btn-sm" onclick="loadInvoices(\\'JATUH TEMPO\\')">Jatuh Tempo</button>' +
        '</div>';
      html += '<table><thead><tr><th>No. Invoice</th><th>Tanggal</th><th>Siswa</th><th>Program</th><th>Tagihan</th><th>Terbayar</th><th>Sisa</th><th>Status</th></tr></thead><tbody>';
      rows.forEach(function(r) {
        html += '<tr><td>' + esc(r.Nomor_Invoice) + '</td><td>' + esc(r.Tanggal_Invoice) + '</td><td>' + esc(r.Nama_Siswa) + '</td><td>' + esc(r.Program) + '</td><td>' + rp(r.Total_Tagihan) + '</td><td>' + rp(r.Total_Pembayaran) + '</td><td><strong>' + rp(r.Sisa_Tagihan) + '</strong></td><td>' + esc(r.Status_Efektif || r.Status) + '</td></tr>';
      });
      document.getElementById('contentArea').innerHTML = html + '</tbody></table>';
    }).withFailureHandler(function(e) {
      document.getElementById('contentArea').innerHTML = '<div class="error-box">' + esc(e.message) + '</div>';
    }).GetInvoiceList(SESSION_TOKEN, { status: statusFilter || 'ALL' });
  }
</script>
`,
  },
];
