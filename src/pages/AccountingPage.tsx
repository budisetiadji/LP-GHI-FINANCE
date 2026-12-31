import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  AppDataState,
  CoaType,
  JournalLine,
  NormalBalance,
  UserProfile,
  formatRupiah,
  formatTanggal,
  todayISO,
} from '../types';
import { Actor, saveCoa, saveManualJournal } from '../services/financeService';
import {
  EmptyState,
  Modal,
  PageHeader,
  StatusText,
  btnPrimary,
  btnSecondary,
  inputCls,
  labelCls,
} from '../components/UiPrimitives';

type AccTab = 'coa' | 'journal' | 'bukukas' | 'bukubank' | 'ledger' | 'trial' | 'activity' | 'balance';

export function AccountingPage({
  data,
  userProfile,
  actor,
  notify,
}: {
  data: AppDataState;
  userProfile: UserProfile;
  actor: Actor;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const isAdmin = userProfile.role === 'admin';
  const canWrite = userProfile.role === 'admin' || userProfile.role === 'bendahara';
  const [tab, setTab] = useState<AccTab>('journal');
  const [selectedCoa, setSelectedCoa] = useState('1101');
  const [saving, setSaving] = useState(false);

  // COA Modal
  const [coaModal, setCoaModal] = useState(false);
  const [cForm, setCForm] = useState({
    kode: '',
    nama: '',
    tipe: 'beban' as CoaType,
    saldoNormal: 'debit' as NormalBalance,
    kategori: 'Beban Operasional',
    aktif: true,
  });

  // Manual Journal Modal
  const [jModal, setJModal] = useState(false);
  const [jTanggal, setJTanggal] = useState(todayISO());
  const [jKet, setJKet] = useState('');
  const [jLines, setJLines] = useState<JournalLine[]>([
    { coaKode: '1101', coaNama: 'Kas Tunai', debit: 0, kredit: 0 },
    { coaKode: '3101', coaNama: 'Modal / Ekuitas Awal Lembaga', debit: 0, kredit: 0 },
  ]);

  const activeJournals = useMemo(
    () => [...data.journals].sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    [data.journals]
  );

  const postedJournals = useMemo(
    () => data.journals.filter((j) => j.status === 'sah' || j.status === 'koreksi'),
    [data.journals]
  );

  const trialBalance = useMemo(() => {
    const map = new Map<string, { kode: string; nama: string; tipe: CoaType; saldoNormal: NormalBalance; debit: number; kredit: number }>();
    for (const c of data.coa) {
      map.set(c.kode, { kode: c.kode, nama: c.nama, tipe: c.tipe, saldoNormal: c.saldoNormal, debit: 0, kredit: 0 });
    }
    for (const j of postedJournals) {
      for (const e of j.entries) {
        const curr = map.get(e.coaKode) || {
          kode: e.coaKode,
          nama: e.coaNama,
          tipe: 'aset' as CoaType,
          saldoNormal: 'debit' as NormalBalance,
          debit: 0,
          kredit: 0,
        };
        curr.debit += Number(e.debit) || 0;
        curr.kredit += Number(e.kredit) || 0;
        map.set(e.coaKode, curr);
      }
    }
    const rows = Array.from(map.values()).sort((a, b) => a.kode.localeCompare(b.kode));
    const totalDebit = rows.reduce((s, r) => s + r.debit, 0);
    const totalKredit = rows.reduce((s, r) => s + r.kredit, 0);
    return { rows, totalDebit, totalKredit };
  }, [data.coa, postedJournals]);

  const ledgerEntries = useMemo(() => {
    const rows: { tanggal: string; nomorJurnal: string; keterangan: string; debit: number; kredit: number; saldo: number }[] = [];
    let running = 0;
    const coa = data.coa.find((c) => c.kode === selectedCoa);
    const normal = coa?.saldoNormal || 'debit';
    const sorted = [...postedJournals].sort((a, b) => a.tanggal.localeCompare(b.tanggal));
    for (const j of sorted) {
      for (const e of j.entries) {
        if (e.coaKode !== selectedCoa) continue;
        running += normal === 'debit' ? (e.debit - e.kredit) : (e.kredit - e.debit);
        rows.push({
          tanggal: j.tanggal,
          nomorJurnal: j.nomorJurnal,
          keterangan: j.keterangan,
          debit: e.debit,
          kredit: e.kredit,
          saldo: running,
        });
      }
    }
    return { rows, saldoAkhir: running };
  }, [postedJournals, selectedCoa, data.coa]);

  const activityReport = useMemo(() => {
    const pendapatan = trialBalance.rows
      .filter((r) => r.tipe === 'pendapatan')
      .map((r) => ({ ...r, net: r.kredit - r.debit }))
      .filter((r) => r.net !== 0);
    const beban = trialBalance.rows
      .filter((r) => r.tipe === 'beban')
      .map((r) => ({ ...r, net: r.debit - r.kredit }))
      .filter((r) => r.net !== 0);
    const totalPendapatan = pendapatan.reduce((s, r) => s + r.net, 0);
    const totalBeban = beban.reduce((s, r) => s + r.net, 0);
    return { pendapatan, beban, totalPendapatan, totalBeban, surplus: totalPendapatan - totalBeban };
  }, [trialBalance]);

  const balanceSheet = useMemo(() => {
    const kasTunai = data.cashAccounts.filter((a) => a.aktif && a.jenis === 'kas').reduce((s, a) => s + a.saldoBerjalan, 0);
    const bankSaldo = data.cashAccounts.filter((a) => a.aktif && a.jenis === 'bank').reduce((s, a) => s + a.saldoBerjalan, 0);
    const lainnyaSaldo = data.cashAccounts.filter((a) => a.aktif && a.jenis === 'lainnya').reduce((s, a) => s + a.saldoBerjalan, 0);
    const paidMap = new Map<string, number>();
    for (const p of data.studentPayments) {
      if (p.status === 'sah') paidMap.set(p.studentId, (paidMap.get(p.studentId) || 0) + p.nominal);
    }
    const piutangSiswa = data.students
      .filter((s) => s.status === 'Aktif')
      .reduce((sum, s) => sum + Math.max(0, s.totalBiaya - (paidMap.get(s.id) || 0)), 0);
    const kewajibanHonor = data.teacherHonors.filter((h) => h.status === 'belum_dibayar').reduce((s, h) => s + h.totalHonor, 0);
    const kewajibanGaji = data.staffSalaries.filter((g) => g.status === 'belum_dibayar').reduce((s, g) => s + g.totalBayar, 0);
    const totalAset = kasTunai + bankSaldo + lainnyaSaldo + piutangSiswa;
    const totalKewajiban = kewajibanHonor + kewajibanGaji;
    const ekuitasBersih = totalAset - totalKewajiban;
    return { kasTunai, bankSaldo, lainnyaSaldo, piutangSiswa, totalAset, kewajibanHonor, kewajibanGaji, totalKewajiban, ekuitasBersih };
  }, [data]);

  const bukuKasRows = data.cashMutations.filter((m) => {
    const acc = data.cashAccounts.find((a) => a.id === m.keAkunId || a.id === m.dariAkunId);
    return acc?.jenis === 'kas';
  });
  const bukuBankRows = data.cashMutations.filter((m) => {
    const acc = data.cashAccounts.find((a) => a.id === m.keAkunId || a.id === m.dariAkunId);
    return acc?.jenis === 'bank';
  });

  const submitCoa = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveCoa(cForm, actor);
      notify('success', `Akun COA ${cForm.kode} berhasil disimpan.`);
      setCoaModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan COA.');
    } finally { setSaving(false); }
  };

  const submitManualJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveManualJournal({ tanggal: jTanggal, keterangan: jKet, entries: jLines }, actor);
      notify('success', 'Jurnal umum manual berhasil disimpan.');
      setJModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan jurnal.');
    } finally { setSaving(false); }
  };

  const jDebitSum = jLines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const jKreditSum = jLines.reduce((s, l) => s + (Number(l.kredit) || 0), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pembukuan & Akuntansi"
        subtitle="Sistem double-entry otomatis dengan keseimbangan Total Debit = Total Kredit."
        actions={
          <>
            {isAdmin && tab === 'coa' && (
              <button onClick={() => setCoaModal(true)} className={btnPrimary}>
                <Plus className="w-4 h-4" />
                Tambah COA
              </button>
            )}
            {canWrite && tab === 'journal' && (
              <button
                onClick={() => {
                  setJTanggal(todayISO());
                  setJKet('');
                  setJLines([
                    { coaKode: data.coa[0]?.kode || '1101', coaNama: data.coa[0]?.nama || 'Kas Tunai', debit: 0, kredit: 0 },
                    { coaKode: '3101', coaNama: 'Modal / Ekuitas Awal Lembaga', debit: 0, kredit: 0 },
                  ]);
                  setJModal(true);
                }}
                className={btnPrimary}
              >
                <Plus className="w-4 h-4" />
                Jurnal Manual
              </button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg">
        {[
          { id: 'journal', label: 'Jurnal Umum' },
          { id: 'coa', label: 'Chart of Accounts' },
          { id: 'bukukas', label: 'Buku Kas' },
          { id: 'bukubank', label: 'Buku Bank' },
          { id: 'ledger', label: 'Buku Besar' },
          { id: 'trial', label: 'Neraca Saldo' },
          { id: 'activity', label: 'Surplus / Defisit' },
          { id: 'balance', label: 'Posisi Keuangan' },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id as AccTab)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === item.id ? 'bg-white text-[#10243A] shadow-sm' : 'text-slate-600 hover:text-[#10243A]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Jurnal Umum */}
      {tab === 'journal' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {activeJournals.length === 0 ? (
            <EmptyState title="Belum ada jurnal umum" description="Jurnal debit & kredit otomatis dibuat saat transaksi dicatat." />
          ) : (
            <div className="divide-y divide-slate-200">
              {activeJournals.map((j) => (
                <div key={j.id} className="p-4 hover:bg-slate-50/70">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[#10243A]">{j.nomorJurnal}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-600">{formatTanggal(j.tanggal)}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-500 capitalize">{j.refModul.replace('_', ' ')}</span>
                    </div>
                    <StatusText status={j.status} />
                  </div>
                  <p className="text-xs text-slate-700 mb-2">{j.keterangan}</p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-[#F4F6F9] text-slate-500">
                        <tr>
                          <th className="text-left px-3 py-1.5 font-medium">Akun</th>
                          <th className="text-right px-3 py-1.5 font-medium w-40">Debit</th>
                          <th className="text-right px-3 py-1.5 font-medium w-40">Kredit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {j.entries.map((e, idx) => (
                          <tr key={idx}>
                            <td className={`px-3 py-1.5 ${e.kredit > 0 ? 'pl-8 text-slate-600' : 'text-[#10243A] font-medium'}`}>
                              <span className="font-mono text-[11px] mr-2">{e.coaKode}</span>{e.coaNama}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono tabular-nums">{e.debit > 0 ? formatRupiah(e.debit) : '-'}</td>
                            <td className="px-3 py-1.5 text-right font-mono tabular-nums">{e.kredit > 0 ? formatRupiah(e.kredit) : '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Chart of Accounts */}
      {tab === 'coa' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {data.coa.length === 0 ? (
            <EmptyState title="Chart of Accounts belum tersedia" description="Admin dapat menginisialisasi data master awal di Dashboard atau menambah akun COA satu per satu." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#10243A] text-white text-xs">
                  <tr>
                    <th className="text-left font-semibold px-4 py-3">Kode</th>
                    <th className="text-left font-semibold px-4 py-3">Nama Akun</th>
                    <th className="text-left font-semibold px-4 py-3">Tipe</th>
                    <th className="text-left font-semibold px-4 py-3">Kategori</th>
                    <th className="text-left font-semibold px-4 py-3">Saldo Normal</th>
                    <th className="text-left font-semibold px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...data.coa].sort((a, b) => a.kode.localeCompare(b.kode)).map((c) => (
                    <tr key={c.kode} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-[#10243A]">{c.kode}</td>
                      <td className="px-4 py-2.5 text-xs text-[#10243A]">{c.nama}</td>
                      <td className="px-4 py-2.5 text-xs capitalize text-slate-600">{c.tipe}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">{c.kategori}</td>
                      <td className="px-4 py-2.5 text-xs capitalize text-slate-600">{c.saldoNormal}</td>
                      <td className="px-4 py-2.5"><StatusText status={c.aktif ? 'Aktif' : 'Nonaktif'} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Buku Kas / Buku Bank */}
      {(tab === 'bukukas' || tab === 'bukubank') && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-[#10243A]">{tab === 'bukukas' ? 'Buku Kas Tunai' : 'Buku Bank'}</h2>
          </div>
          {(tab === 'bukukas' ? bukuKasRows : bukuBankRows).length === 0 ? (
            <EmptyState title="Belum ada mutasi tercatat" description="Transaksi yang menggunakan akun ini akan tampil otomatis." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#10243A] text-white text-xs">
                  <tr>
                    <th className="text-left font-semibold px-4 py-3">Tanggal</th>
                    <th className="text-left font-semibold px-4 py-3">No. Transaksi</th>
                    <th className="text-left font-semibold px-4 py-3">Keterangan</th>
                    <th className="text-right font-semibold px-4 py-3">Masuk</th>
                    <th className="text-right font-semibold px-4 py-3">Keluar</th>
                    <th className="text-left font-semibold px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(tab === 'bukukas' ? bukuKasRows : bukuBankRows).sort((a, b) => a.tanggal.localeCompare(b.tanggal)).map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">{formatTanggal(m.tanggal)}</td>
                      <td className="px-4 py-2.5 font-mono text-xs">{m.nomorTransaksi}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-700">{m.keterangan}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs text-emerald-700">{m.tipe === 'masuk' ? formatRupiah(m.nominal) : '-'}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs text-red-700">{m.tipe === 'keluar' ? formatRupiah(m.nominal) : '-'}</td>
                      <td className="px-4 py-2.5"><StatusText status={m.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Buku Besar */}
      {tab === 'ledger' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-[#10243A]">Buku Besar per Akun</h2>
            <select value={selectedCoa} onChange={(e) => setSelectedCoa(e.target.value)} className={`${inputCls} sm:w-80`}>
              {[...data.coa].sort((a, b) => a.kode.localeCompare(b.kode)).map((c) => (
                <option key={c.kode} value={c.kode}>{c.kode} – {c.nama}</option>
              ))}
            </select>
          </div>
          {ledgerEntries.rows.length === 0 ? (
            <EmptyState title="Tidak ada mutasi jurnal pada akun ini" description="Pilih akun lain atau catat transaksi terlebih dahulu." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#10243A] text-white text-xs">
                  <tr>
                    <th className="text-left font-semibold px-4 py-3">Tanggal</th>
                    <th className="text-left font-semibold px-4 py-3">No. Jurnal</th>
                    <th className="text-left font-semibold px-4 py-3">Keterangan</th>
                    <th className="text-right font-semibold px-4 py-3">Debit</th>
                    <th className="text-right font-semibold px-4 py-3">Kredit</th>
                    <th className="text-right font-semibold px-4 py-3">Saldo Berjalan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledgerEntries.rows.map((r, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 text-xs whitespace-nowrap">{formatTanggal(r.tanggal)}</td>
                      <td className="px-4 py-2.5 font-mono text-xs">{r.nomorJurnal}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-700">{r.keterangan}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs">{r.debit > 0 ? formatRupiah(r.debit) : '-'}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs">{r.kredit > 0 ? formatRupiah(r.kredit) : '-'}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs font-bold text-[#10243A]">{formatRupiah(r.saldo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Neraca Saldo */}
      {tab === 'trial' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#10243A] text-white text-xs">
                <tr>
                  <th className="text-left font-semibold px-4 py-3">Kode</th>
                  <th className="text-left font-semibold px-4 py-3">Nama Akun</th>
                  <th className="text-left font-semibold px-4 py-3">Tipe</th>
                  <th className="text-right font-semibold px-4 py-3">Total Debit</th>
                  <th className="text-right font-semibold px-4 py-3">Total Kredit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {trialBalance.rows.filter((r) => r.debit > 0 || r.kredit > 0).map((r) => (
                  <tr key={r.kode} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-xs">{r.kode}</td>
                    <td className="px-4 py-2.5 text-xs font-medium text-[#10243A]">{r.nama}</td>
                    <td className="px-4 py-2.5 text-xs capitalize text-slate-600">{r.tipe}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs">{formatRupiah(r.debit)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs">{formatRupiah(r.kredit)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#F4F6F9] font-bold text-xs text-[#10243A]">
                <tr>
                  <td colSpan={3} className="px-4 py-3">Total Neraca Saldo ({trialBalance.totalDebit === trialBalance.totalKredit ? 'SEIMBANG' : 'TIDAK SEIMBANG'})</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatRupiah(trialBalance.totalDebit)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatRupiah(trialBalance.totalKredit)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Aktivitas / Surplus-Defisit */}
      {tab === 'activity' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <h2 className="text-base font-bold text-[#10243A]">Laporan Aktivitas (Surplus / Defisit)</h2>
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-emerald-700 pb-1 border-b border-slate-200">Pendapatan</h3>
            {activityReport.pendapatan.length === 0 && <p className="text-xs text-slate-400">Belum ada pendapatan tercatat.</p>}
            {activityReport.pendapatan.map((r) => (
              <div key={r.kode} className="flex justify-between text-xs py-1">
                <span><span className="font-mono text-slate-400 mr-2">{r.kode}</span>{r.nama}</span>
                <span className="font-mono tabular-nums font-medium">{formatRupiah(r.net)}</span>
              </div>
            ))}
            <div className="flex justify-between text-xs font-bold pt-2 border-t border-slate-200">
              <span>Total Pendapatan</span>
              <span className="font-mono tabular-nums text-emerald-700">{formatRupiah(activityReport.totalPendapatan)}</span>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold text-red-700 pb-1 border-b border-slate-200">Beban & Pengeluaran</h3>
            {activityReport.beban.length === 0 && <p className="text-xs text-slate-400">Belum ada beban tercatat.</p>}
            {activityReport.beban.map((r) => (
              <div key={r.kode} className="flex justify-between text-xs py-1">
                <span><span className="font-mono text-slate-400 mr-2">{r.kode}</span>{r.nama}</span>
                <span className="font-mono tabular-nums font-medium">{formatRupiah(r.net)}</span>
              </div>
            ))}
            <div className="flex justify-between text-xs font-bold pt-2 border-t border-slate-200">
              <span>Total Beban</span>
              <span className="font-mono tabular-nums text-red-700">{formatRupiah(activityReport.totalBeban)}</span>
            </div>
          </div>

          <div className="flex justify-between items-center p-4 bg-[#10243A] text-white rounded-xl">
            <span className="text-sm font-bold">{activityReport.surplus >= 0 ? 'Surplus Bersih' : 'Defisit Bersih'}</span>
            <span className="text-lg font-bold font-mono tabular-nums text-[#D4AF37]">{formatRupiah(activityReport.surplus)}</span>
          </div>
        </div>
      )}

      {/* Posisi Keuangan */}
      {tab === 'balance' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="text-base font-bold text-[#10243A] pb-2 border-b border-slate-200">Aset (Harta Lembaga)</h2>
            <div className="flex justify-between text-sm"><span>Kas Tunai</span><span className="font-mono tabular-nums">{formatRupiah(balanceSheet.kasTunai)}</span></div>
            <div className="flex justify-between text-sm"><span>Rekening Bank</span><span className="font-mono tabular-nums">{formatRupiah(balanceSheet.bankSaldo)}</span></div>
            <div className="flex justify-between text-sm"><span>Akun Kas Lainnya</span><span className="font-mono tabular-nums">{formatRupiah(balanceSheet.lainnyaSaldo)}</span></div>
            <div className="flex justify-between text-sm"><span>Piutang Pendidikan Siswa</span><span className="font-mono tabular-nums">{formatRupiah(balanceSheet.piutangSiswa)}</span></div>
            <div className="flex justify-between text-sm font-bold pt-3 border-t border-slate-200 text-[#10243A]">
              <span>Total Aset</span>
              <span className="font-mono tabular-nums">{formatRupiah(balanceSheet.totalAset)}</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="text-base font-bold text-[#10243A] pb-2 border-b border-slate-200">Kewajiban & Ekuitas Bersih</h2>
            <div className="flex justify-between text-sm"><span>Utang Honor Pengajar (Belum Dibayar)</span><span className="font-mono tabular-nums">{formatRupiah(balanceSheet.kewajibanHonor)}</span></div>
            <div className="flex justify-between text-sm"><span>Utang Gaji Staf (Belum Dibayar)</span><span className="font-mono tabular-nums">{formatRupiah(balanceSheet.kewajibanGaji)}</span></div>
            <div className="flex justify-between text-sm font-semibold pt-2 border-t border-slate-100"><span>Total Kewajiban</span><span className="font-mono tabular-nums">{formatRupiah(balanceSheet.totalKewajiban)}</span></div>
            <div className="flex justify-between text-sm pt-2"><span>Ekuitas / Aset Bersih Lembaga</span><span className="font-mono tabular-nums font-semibold text-emerald-700">{formatRupiah(balanceSheet.ekuitasBersih)}</span></div>
            <div className="flex justify-between text-sm font-bold pt-3 border-t border-slate-200 text-[#10243A]">
              <span>Total Kewajiban + Ekuitas</span>
              <span className="font-mono tabular-nums">{formatRupiah(balanceSheet.totalKewajiban + balanceSheet.ekuitasBersih)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Add COA Modal */}
      <Modal open={coaModal} onClose={() => setCoaModal(false)} title="Tambah / Edit Chart of Accounts" maxWidth="max-w-lg">
        <form onSubmit={submitCoa} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div><label className={labelCls}>Kode Akun</label><input required value={cForm.kode} onChange={(e) => setCForm({ ...cForm, kode: e.target.value })} placeholder="5210" className={`${inputCls} font-mono`} /></div>
            <div><label className={labelCls}>Tipe Akun</label><select value={cForm.tipe} onChange={(e) => setCForm({ ...cForm, tipe: e.target.value as CoaType })} className={inputCls}><option value="aset">Aset</option><option value="kewajiban">Kewajiban</option><option value="ekuitas">Ekuitas</option><option value="pendapatan">Pendapatan</option><option value="beban">Beban</option></select></div>
          </div>
          <div><label className={labelCls}>Nama Akun</label><input required value={cForm.nama} onChange={(e) => setCForm({ ...cForm, nama: e.target.value })} className={inputCls} /></div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className={labelCls}>Saldo Normal</label><select value={cForm.saldoNormal} onChange={(e) => setCForm({ ...cForm, saldoNormal: e.target.value as NormalBalance })} className={inputCls}><option value="debit">Debit</option><option value="kredit">Kredit</option></select></div>
            <div><label className={labelCls}>Kategori</label><input value={cForm.kategori} onChange={(e) => setCForm({ ...cForm, kategori: e.target.value })} className={inputCls} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setCoaModal(false)} className={btnSecondary}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimary}>{saving ? 'Menyimpan...' : 'Simpan COA'}</button>
          </div>
        </form>
      </Modal>

      {/* Manual Journal Modal */}
      <Modal open={jModal} onClose={() => setJModal(false)} title="Input Jurnal Umum Manual" subtitle="Total Debit dan Total Kredit wajib seimbang." maxWidth="max-w-3xl">
        <form onSubmit={submitManualJournal} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div><label className={labelCls}>Tanggal</label><input type="date" required value={jTanggal} onChange={(e) => setJTanggal(e.target.value)} className={inputCls} /></div>
            <div className="sm:col-span-2"><label className={labelCls}>Keterangan</label><input required value={jKet} onChange={(e) => setJKet(e.target.value)} placeholder="Contoh: Setoran modal awal lembaga" className={inputCls} /></div>
          </div>
          <div className="space-y-2">
            {jLines.map((line, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={line.coaKode}
                  onChange={(e) => {
                    const c = data.coa.find((x) => x.kode === e.target.value);
                    const next = [...jLines];
                    next[i] = { ...line, coaKode: e.target.value, coaNama: c?.nama || e.target.value };
                    setJLines(next);
                  }}
                  className={`${inputCls} col-span-5 text-xs`}
                >
                  {data.coa.map((c) => <option key={c.kode} value={c.kode}>{c.kode} – {c.nama}</option>)}
                </select>
                <input
                  type="number"
                  min={0}
                  placeholder="Debit"
                  value={line.debit || ''}
                  onChange={(e) => {
                    const next = [...jLines];
                    next[i] = { ...line, debit: Number(e.target.value) || 0, kredit: 0 };
                    setJLines(next);
                  }}
                  className={`${inputCls} col-span-3 font-mono text-xs`}
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Kredit"
                  value={line.kredit || ''}
                  onChange={(e) => {
                    const next = [...jLines];
                    next[i] = { ...line, kredit: Number(e.target.value) || 0, debit: 0 };
                    setJLines(next);
                  }}
                  className={`${inputCls} col-span-3 font-mono text-xs`}
                />
                <button
                  type="button"
                  disabled={jLines.length <= 2}
                  onClick={() => setJLines(jLines.filter((_, idx) => idx !== i))}
                  className="col-span-1 p-2 text-slate-400 hover:text-red-700 disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setJLines([...jLines, { coaKode: data.coa[0]?.kode || '1101', coaNama: data.coa[0]?.nama || 'Kas Tunai', debit: 0, kredit: 0 }])}
              className="text-xs font-semibold text-[#10243A] hover:text-[#B08E22] cursor-pointer"
            >
              + Tambah Baris Akun
            </button>
          </div>
          <div className="flex justify-between items-center p-3 bg-[#F4F6F9] rounded-lg text-xs">
            <span>Total Debit: <strong className="font-mono">{formatRupiah(jDebitSum)}</strong></span>
            <span>Total Kredit: <strong className="font-mono">{formatRupiah(jKreditSum)}</strong></span>
            <span className={`font-bold ${jDebitSum > 0 && jDebitSum === jKreditSum ? 'text-emerald-700' : 'text-red-700'}`}>
              {jDebitSum > 0 && jDebitSum === jKreditSum ? 'Seimbang' : 'Belum Seimbang'}
            </span>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setJModal(false)} className={btnSecondary}>Batal</button>
            <button type="submit" disabled={saving || jDebitSum <= 0 || jDebitSum !== jKreditSum} className={btnPrimary}>
              {saving ? 'Menyimpan...' : 'Simpan Jurnal'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
