import React, { useMemo, useState } from 'react';
import { Ban, Pencil, Plus, Printer, Search } from 'lucide-react';
import {
  AppDataState,
  Expense,
  UserProfile,
  formatRupiah,
  formatTanggal,
  todayISO,
} from '../types';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '../data/defaults';
import { Actor, saveExpense, updateExpenseMetadata, voidExpense } from '../services/financeService';
import {
  EmptyState,
  Modal,
  PageHeader,
  StatusText,
  VoidModal,
  btnPrimary,
  btnSecondary,
  inputCls,
  labelCls,
} from '../components/UiPrimitives';
import { ReceiptData } from '../components/ReceiptModal';

export function ExpensesPage({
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
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [voidTarget, setVoidTarget] = useState<Expense | null>(null);
  const [saving, setSaving] = useState(false);

  const activeAccounts = useMemo(() => data.cashAccounts.filter((a) => a.aktif), [data.cashAccounts]);

  const [form, setForm] = useState({
    tanggal: todayISO(),
    kategori: EXPENSE_CATEGORIES[2].label,
    keterangan: '',
    nominal: '',
    metodePembayaran: PAYMENT_METHODS[0],
    akunId: '',
    penerima: '',
    petugas: userProfile.displayName,
    buktiRef: '',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...data.expenses]
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
      .filter((e) => {
        if (filterCat && e.kategori !== filterCat) return false;
        if (dateFrom && e.tanggal < dateFrom) return false;
        if (dateTo && e.tanggal > dateTo) return false;
        if (!q) return true;
        return (
          e.nomorTransaksi.toLowerCase().includes(q) ||
          e.penerima.toLowerCase().includes(q) ||
          e.keterangan.toLowerCase().includes(q) ||
          e.kategori.toLowerCase().includes(q)
        );
      });
  }, [data.expenses, search, filterCat, dateFrom, dateTo]);

  const totalSah = filtered.filter((e) => e.status === 'sah').reduce((s, e) => s + e.nominal, 0);

  const openAdd = () => {
    setEditing(null);
    setForm({
      tanggal: todayISO(),
      kategori: EXPENSE_CATEGORIES[2].label,
      keterangan: '',
      nominal: '',
      metodePembayaran: PAYMENT_METHODS[0],
      akunId: activeAccounts[0]?.id || '',
      penerima: '',
      petugas: userProfile.displayName,
      buktiRef: '',
    });
    setModalOpen(true);
  };

  const openEdit = (exp: Expense) => {
    setEditing(exp);
    setForm({
      tanggal: exp.tanggal,
      kategori: exp.kategori,
      keterangan: exp.keterangan,
      nominal: String(exp.nominal),
      metodePembayaran: exp.metodePembayaran,
      akunId: exp.akunId,
      penerima: exp.penerima,
      petugas: exp.petugas,
      buktiRef: exp.buktiRef,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await updateExpenseMetadata(editing, form, actor);
        notify('success', `Detail pengeluaran ${editing.nomorTransaksi} berhasil diperbarui.`);
      } else {
        const akun = activeAccounts.find((a) => a.id === form.akunId);
        if (!akun) throw new Error('Pilih akun sumber dana kas/bank.');
        await saveExpense(
          {
            tanggal: form.tanggal,
            kategori: form.kategori,
            keterangan: form.keterangan,
            nominal: Number(form.nominal),
            metodePembayaran: form.metodePembayaran,
            akun,
            penerima: form.penerima,
            petugas: form.petugas,
            buktiRef: form.buktiRef,
          },
          data.coa,
          actor
        );
        notify('success', 'Pengeluaran berhasil dicatat dan dijurnal otomatis.');
      }
      setModalOpen(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan pengeluaran.');
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = async (reason: string) => {
    if (!voidTarget) return;
    setSaving(true);
    try {
      await voidExpense(voidTarget, reason, data.cashMutations, data.journals, actor);
      notify('success', `Pengeluaran ${voidTarget.nomorTransaksi} dibatalkan dan jurnal koreksi dibuat.`);
      setVoidTarget(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal membatalkan pengeluaran.');
    } finally {
      setSaving(false);
    }
  };

  const openReceipt = (exp: Expense) => {
    onPrintReceipt({
      judul: 'BUKTI PENGELUARAN KAS',
      nomor: exp.nomorTransaksi,
      tanggal: exp.tanggal,
      pihakLabel: 'Dibayarkan Kepada',
      pihakNama: exp.penerima || '-',
      kategori: exp.kategori,
      keterangan: exp.keterangan || exp.kategori,
      metode: exp.metodePembayaran,
      akun: exp.akunNama,
      nominal: exp.nominal,
      petugas: exp.petugas,
      status: exp.status,
      alasanBatal: exp.alasanBatal,
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pengeluaran Lembaga"
        subtitle={`Total pengeluaran sah terfilter: ${formatRupiah(totalSah)}`}
        actions={
          canWrite ? (
            <button onClick={openAdd} className={btnPrimary}>
              <Plus className="w-4 h-4" />
              Tambah Pengeluaran
            </button>
          ) : undefined
        }
      />

      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor transaksi, penerima, atau keterangan..."
            className={`${inputCls} pl-9`}
          />
        </div>
        <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} className={inputCls}>
          <option value="">Semua Kategori</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c.label} value={c.label}>{c.label}</option>
          ))}
        </select>
        <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className={inputCls} />
        <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={inputCls} />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            title="Belum ada transaksi pengeluaran"
            description="Catat pengeluaran operasional di sini. Honor pengajar dan gaji staf yang dibayar otomatis tampil di sini tanpa duplikasi."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#10243A] text-white text-xs">
                <tr>
                  <th className="text-left font-semibold px-4 py-3">No. Transaksi</th>
                  <th className="text-left font-semibold px-4 py-3">Tanggal</th>
                  <th className="text-left font-semibold px-4 py-3">Kategori & Keterangan</th>
                  <th className="text-left font-semibold px-4 py-3">Penerima & Akun</th>
                  <th className="text-right font-semibold px-4 py-3">Nominal</th>
                  <th className="text-left font-semibold px-4 py-3">Status</th>
                  <th className="text-right font-semibold px-4 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-mono text-xs font-medium text-[#10243A]">{exp.nomorTransaksi}</div>
                      <div className="text-[11px] text-slate-400">
                        {exp.sumberModul === 'honor_pengajar'
                          ? 'Otomatis · Honor'
                          : exp.sumberModul === 'gaji_staf'
                          ? 'Otomatis · Gaji'
                          : 'Input Manual'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{formatTanggal(exp.tanggal)}</td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-semibold text-[#10243A]">{exp.kategori}</div>
                      <div className="text-[11px] text-slate-500 max-w-[260px] truncate">{exp.keterangan}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div className="font-medium text-[#10243A]">{exp.penerima || '-'}</div>
                      <div className="text-[11px] text-slate-400">{exp.akunNama} · {exp.metodePembayaran}</div>
                    </td>
                    <td className={`px-4 py-3 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${exp.status === 'dibatalkan' ? 'text-slate-400 line-through' : 'text-red-700'}`}>
                      {formatRupiah(exp.nominal)}
                    </td>
                    <td className="px-4 py-3"><StatusText status={exp.status} /></td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openReceipt(exp)}
                          className="p-1.5 text-slate-500 hover:text-[#10243A] hover:bg-slate-100 rounded-md cursor-pointer"
                          title="Cetak bukti pengeluaran"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {canWrite && exp.status === 'sah' && exp.sumberModul === 'manual' && (
                          <>
                            <button
                              onClick={() => openEdit(exp)}
                              className="p-1.5 text-slate-500 hover:text-[#10243A] hover:bg-slate-100 rounded-md cursor-pointer"
                              title="Edit keterangan"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setVoidTarget(exp)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                              title="Batalkan transaksi"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          </>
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Keterangan Pengeluaran' : 'Tambah Pengeluaran'}
        subtitle={
          editing
            ? 'Koreksi nominal dilakukan melalui pembatalan & jurnal koreksi.'
            : 'Untuk honor pengajar dan gaji staf, gunakan modul Honor & Gaji agar terintegrasi.'
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Tanggal Transaksi</label>
              <input type="date" required value={form.tanggal} onChange={(e) => setForm({ ...form, tanggal: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Kategori Pengeluaran</label>
              <select disabled={Boolean(editing)} value={form.kategori} onChange={(e) => setForm({ ...form, kategori: e.target.value })} className={inputCls}>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.label} value={c.label}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Nama Penerima</label>
              <input type="text" required value={form.penerima} onChange={(e) => setForm({ ...form, penerima: e.target.value })} placeholder="Contoh: PLN / Toko ATK" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Nominal (IDR)</label>
              <input type="number" min={1} required disabled={Boolean(editing)} value={form.nominal} onChange={(e) => setForm({ ...form, nominal: e.target.value })} className={`${inputCls} font-mono`} />
            </div>
            <div>
              <label className={labelCls}>Metode Pembayaran</label>
              <select value={form.metodePembayaran} onChange={(e) => setForm({ ...form, metodePembayaran: e.target.value })} className={inputCls}>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Akun Sumber Dana</label>
              <select disabled={Boolean(editing)} required value={form.akunId} onChange={(e) => setForm({ ...form, akunId: e.target.value })} className={inputCls}>
                <option value="">-- Pilih Akun Kas / Bank --</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.nama} (Saldo: {formatRupiah(a.saldoBerjalan)})</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Nama Petugas</label>
              <input type="text" value={form.petugas} onChange={(e) => setForm({ ...form, petugas: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Bukti Pembayaran (URL / Referensi)</label>
              <input type="text" value={form.buktiRef} onChange={(e) => setForm({ ...form, buktiRef: e.target.value })} placeholder="Opsional" className={inputCls} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Keterangan</label>
              <textarea rows={2} value={form.keterangan} onChange={(e) => setForm({ ...form, keterangan: e.target.value })} className={inputCls} />
            </div>
          </div>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving ? 'Menyimpan...' : 'Simpan Pengeluaran'}
            </button>
          </div>
        </form>
      </Modal>

      <VoidModal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        onConfirm={handleVoid}
        txLabel={voidTarget?.nomorTransaksi || ''}
        loading={saving}
      />
    </div>
  );
}
