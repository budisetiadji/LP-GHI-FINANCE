import { useMemo } from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import { ArrowRight, Database, Plus } from 'lucide-react';
import {
  AppDataState,
  NavPage,
  UserProfile,
  currentMonthISO,
  formatRupiah,
  formatTanggal,
} from '../types';
import { EmptyState, PageHeader, StatCard, StatusText, btnGold, btnPrimary, btnSecondary } from '../components/UiPrimitives';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend);

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const CHART_COLORS = ['#10243A', '#D4AF37', '#2563EB', '#15803D', '#B45309', '#64748B', '#0F766E', '#9333EA'];

export function DashboardPage({
  data,
  userProfile,
  onNavigate,
  onInitMaster,
  initializing,
}: {
  data: AppDataState;
  userProfile: UserProfile;
  onNavigate: (page: NavPage) => void;
  onInitMaster: () => void;
  initializing: boolean;
}) {
  const canWrite = userProfile.role === 'admin' || userProfile.role === 'bendahara';
  const currentMonth = currentMonthISO();
  const currentYear = String(data.settings.tahunBuku || new Date().getFullYear());

  const stats = useMemo(() => {
    const activeAccounts = data.cashAccounts.filter((a) => a.aktif);
    const totalSaldo = activeAccounts.reduce((s, a) => s + a.saldoBerjalan, 0);
    const saldoKas = activeAccounts.filter((a) => a.jenis === 'kas').reduce((s, a) => s + a.saldoBerjalan, 0);
    const saldoBank = activeAccounts.filter((a) => a.jenis === 'bank').reduce((s, a) => s + a.saldoBerjalan, 0);

    const validIncomes = data.incomes.filter((i) => i.status === 'sah');
    const validExpenses = data.expenses.filter((e) => e.status === 'sah');

    const pemasukanBulan = validIncomes
      .filter((i) => i.tanggal.startsWith(currentMonth))
      .reduce((s, i) => s + i.nominal, 0);
    const pengeluaranBulan = validExpenses
      .filter((e) => e.tanggal.startsWith(currentMonth))
      .reduce((s, e) => s + e.nominal, 0);
    const surplusBulan = pemasukanBulan - pengeluaranBulan;

    const paidByStudent = new Map<string, number>();
    for (const p of data.studentPayments) {
      if (p.status !== 'sah') continue;
      paidByStudent.set(p.studentId, (paidByStudent.get(p.studentId) || 0) + p.nominal);
    }

    const activeStudents = data.students.filter((s) => s.status === 'Aktif');
    const tunggakanList = data.students
      .filter((s) => s.status === 'Aktif')
      .map((s) => {
        const terbayar = paidByStudent.get(s.id) || 0;
        const sisa = Math.max(0, s.totalBiaya - terbayar);
        const status = terbayar <= 0 ? 'Belum Bayar' : sisa <= 0 ? 'Lunas' : 'Cicilan';
        return { ...s, terbayar, sisa, paymentStatus: status };
      })
      .filter((s) => s.sisa > 0)
      .sort((a, b) => b.sisa - a.sisa);

    const totalPiutang = tunggakanList.reduce((s, t) => s + t.sisa, 0);
    const jumlahTransaksi = validIncomes.length + validExpenses.length;

    // Monthly 12-month chart for current year
    const monthlyIncome = new Array(12).fill(0);
    const monthlyExpense = new Array(12).fill(0);
    for (const inc of validIncomes) {
      if (inc.tanggal.startsWith(currentYear)) {
        const m = Number(inc.tanggal.slice(5, 7)) - 1;
        if (m >= 0 && m < 12) monthlyIncome[m] += inc.nominal;
      }
    }
    for (const exp of validExpenses) {
      if (exp.tanggal.startsWith(currentYear)) {
        const m = Number(exp.tanggal.slice(5, 7)) - 1;
        if (m >= 0 && m < 12) monthlyExpense[m] += exp.nominal;
      }
    }

    // Expense composition
    const expMap = new Map<string, number>();
    for (const exp of validExpenses) {
      expMap.set(exp.kategori, (expMap.get(exp.kategori) || 0) + exp.nominal);
    }
    const expComposition = Array.from(expMap.entries()).sort((a, b) => b[1] - a[1]);

    // Income source composition
    const incMap = new Map<string, number>();
    for (const inc of validIncomes) {
      incMap.set(inc.kategori, (incMap.get(inc.kategori) || 0) + inc.nominal);
    }
    const incComposition = Array.from(incMap.entries()).sort((a, b) => b[1] - a[1]);

    // Recent combined transactions
    const recentTx = [
      ...data.incomes.map((i) => ({
        id: i.id,
        nomor: i.nomorTransaksi,
        tanggal: i.tanggal,
        tipe: 'Masuk' as const,
        kategori: i.kategori,
        keterangan: i.sumber || i.keterangan,
        akun: i.akunNama,
        nominal: i.nominal,
        status: i.status,
      })),
      ...data.expenses.map((e) => ({
        id: e.id,
        nomor: e.nomorTransaksi,
        tanggal: e.tanggal,
        tipe: 'Keluar' as const,
        kategori: e.kategori,
        keterangan: e.penerima || e.keterangan,
        akun: e.akunNama,
        nominal: e.nominal,
        status: e.status,
      })),
    ]
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
      .slice(0, 8);

    return {
      totalSaldo,
      saldoKas,
      saldoBank,
      pemasukanBulan,
      pengeluaranBulan,
      surplusBulan,
      totalPiutang,
      jumlahSiswaAktif: activeStudents.length,
      jumlahTransaksi,
      monthlyIncome,
      monthlyExpense,
      expComposition,
      incComposition,
      recentTx,
      tunggakanList: tunggakanList.slice(0, 8),
    };
  }, [data, currentMonth, currentYear]);

  const needsSetup = data.coa.length === 0 || data.cashAccounts.length === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard Keuangan"
        subtitle={`${data.settings.namaLembaga} · Periode aktif ${currentMonth}`}
        actions={
          canWrite ? (
            <>
              <button onClick={() => onNavigate('payments')} className={btnGold}>
                <Plus className="w-4 h-4" />
                Bayar Siswa
              </button>
              <button onClick={() => onNavigate('incomes')} className={btnPrimary}>
                <Plus className="w-4 h-4" />
                Pemasukan
              </button>
              <button onClick={() => onNavigate('expenses')} className={btnSecondary}>
                <Plus className="w-4 h-4" />
                Pengeluaran
              </button>
            </>
          ) : undefined
        }
      />

      {needsSetup && userProfile.role === 'admin' && (
        <div className="bg-white border border-[#D4AF37] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-[#B08E22] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-[#10243A]">
                Inisialisasi Data Master Awal Diperlukan
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Database baru siap digunakan. Klik tombol di samping untuk membuat Chart of Accounts
                standar, akun Kas Tunai & Rekening Bank default, serta pengaturan lembaga awal.
              </p>
            </div>
          </div>
          <button
            onClick={onInitMaster}
            disabled={initializing}
            className={btnPrimary}
          >
            {initializing ? 'Menginisialisasi...' : 'Inisialisasi Data Master'}
          </button>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <StatCard
          label="Total Saldo Seluruh Akun"
          value={formatRupiah(stats.totalSaldo)}
          hint={`${data.cashAccounts.filter((a) => a.aktif).length} akun aktif`}
          tone="navy"
        />
        <StatCard
          label="Saldo Kas Tunai"
          value={formatRupiah(stats.saldoKas)}
          hint="Seluruh akun kas tunai"
        />
        <StatCard
          label="Saldo Rekening Bank"
          value={formatRupiah(stats.saldoBank)}
          hint="Seluruh rekening bank"
        />
        <StatCard
          label="Pemasukan Bulan Ini"
          value={formatRupiah(stats.pemasukanBulan)}
          hint={`Periode ${currentMonth}`}
          tone="positive"
        />
        <StatCard
          label="Pengeluaran Bulan Ini"
          value={formatRupiah(stats.pengeluaranBulan)}
          hint={`Periode ${currentMonth}`}
          tone="negative"
        />
      </div>

      {/* Secondary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Surplus / Defisit Bulan Ini"
          value={formatRupiah(stats.surplusBulan)}
          hint={stats.surplusBulan >= 0 ? 'Surplus operasional' : 'Defisit operasional'}
          tone={stats.surplusBulan >= 0 ? 'positive' : 'negative'}
        />
        <StatCard
          label="Total Piutang Siswa"
          value={formatRupiah(stats.totalPiutang)}
          hint={`${stats.tunggakanList.length} siswa memiliki sisa tagihan`}
          tone="gold"
        />
        <StatCard
          label="Jumlah Siswa Aktif"
          value={String(stats.jumlahSiswaAktif)}
          hint={`Dari ${data.students.length} total siswa`}
        />
        <StatCard
          label="Jumlah Transaksi Sah"
          value={String(stats.jumlahTransaksi)}
          hint={`${data.journals.filter((j) => j.status === 'sah').length} jurnal seimbang`}
        />
      </div>

      {/* 12-Month Bar Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-[#10243A]">
              Arus Pemasukan & Pengeluaran ({currentYear})
            </h2>
            <p className="text-xs text-slate-500">
              Rekapitulasi 12 bulan berdasarkan transaksi sah (tidak termasuk transfer antar rekening)
            </p>
          </div>
          <button
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#10243A] hover:text-[#B08E22] cursor-pointer"
          >
            Lihat Laporan Lengkap <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="h-[280px]">
          <Bar
            data={{
              labels: MONTH_LABELS,
              datasets: [
                {
                  label: 'Pemasukan',
                  data: stats.monthlyIncome,
                  backgroundColor: '#10243A',
                  borderRadius: 4,
                },
                {
                  label: 'Pengeluaran',
                  data: stats.monthlyExpense,
                  backgroundColor: '#D4AF37',
                  borderRadius: 4,
                },
              ],
            }}
            options={{
              responsive: true,
              maintainAspectRatio: false,
              plugins: {
                legend: { position: 'top', align: 'end', labels: { boxWidth: 12, font: { size: 12 } } },
                tooltip: {
                  callbacks: {
                    label: (ctx) => `${ctx.dataset.label}: ${formatRupiah(Number(ctx.raw || 0))}`,
                  },
                },
              },
              scales: {
                y: {
                  beginAtZero: true,
                  ticks: {
                    callback: (val) => {
                      const n = Number(val);
                      if (n >= 1000000) return `${(n / 1000000).toFixed(1)} jt`;
                      if (n >= 1000) return `${(n / 1000).toFixed(0)} rb`;
                      return String(n);
                    },
                  },
                  grid: { color: '#EEF2F6' },
                },
                x: { grid: { display: false } },
              },
            }}
          />
        </div>
      </div>

      {/* Composition Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <h2 className="text-base font-bold text-[#10243A] mb-1">Sumber Pemasukan</h2>
          <p className="text-xs text-slate-500 mb-4">Komposisi seluruh pemasukan sah per kategori</p>
          {stats.incComposition.length === 0 ? (
            <EmptyState
              title="Belum ada data pemasukan"
              description="Catat pembayaran siswa atau pemasukan manual untuk melihat grafik sumber pemasukan."
            />
          ) : (
            <div className="h-[250px] flex items-center justify-center">
              <Doughnut
                data={{
                  labels: stats.incComposition.map(([k]) => k),
                  datasets: [
                    {
                      data: stats.incComposition.map(([, v]) => v),
                      backgroundColor: CHART_COLORS,
                      borderWidth: 2,
                      borderColor: '#FFFFFF',
                    },
                  ],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { position: 'right', labels: { boxWidth: 10, font: { size: 11 } } },
                    tooltip: {
                      callbacks: {
                        label: (ctx) => `${ctx.label}: ${formatRupiah(Number(ctx.raw || 0))}`,
                      },
                    },
                  },
                }}
              />
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <h2 className="text-base font-bold text-[#10243A] mb-1">Komposisi Pengeluaran</h2>
          <p className="text-xs text-slate-500 mb-4">Proporsi seluruh pengeluaran sah per kategori</p>
          {stats.expComposition.length === 0 ? (
            <EmptyState
              title="Belum ada data pengeluaran"
              description="Catat biaya operasional, honor pengajar, atau gaji staf untuk melihat grafik pengeluaran."
            />
          ) : (
            <div className="h-[250px] flex items-center justify-center">
              <Doughnut
                data={{
                  labels: stats.expComposition.map(([k]) => k),
                  datasets: [
                    {
                      data: stats.expComposition.map(([, v]) => v),
                      backgroundColor: ['#B91C1C', '#D4AF37', '#10243A', '#B45309', '#475569', '#0F766E', '#64748B', '#2563EB'],
                      borderWidth: 2,
                      borderColor: '#FFFFFF',
                    },
                  ],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { position: 'right', labels: { boxWidth: 10, font: { size: 11 } } },
                    tooltip: {
                      callbacks: {
                        label: (ctx) => `${ctx.label}: ${formatRupiah(Number(ctx.raw || 0))}`,
                      },
                    },
                  },
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Bottom Tables */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-[#10243A]">Transaksi Terbaru</h2>
            <button
              onClick={() => onNavigate('incomes')}
              className="text-xs font-semibold text-[#10243A] hover:text-[#B08E22] cursor-pointer"
            >
              Semua Transaksi
            </button>
          </div>
          {stats.recentTx.length === 0 ? (
            <EmptyState
              title="Belum ada transaksi tercatat"
              description="Transaksi pemasukan dan pengeluaran terbaru akan muncul secara otomatis di sini."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F4F6F9] text-xs text-slate-600">
                  <tr>
                    <th className="text-left font-semibold px-4 py-2.5">Tanggal</th>
                    <th className="text-left font-semibold px-4 py-2.5">Kategori / Pihak</th>
                    <th className="text-right font-semibold px-4 py-2.5">Nominal</th>
                    <th className="text-left font-semibold px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.recentTx.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                        <div>{formatTanggal(tx.tanggal)}</div>
                        <div className="font-mono text-[11px] text-slate-400">{tx.nomor}</div>
                      </td>
                      <td className="px-4 py-2.5 min-w-[160px]">
                        <div className="text-xs font-semibold text-[#10243A] truncate max-w-[200px]">{tx.kategori}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[200px]">{tx.keterangan}</div>
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${
                          tx.status === 'dibatalkan'
                            ? 'text-slate-400 line-through'
                            : tx.tipe === 'Masuk'
                            ? 'text-emerald-700'
                            : 'text-red-700'
                        }`}
                      >
                        {tx.tipe === 'Masuk' ? '+' : '-'}{formatRupiah(tx.nominal)}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusText status={tx.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-[#10243A]">Daftar Tunggakan Siswa</h2>
            <button
              onClick={() => onNavigate('payments')}
              className="text-xs font-semibold text-[#10243A] hover:text-[#B08E22] cursor-pointer"
            >
              Kelola Pembayaran
            </button>
          </div>
          {stats.tunggakanList.length === 0 ? (
            <EmptyState
              title="Tidak ada tunggakan aktif"
              description="Seluruh siswa aktif telah melunasi biaya pendidikan atau belum ada data siswa."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F4F6F9] text-xs text-slate-600">
                  <tr>
                    <th className="text-left font-semibold px-4 py-2.5">Siswa</th>
                    <th className="text-left font-semibold px-4 py-2.5">Program</th>
                    <th className="text-right font-semibold px-4 py-2.5">Sisa Tagihan</th>
                    <th className="text-left font-semibold px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.tunggakanList.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <div className="text-xs font-semibold text-[#10243A]">{s.nama}</div>
                        <div className="text-[11px] font-mono text-slate-400">{s.nis}</div>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        <div>{s.program}</div>
                        <div className="text-[11px] text-slate-400">Angkatan {s.angkatan}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs font-semibold text-red-700 whitespace-nowrap">
                        {formatRupiah(s.sisa)}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusText status={s.paymentStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
