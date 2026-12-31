import React, { useMemo, useState } from 'react';
import { Ban, Plus, Printer, Search } from 'lucide-react';
import {
  AppDataState,
  PaymentType,
  StudentPayment,
  UserProfile,
  formatRupiah,
  formatTanggal,
  paymentTypeLabel,
  todayISO,
} from '../types';
import { PAYMENT_METHODS } from '../data/defaults';
import { Actor, saveStudentPayment, voidStudentPayment } from '../services/financeService';
import {
  EmptyState,
  Modal,
  PageHeader,
  StatusText,
  VoidModal,
  btnGold,
  btnPrimary,
  btnSecondary,
  inputCls,
  labelCls,
} from '../components/UiPrimitives';
import { ReceiptData } from '../components/ReceiptModal';

export function PaymentsPage({
  data,
  userProfile,
  actor,
  notify,
  onPrintReceipt,
}: {
  data: AppDataState;
  userProfile: UserProfile;
  actor: Actor;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
  onPrintReceipt: (r: ReceiptData) => void;
}) {
  const canWrite = userProfile.role === 'admin' || userProfile.role === 'bendahara';
  const [tab, setTab] = useState<'history' | 'tunggakan' | 'rekap'>('history');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<StudentPayment | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    studentId: '',
    jenisPembayaran: 'cicilan' as PaymentType,
    tanggal: todayISO(),
    nominal: '',
    metodePembayaran: PAYMENT_METHODS[0],
    akunId: '',
    keterangan: '',
    petugas: userProfile.displayName,
    buktiRef: '',
  });

  const activeAccounts = useMemo(() => data.cashAccounts.filter((a) => a.aktif), [data.cashAccounts]);

  const studentSummary = useMemo(() => {
    const paidMap = new Map<string, number>();
    for (const p of data.studentPayments) {
      if (p.status !== 'sah') continue;
      paidMap.set(p.studentId, (paidMap.get(p.studentId) || 0) + p.nominal);
    }
    return data.students.map((st) => {
      const terbayar = paidMap.get(st.id) || 0;
      const sisa = Math.max(0, st.totalBiaya - terbayar);
      const statusBayar = terbayar <= 0 ? 'Belum Bayar' : sisa <= 0 ? 'Lunas' : 'Cicilan';
      return { ...st, terbayar, sisa, statusBayar };
    });
  }, [data.students, data.studentPayments]);

  const rekapAngkatan = useMemo(() => {
    const map = new Map<string, { angkatan: string; jumlahSiswa: number; totalTagihan: number; totalBayar: number; sisa: number }>();
    for (const s of studentSummary) {
      const key = s.angkatan || 'Lainnya';
      const curr = map.get(key) || { angkatan: key, jumlahSiswa: 0, totalTagihan: 0, totalBayar: 0, sisa: 0 };
      curr.jumlahSiswa += 1;
      curr.totalTagihan += s.totalBiaya;
      curr.totalBayar += s.terbayar;
      curr.sisa += s.sisa;
      map.set(key, curr);
    }
    return Array.from(map.values()).sort((a, b) => b.angkatan.localeCompare(a.angkatan));
  }, [studentSummary]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...data.studentPayments]
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
      .filter((p) => {
        if (!q) return true;
        return (
          p.nomorKuitansi.toLowerCase().includes(q) ||
          p.studentNama.toLowerCase().includes(q) ||
          p.studentNis.toLowerCase().includes(q) ||
          p.program.toLowerCase().includes(q)
        );
      });
  }, [data.studentPayments, search]);

  const selectedStudent = studentSummary.find((s) => s.id === form.studentId);

  const openModal = (presetStudentId?: string) => {
    setForm({
      studentId: presetStudentId || data.students[0]?.id || '',
      jenisPembayaran: 'cicilan',
      tanggal: todayISO(),
      nominal: '',
      metodePembayaran: activeAccounts[0]?.jenis === 'bank' ? 'Transfer Bank' : 'Tunai',
      akunId: activeAccounts[0]?.id || '',
      keterangan: '',
      petugas: userProfile.displayName,
      buktiRef: '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const student = data.students.find((s) => s.id === form.studentId);
    const akun = activeAccounts.find((a) => a.id === form.akunId);
    if (!student) return notify('error', 'Pilih siswa terlebih dahulu.');
    if (!akun) return notify('error', 'Pilih akun penerima kas/bank.');
    setSaving(true);
    try {
      const saved = await saveStudentPayment(
        {
          student,
          jenisPembayaran: form.jenisPembayaran,
          tanggal: form.tanggal,
          nominal: Number(form.nominal),
          metodePembayaran: form.metodePembayaran,
          akun,
          keterangan: form.keterangan,
          petugas: form.petugas,
          buktiRef: form.buktiRef,
        },
        data.coa,
        actor
      );
      notify('success', `Kuitansi ${saved.nomorKuitansi} berhasil dicatat dan otomatis dijurnal ke Pemasukan.`);
      setModalOpen(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mencatat pembayaran.');
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = async (reason: string) => {
    if (!voidTarget) return;
    setSaving(true);
    try {
      await voidStudentPayment(voidTarget, reason, data.cashMutations, data.journals, actor);
      notify('success', `Kuitansi ${voidTarget.nomorKuitansi} dibatalkan dan jurnal koreksi dibuat.`);
      setVoidTarget(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal membatalkan pembayaran.');
    } finally {
      setSaving(false);
    }
  };

  const openReceipt = (p: StudentPayment) => {
    onPrintReceipt({
      judul: 'KUITANSI PEMBAYARAN SISWA',
      nomor: p.nomorKuitansi,
      tanggal: p.tanggal,
      pihakLabel: 'Telah Terima Dari',
      pihakNama: p.studentNama,
      pihakSub: `NIS: ${p.studentNis} · ${p.program} (Angkatan ${p.angkatan})`,
      kategori: paymentTypeLabel(p.jenisPembayaran),
      keterangan: p.keterangan || `${paymentTypeLabel(p.jenisPembayaran)} biaya pendidikan`,
      metode: p.metodePembayaran,
      akun: p.akunNama,
      nominal: p.nominal,
      petugas: p.petugas,
      status: p.status,
      alasanBatal: p.alasanBatal,
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pembayaran Pendidikan Siswa"
        subtitle="Setiap pembayaran otomatis masuk ke Pemasukan & Jurnal Umum satu kali (bebas pencatatan ganda)."
        actions={
          canWrite ? (
            <button onClick={() => openModal()} className={btnGold}>
              <Plus className="w-4 h-4" />
              Catat Pembayaran
            </button>
          ) : undefined
        }
      />

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {[
            { id: 'history', label: 'Histori Pembayaran' },
            { id: 'tunggakan', label: 'Tagihan & Tunggakan' },
            { id: 'rekap', label: 'Rekap per Angkatan' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tab === item.id ? 'bg-white text-[#10243A] shadow-sm' : 'text-slate-600 hover:text-[#10243A]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kuitansi, nama, atau NIS..."
            className={`${inputCls} pl-9`}
          />
        </div>
      </div>

      {tab === 'history' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredPayments.length === 0 ? (
            <EmptyState
              title="Belum ada histori pembayaran siswa"
              description="Catat uang pendaftaran, DP, cicilan, atau pelunasan untuk menerbitkan kuitansi resmi."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#10243A] text-white text-xs">
                  <tr>
                    <th className="text-left font-semibold px-4 py-3">Kuitansi</th>
                    <th className="text-left font-semibold px-4 py-3">Tanggal</th>
                    <th className="text-left font-semibold px-4 py-3">Siswa</th>
                    <th className="text-left font-semibold px-4 py-3">Jenis</th>
                    <th className="text-left font-semibold px-4 py-3">Akun Penerima</th>
                    <th className="text-right font-semibold px-4 py-3">Nominal</th>
                    <th className="text-left font-semibold px-4 py-3">Status</th>
                    <th className="text-right font-semibold px-4 py-3">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPayments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-medium text-[#10243A] whitespace-nowrap">{p.nomorKuitansi}</td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{formatTanggal(p.tanggal)}</td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-semibold text-[#10243A]">{p.studentNama}</div>
                        <div className="text-[11px] text-slate-500">{p.studentNis} · Angk. {p.angkatan}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">{paymentTypeLabel(p.jenisPembayaran)}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{p.akunNama}</div>
                        <div className="text-[11px] text-slate-400">{p.metodePembayaran}</div>
                      </td>
                      <td className={`px-4 py-3 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${p.status === 'dibatalkan' ? 'text-slate-400 line-through' : 'text-emerald-700'}`}>
                        {formatRupiah(p.nominal)}
                      </td>
                      <td className="px-4 py-3"><StatusText status={p.status} /></td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => openReceipt(p)}
                            className="p-1.5 text-slate-500 hover:text-[#10243A] hover:bg-slate-100 rounded-md cursor-pointer"
                            title="Cetak kuitansi"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {canWrite && p.status === 'sah' && (
                            <button
                              onClick={() => setVoidTarget(p)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                              title="Batalkan pembayaran"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'tunggakan' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {studentSummary.length === 0 ? (
            <EmptyState title="Belum ada data siswa" description="Tambahkan data siswa terlebih dahulu di menu Data Siswa." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#10243A] text-white text-xs">
                  <tr>
                    <th className="text-left font-semibold px-4 py-3">Siswa</th>
                    <th className="text-left font-semibold px-4 py-3">Program / Angkatan</th>
                    <th className="text-right font-semibold px-4 py-3">Total Biaya</th>
                    <th className="text-right font-semibold px-4 py-3">Total Dibayar</th>
                    <th className="text-right font-semibold px-4 py-3">Sisa Tagihan</th>
                    <th className="text-left font-semibold px-4 py-3">Status</th>
                    {canWrite && <th className="text-right font-semibold px-4 py-3">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {studentSummary
                    .filter((s) => !search.trim() || s.nama.toLowerCase().includes(search.toLowerCase()) || s.nis.toLowerCase().includes(search.toLowerCase()))
                    .map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="text-xs font-semibold text-[#10243A]">{s.nama}</div>
                          <div className="text-[11px] font-mono text-slate-400">{s.nis}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{s.program} · Angk. {s.angkatan}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">{formatRupiah(s.totalBiaya)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-emerald-700 font-medium">{formatRupiah(s.terbayar)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-red-700 font-semibold">{formatRupiah(s.sisa)}</td>
                        <td className="px-4 py-3"><StatusText status={s.statusBayar} /></td>
                        {canWrite && (
                          <td className="px-4 py-3 text-right">
                            {s.sisa > 0 ? (
                              <button
                                onClick={() => openModal(s.id)}
                                className="text-xs font-semibold text-[#10243A] hover:text-[#B08E22] cursor-pointer whitespace-nowrap"
                              >
                                Bayar
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">-</span>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'rekap' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {rekapAngkatan.length === 0 ? (
            <EmptyState title="Belum ada data rekap" description="Tambahkan data siswa untuk menampilkan rekapitulasi pembayaran per angkatan." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#10243A] text-white text-xs">
                  <tr>
                    <th className="text-left font-semibold px-4 py-3">Angkatan</th>
                    <th className="text-right font-semibold px-4 py-3">Jumlah Siswa</th>
                    <th className="text-right font-semibold px-4 py-3">Total Biaya</th>
                    <th className="text-right font-semibold px-4 py-3">Total Terbayar</th>
                    <th className="text-right font-semibold px-4 py-3">Total Piutang</th>
                    <th className="text-right font-semibold px-4 py-3">% Realisasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rekapAngkatan.map((r) => {
                    const pct = r.totalTagihan > 0 ? (r.totalBayar / r.totalTagihan) * 100 : 0;
                    return (
                      <tr key={r.angkatan} className="hover:bg-slate-50">
                        <td className="px-4 py-3 text-xs font-semibold text-[#10243A]">Angkatan {r.angkatan}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">{r.jumlahSiswa}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">{formatRupiah(r.totalTagihan)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-emerald-700 font-semibold">{formatRupiah(r.totalBayar)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-red-700 font-semibold">{formatRupiah(r.sisa)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-xs font-semibold text-[#10243A]">{pct.toFixed(1)}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Payment Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Catat Pembayaran Siswa"
        subtitle="Otomatis menghasilkan catatan Pemasukan, Mutasi Kas, dan Jurnal Debit/Kredit yang seimbang."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelCls}>Pilih Siswa</label>
              <select
                required
                value={form.studentId}
                onChange={(e) => setForm({ ...form, studentId: e.target.value })}
                className={inputCls}
              >
                <option value="">-- Pilih Siswa --</option>
                {studentSummary.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nis} – {s.nama} (Sisa: {formatRupiah(s.sisa)})
                  </option>
                ))}
              </select>
              {selectedStudent && (
                <div className="mt-2 p-3 bg-[#F4F6F9] rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span>Total Biaya: <strong className="font-mono">{formatRupiah(selectedStudent.totalBiaya)}</strong></span>
                  <span>Terbayar: <strong className="font-mono text-emerald-700">{formatRupiah(selectedStudent.terbayar)}</strong></span>
                  <span>Sisa Tagihan: <strong className="font-mono text-red-700">{formatRupiah(selectedStudent.sisa)}</strong></span>
                </div>
              )}
            </div>
            <div>
              <label className={labelCls}>Jenis Pembayaran</label>
              <select
                value={form.jenisPembayaran}
                onChange={(e) => setForm({ ...form, jenisPembayaran: e.target.value as PaymentType })}
                className={inputCls}
              >
                <option value="pendaftaran">Uang Pendaftaran</option>
                <option value="dp">DP (Uang Muka)</option>
                <option value="cicilan">Cicilan</option>
                <option value="pelunasan">Pelunasan</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Tanggal Pembayaran</label>
              <input
                type="date"
                required
                value={form.tanggal}
                onChange={(e) => setForm({ ...form, tanggal: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Nominal Pembayaran (IDR)</label>
              <input
                type="number"
                min={1}
                required
                value={form.nominal}
                onChange={(e) => setForm({ ...form, nominal: e.target.value })}
                placeholder="Contoh: 2500000"
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className={labelCls}>Metode Pembayaran</label>
              <select
                value={form.metodePembayaran}
                onChange={(e) => setForm({ ...form, metodePembayaran: e.target.value })}
                className={inputCls}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Akun Penerima</label>
              <select
                required
                value={form.akunId}
                onChange={(e) => setForm({ ...form, akunId: e.target.value })}
                className={inputCls}
              >
                <option value="">-- Pilih Akun Kas / Bank --</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.nama} ({a.kode})</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Petugas Penerima</label>
              <input
                type="text"
                value={form.petugas}
                onChange={(e) => setForm({ ...form, petugas: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Keterangan</label>
              <input
                type="text"
                value={form.keterangan}
                onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
                placeholder="Contoh: Cicilan ke-2 biaya pendidikan"
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Tautan Bukti Transfer / Referensi (Opsional)</label>
              <input
                type="text"
                value={form.buktiRef}
                onChange={(e) => setForm({ ...form, buktiRef: e.target.value })}
                placeholder="https://... atau nomor referensi transfer bank"
                className={inputCls}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>Batal</button>
            <button type="submit" disabled={saving || activeAccounts.length === 0} className={btnPrimary}>
              {saving ? 'Memproses...' : 'Simpan & Terbitkan Kuitansi'}
            </button>
          </div>
        </form>
      </Modal>

      <VoidModal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        onConfirm={handleVoid}
        txLabel={`${voidTarget?.nomorKuitansi || ''} (${voidTarget?.studentNama || ''})`}
        loading={saving}
      />
    </div>
  );
}
