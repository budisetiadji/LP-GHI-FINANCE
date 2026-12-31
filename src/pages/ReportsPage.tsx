import { useMemo, useState } from 'react';
import { Download, FileText, Printer } from 'lucide-react';
import {
  AppDataState,
  currentMonthISO,
  formatRupiah,
  formatTanggal,
  paymentTypeLabel,
  todayISO,
} from '../types';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../data/defaults';
import { exportToExcel, exportToPDF } from '../utils/exportUtils';
import { EmptyState, PageHeader, btnGold, btnPrimary, btnSecondary, inputCls, labelCls } from '../components/UiPrimitives';

type ReportType =
  | 'pemasukan_harian'
  | 'pengeluaran_harian'
  | 'pemasukan_bulanan'
  | 'pengeluaran_bulanan'
  | 'tahunan'
  | 'kas'
  | 'bank'
  | 'pembayaran_siswa'
  | 'tunggakan_siswa'
  | 'honor_pengajar'
  | 'gaji_staf'
  | 'jurnal_umum'
  | 'buku_besar'
  | 'neraca_saldo'
  | 'surplus_defisit'
  | 'posisi_keuangan';

const REPORT_OPTIONS: { id: ReportType; label: string }[] = [
  { id: 'pemasukan_harian', label: '1. Laporan Pemasukan Harian' },
  { id: 'pengeluaran_harian', label: '2. Laporan Pengeluaran Harian' },
  { id: 'pemasukan_bulanan', label: '3. Laporan Pemasukan Bulanan' },
  { id: 'pengeluaran_bulanan', label: '4. Laporan Pengeluaran Bulanan' },
  { id: 'tahunan', label: '5. Laporan Keuangan Tahunan' },
  { id: 'kas', label: '6. Laporan Kas Tunai' },
  { id: 'bank', label: '7. Laporan Rekening Bank' },
  { id: 'pembayaran_siswa', label: '8. Laporan Pembayaran Siswa' },
  { id: 'tunggakan_siswa', label: '9. Laporan Tunggakan Siswa' },
  { id: 'honor_pengajar', label: '10. Laporan Honor Pengajar' },
  { id: 'gaji_staf', label: '11. Laporan Gaji Staf' },
  { id: 'jurnal_umum', label: '12. Laporan Jurnal Umum' },
  { id: 'buku_besar', label: '13. Buku Besar' },
  { id: 'neraca_saldo', label: '14. Neraca Saldo' },
  { id: 'surplus_defisit', label: '15. Laporan Surplus / Defisit' },
  { id: 'posisi_keuangan', label: '16. Laporan Posisi Keuangan' },
];

export function ReportsPage({
  data,
  notify,
}: {
  data: AppDataState;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [reportType, setReportType] = useState<ReportType>('pemasukan_bulanan');
  const [dateFrom, setDateFrom] = useState(todayISO());
  const [dateTo, setDateTo] = useState(todayISO());
  const [month, setMonth] = useState(currentMonthISO());
  const [year, setYear] = useState(String(data.settings.tahunBuku || new Date().getFullYear()));
  const [category, setCategory] = useState('');

  const built = useMemo(() => {
    const validIncomes = data.incomes.filter((i) => i.status === 'sah');
    const validExpenses = data.expenses.filter((e) => e.status === 'sah');

    let headers: string[] = [];
    let rows: (string | number)[][] = [];
    let summary: { label: string; value: string }[] = [];
    let subtitle = '';

    const matchRange = (tgl: string) => (!dateFrom || tgl >= dateFrom) && (!dateTo || tgl <= dateTo);

    switch (reportType) {
      case 'pemasukan_harian': {
        const list = validIncomes.filter((i) => matchRange(i.tanggal) && (!category || i.kategori === category));
        headers = ['Tanggal', 'No. Transaksi', 'Kategori', 'Sumber', 'Akun', 'Nominal'];
        rows = list.map((i) => [formatTanggal(i.tanggal), i.nomorTransaksi, i.kategori, i.sumber, i.akunNama, i.nominal]);
        summary = [{ label: 'Total Pemasukan', value: formatRupiah(list.reduce((s, i) => s + i.nominal, 0)) }];
        subtitle = `Rentang ${dateFrom} s.d. ${dateTo}`;
        break;
      }
      case 'pengeluaran_harian': {
        const list = validExpenses.filter((e) => matchRange(e.tanggal) && (!category || e.kategori === category));
        headers = ['Tanggal', 'No. Transaksi', 'Kategori', 'Penerima', 'Akun', 'Nominal'];
        rows = list.map((e) => [formatTanggal(e.tanggal), e.nomorTransaksi, e.kategori, e.penerima, e.akunNama, e.nominal]);
        summary = [{ label: 'Total Pengeluaran', value: formatRupiah(list.reduce((s, e) => s + e.nominal, 0)) }];
        subtitle = `Rentang ${dateFrom} s.d. ${dateTo}`;
        break;
      }
      case 'pemasukan_bulanan': {
        const list = validIncomes.filter((i) => i.tanggal.startsWith(month) && (!category || i.kategori === category));
        headers = ['Tanggal', 'No. Transaksi', 'Kategori', 'Sumber', 'Metode', 'Nominal'];
        rows = list.map((i) => [formatTanggal(i.tanggal), i.nomorTransaksi, i.kategori, i.sumber, i.metodePembayaran, i.nominal]);
        summary = [{ label: `Total Pemasukan ${month}`, value: formatRupiah(list.reduce((s, i) => s + i.nominal, 0)) }];
        subtitle = `Periode bulan ${month}`;
        break;
      }
      case 'pengeluaran_bulanan': {
        const list = validExpenses.filter((e) => e.tanggal.startsWith(month) && (!category || e.kategori === category));
        headers = ['Tanggal', 'No. Transaksi', 'Kategori', 'Penerima', 'Metode', 'Nominal'];
        rows = list.map((e) => [formatTanggal(e.tanggal), e.nomorTransaksi, e.kategori, e.penerima, e.metodePembayaran, e.nominal]);
        summary = [{ label: `Total Pengeluaran ${month}`, value: formatRupiah(list.reduce((s, e) => s + e.nominal, 0)) }];
        subtitle = `Periode bulan ${month}`;
        break;
      }
      case 'tahunan': {
        const names = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        headers = ['Bulan', 'Pemasukan', 'Pengeluaran', 'Surplus / Defisit'];
        let totIn = 0;
        let totOut = 0;
        rows = names.map((nm, idx) => {
          const ym = `${year}-${String(idx + 1).padStart(2, '0')}`;
          const inc = validIncomes.filter((i) => i.tanggal.startsWith(ym)).reduce((s, i) => s + i.nominal, 0);
          const exp = validExpenses.filter((e) => e.tanggal.startsWith(ym)).reduce((s, e) => s + e.nominal, 0);
          totIn += inc;
          totOut += exp;
          return [`${nm} ${year}`, inc, exp, inc - exp];
        });
        summary = [
          { label: 'Total Pemasukan', value: formatRupiah(totIn) },
          { label: 'Total Pengeluaran', value: formatRupiah(totOut) },
          { label: 'Surplus / Defisit Bersih', value: formatRupiah(totIn - totOut) },
        ];
        subtitle = `Rekapitulasi Tahun Buku ${year}`;
        break;
      }
      case 'kas':
      case 'bank': {
        const targetType = reportType;
        const accs = data.cashAccounts.filter((a) => a.jenis === targetType);
        headers = ['Kode', 'Nama Akun', 'No. Rekening', 'Saldo Awal', 'Saldo Berjalan'];
        rows = accs.map((a) => [a.kode, a.nama, a.nomorRekening || '-', a.saldoAwal, a.saldoBerjalan]);
        summary = [{ label: `Total Saldo ${targetType === 'kas' ? 'Kas' : 'Bank'}`, value: formatRupiah(accs.reduce((s, a) => s + a.saldoBerjalan, 0)) }];
        subtitle = `Posisi per ${todayISO()}`;
        break;
      }
      case 'pembayaran_siswa': {
        const list = data.studentPayments.filter((p) => p.status === 'sah' && p.tanggal.startsWith(month));
        headers = ['Tanggal', 'Kuitansi', 'NIS', 'Siswa', 'Jenis', 'Akun', 'Nominal'];
        rows = list.map((p) => [formatTanggal(p.tanggal), p.nomorKuitansi, p.studentNis, p.studentNama, paymentTypeLabel(p.jenisPembayaran), p.akunNama, p.nominal]);
        summary = [{ label: 'Total Pembayaran Siswa', value: formatRupiah(list.reduce((s, p) => s + p.nominal, 0)) }];
        subtitle = `Periode bulan ${month}`;
        break;
      }
      case 'tunggakan_siswa': {
        const paid = new Map<string, number>();
        for (const p of data.studentPayments) {
          if (p.status === 'sah') paid.set(p.studentId, (paid.get(p.studentId) || 0) + p.nominal);
        }
        const list = data.students
          .map((s) => {
            const bayar = paid.get(s.id) || 0;
            const sisa = Math.max(0, s.totalBiaya - bayar);
            return { ...s, bayar, sisa };
          })
          .filter((s) => s.sisa > 0);
        headers = ['NIS', 'Nama Siswa', 'Program', 'Angkatan', 'Total Biaya', 'Terbayar', 'Sisa Tagihan'];
        rows = list.map((s) => [s.nis, s.nama, s.program, s.angkatan, s.totalBiaya, s.bayar, s.sisa]);
        summary = [{ label: 'Total Piutang Tunggakan', value: formatRupiah(list.reduce((s, x) => s + x.sisa, 0)) }];
        subtitle = `Per tanggal ${todayISO()}`;
        break;
      }
      case 'honor_pengajar': {
        const list = data.teacherHonors.filter((h) => h.status !== 'dibatalkan');
        headers = ['No. Tx', 'Pengajar', 'Periode', 'Jam', 'Tarif', 'Total Honor', 'Status'];
        rows = list.map((h) => [h.nomorTransaksi, h.teacherNama, h.periode, h.jumlahJam, h.tarifPerJam, h.totalHonor, h.status]);
        summary = [{ label: 'Total Honor', value: formatRupiah(list.reduce((s, h) => s + h.totalHonor, 0)) }];
        subtitle = 'Seluruh transaksi honor non-batal';
        break;
      }
      case 'gaji_staf': {
        const list = data.staffSalaries.filter((s) => s.status !== 'dibatalkan');
        headers = ['No. Tx', 'Staf', 'Jabatan', 'Periode', 'Gaji Pokok', 'Tunjangan', 'Potongan', 'Total Bayar', 'Status'];
        rows = list.map((s) => [s.nomorTransaksi, s.staffNama, s.jabatan, s.periode, s.gajiPokok, s.tunjangan, s.potongan, s.totalBayar, s.status]);
        summary = [{ label: 'Total Gaji Staf', value: formatRupiah(list.reduce((s, x) => s + x.totalBayar, 0)) }];
        subtitle = 'Seluruh transaksi gaji non-batal';
        break;
      }
      case 'jurnal_umum': {
        const list = data.journals.filter((j) => j.status !== 'dibatalkan');
        headers = ['Tanggal', 'No. Jurnal', 'Keterangan', 'Kode COA', 'Nama Akun', 'Debit', 'Kredit'];
        for (const j of list) {
          for (const e of j.entries) {
            rows.push([formatTanggal(j.tanggal), j.nomorJurnal, j.keterangan, e.coaKode, e.coaNama, e.debit, e.kredit]);
          }
        }
        const td = list.reduce((s, j) => s + j.totalDebit, 0);
        const tk = list.reduce((s, j) => s + j.totalKredit, 0);
        summary = [
          { label: 'Total Debit', value: formatRupiah(td) },
          { label: 'Total Kredit', value: formatRupiah(tk) },
        ];
        subtitle = 'Seluruh jurnal sah dan koreksi';
        break;
      }
      case 'buku_besar':
      case 'neraca_saldo': {
        const map = new Map<string, { kode: string; nama: string; debit: number; kredit: number }>();
        for (const j of data.journals.filter((x) => x.status !== 'dibatalkan')) {
          for (const e of j.entries) {
            const c = map.get(e.coaKode) || { kode: e.coaKode, nama: e.coaNama, debit: 0, kredit: 0 };
            c.debit += e.debit;
            c.kredit += e.kredit;
            map.set(e.coaKode, c);
          }
        }
        const list = Array.from(map.values()).sort((a, b) => a.kode.localeCompare(b.kode));
        headers = ['Kode COA', 'Nama Akun', 'Total Debit', 'Total Kredit', 'Saldo Bersih'];
        rows = list.map((r) => [r.kode, r.nama, r.debit, r.kredit, r.debit - r.kredit]);
        summary = [
          { label: 'Total Debit', value: formatRupiah(list.reduce((s, r) => s + r.debit, 0)) },
          { label: 'Total Kredit', value: formatRupiah(list.reduce((s, r) => s + r.kredit, 0)) },
        ];
        subtitle = `Rekapitulasi per ${todayISO()}`;
        break;
      }
      case 'surplus_defisit': {
        const totIn = validIncomes.filter((i) => i.tanggal.startsWith(year)).reduce((s, i) => s + i.nominal, 0);
        const totOut = validExpenses.filter((e) => e.tanggal.startsWith(year)).reduce((s, e) => s + e.nominal, 0);
        headers = ['Komponen', 'Keterangan', 'Nominal'];
        const incCats = new Map<string, number>();
        for (const i of validIncomes.filter((x) => x.tanggal.startsWith(year))) incCats.set(i.kategori, (incCats.get(i.kategori) || 0) + i.nominal);
        const expCats = new Map<string, number>();
        for (const e of validExpenses.filter((x) => x.tanggal.startsWith(year))) expCats.set(e.kategori, (expCats.get(e.kategori) || 0) + e.nominal);
        rows = [
          ...Array.from(incCats.entries()).map(([k, v]) => ['Pendapatan', k, v]),
          ...Array.from(expCats.entries()).map(([k, v]) => ['Beban', k, -v]),
        ];
        summary = [
          { label: 'Total Pendapatan', value: formatRupiah(totIn) },
          { label: 'Total Pengeluaran', value: formatRupiah(totOut) },
          { label: 'Surplus / Defisit', value: formatRupiah(totIn - totOut) },
        ];
        subtitle = `Tahun Buku ${year}`;
        break;
      }
      case 'posisi_keuangan': {
        const paid = new Map<string, number>();
        for (const p of data.studentPayments) if (p.status === 'sah') paid.set(p.studentId, (paid.get(p.studentId) || 0) + p.nominal);
        const piutang = data.students.filter((s) => s.status === 'Aktif').reduce((sum, s) => sum + Math.max(0, s.totalBiaya - (paid.get(s.id) || 0)), 0);
        const kas = data.cashAccounts.filter((a) => a.aktif && a.jenis === 'kas').reduce((s, a) => s + a.saldoBerjalan, 0);
        const bank = data.cashAccounts.filter((a) => a.aktif && a.jenis === 'bank').reduce((s, a) => s + a.saldoBerjalan, 0);
        const hutang =
          data.teacherHonors.filter((h) => h.status === 'belum_dibayar').reduce((s, h) => s + h.totalHonor, 0) +
          data.staffSalaries.filter((g) => g.status === 'belum_dibayar').reduce((s, g) => s + g.totalBayar, 0);
        const totalAset = kas + bank + piutang;
        headers = ['Pos', 'Nama Pos', 'Nominal'];
        rows = [
          ['Aset', 'Kas Tunai', kas],
          ['Aset', 'Rekening Bank', bank],
          ['Aset', 'Piutang Pendidikan Siswa', piutang],
          ['Kewajiban', 'Utang Honor & Gaji', hutang],
          ['Ekuitas', 'Ekuitas / Aset Bersih Lembaga', totalAset - hutang],
        ];
        summary = [
          { label: 'Total Aset', value: formatRupiah(totalAset) },
          { label: 'Total Kewajiban', value: formatRupiah(hutang) },
          { label: 'Ekuitas Bersih', value: formatRupiah(totalAset - hutang) },
        ];
        subtitle = `Posisi Keuangan per ${todayISO()}`;
        break;
      }
    }

    const title = REPORT_OPTIONS.find((r) => r.id === reportType)?.label.replace(/^\d+\.\s*/, '') || 'Laporan Keuangan';
    return { title, subtitle, headers, rows, summary };
  }, [data, reportType, dateFrom, dateTo, month, year, category]);

  const handleExcel = () => {
    exportToExcel(`LP-GHI_${reportType}_${todayISO()}.xlsx`, built.title, built.headers, built.rows);
    notify('success', 'Laporan berhasil diekspor ke Excel (.xlsx).');
  };

  const handlePDF = () => {
    exportToPDF(
      `LP-GHI_${reportType}_${todayISO()}.pdf`,
      built.title,
      built.subtitle,
      data.settings,
      built.headers,
      built.rows,
      built.summary
    );
    notify('success', 'Laporan berhasil diekspor ke PDF.');
  };

  return (
    <div className="space-y-5">
      <div className="no-print">
        <PageHeader
          title="Laporan Keuangan"
          subtitle="Tersedia 16 jenis laporan terintegrasi dengan ekspor Excel (.xlsx), PDF, dan cetak langsung."
          actions={
            <>
              <button onClick={() => window.print()} className={btnSecondary}>
                <Printer className="w-4 h-4" />
                Cetak
              </button>
              <button onClick={handleExcel} className={btnPrimary}>
                <Download className="w-4 h-4" />
                Export Excel
              </button>
              <button onClick={handlePDF} className={btnGold}>
                <FileText className="w-4 h-4" />
                Export PDF
              </button>
            </>
          }
        />

        <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2">
            <label className={labelCls}>Jenis Laporan</label>
            <select value={reportType} onChange={(e) => { setReportType(e.target.value as ReportType); setCategory(''); }} className={inputCls}>
              {REPORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>{opt.label}</option>
              ))}
            </select>
          </div>
          {(reportType === 'pemasukan_harian' || reportType === 'pengeluaran_harian') && (
            <>
              <div><label className={labelCls}>Tanggal Awal</label><input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className={inputCls} /></div>
              <div><label className={labelCls}>Tanggal Akhir</label><input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={inputCls} /></div>
            </>
          )}
          {(reportType === 'pemasukan_bulanan' || reportType === 'pengeluaran_bulanan' || reportType === 'pembayaran_siswa') && (
            <div><label className={labelCls}>Bulan</label><input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className={inputCls} /></div>
          )}
          {(reportType === 'tahunan' || reportType === 'surplus_defisit') && (
            <div><label className={labelCls}>Tahun</label><input type="number" min={2000} max={2100} value={year} onChange={(e) => setYear(e.target.value)} className={`${inputCls} font-mono`} /></div>
          )}
          {reportType.startsWith('pemasukan') && (
            <div><label className={labelCls}>Kategori</label><select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}><option value="">Semua</option>{INCOME_CATEGORIES.map((c) => <option key={c.label} value={c.label}>{c.label}</option>)}</select></div>
          )}
          {reportType.startsWith('pengeluaran') && (
            <div><label className={labelCls}>Kategori</label><select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}><option value="">Semua</option>{EXPENSE_CATEGORIES.map((c) => <option key={c.label} value={c.label}>{c.label}</option>)}</select></div>
          )}
        </div>
      </div>

      {/* Report Preview & Print Area */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden print-area">
        <div className="px-6 py-5 border-b border-slate-200">
          <div className="text-xs font-semibold text-[#B08E22]">{data.settings.namaLembaga} · {data.settings.namaAplikasi}</div>
          <h2 className="text-lg font-bold text-[#10243A] mt-0.5">{built.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{built.subtitle}</p>
        </div>

        {built.rows.length === 0 ? (
          <EmptyState title="Tidak ada data untuk filter ini" description="Ubah rentang tanggal, bulan, tahun, atau kategori untuk melihat data laporan." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#10243A] text-white text-xs">
                <tr>
                  {built.headers.map((h) => (
                    <th key={h} className={`font-semibold px-4 py-3 whitespace-nowrap ${/nominal|debit|kredit|saldo|total|biaya|bayar|sisa|tarif|gaji|tunjangan|potongan|pemasukan|pengeluaran|surplus|piutang/i.test(h) ? 'text-right' : 'text-left'}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {built.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    {row.map((cell, ci) => (
                      <td key={ci} className={`px-4 py-2.5 text-xs ${typeof cell === 'number' ? 'text-right font-mono tabular-nums whitespace-nowrap' : 'text-slate-700'}`}>
                        {typeof cell === 'number' ? formatRupiah(cell) : cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {built.summary.length > 0 && (
          <div className="px-6 py-4 bg-[#F4F6F9] border-t border-slate-200 flex flex-wrap gap-6">
            {built.summary.map((s) => (
              <div key={s.label}>
                <div className="text-[11px] text-slate-500">{s.label}</div>
                <div className="text-sm font-bold font-mono tabular-nums text-[#10243A]">{s.value}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
