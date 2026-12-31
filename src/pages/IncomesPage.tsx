import React, { useMemo, useState } from 'react';
import { Ban, Pencil, Plus, Printer, Search } from 'lucide-react';
import {
  AppDataState,
  Income,
  UserProfile,
  formatRupiah,
  formatTanggal,
  todayISO,
} from '../types';
import { INCOME_CATEGORIES, PAYMENT_METHODS } from '../data/defaults';
import { Actor, saveIncome, updateIncomeMetadata, voidIncome } from '../services/financeService';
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

export function IncomesPage({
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
  const [editing, setEditing] = useState<Income | null>(null);
  const [voidTarget, setVoidTarget] = useState<Income | null>(null);
  const [saving, setSaving] = useState(false);

  const activeAccounts = useMemo(() => data.cashAccounts.filter((a) => a.aktif), [data.cashAccounts]);

  const [form, setForm] = useState({
    tanggal: todayISO(),
    kategori: INCOME_CATEGORIES[3].label,
    sumber: '',
    keterangan: '',
    nominal: '',
    metodePembayaran: PAYMENT_METHODS[1],
    akunId: '',
    petugas: userProfile.displayName,
    buktiRef: '',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...data.incomes]
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
      .filter((i) => {
        if (filterCat && i.kategori !== filterCat) return false;
        if (dateFrom && i.tanggal < dateFrom) return false;
        if (dateTo && i.tanggal > dateTo) return false;
        if (!q) return true;
        return (
          i.nomorTransaksi.toLowerCase().includes(q) ||
          i.sumber.toLowerCase().includes(q) ||
          i.keterangan.toLowerCase().includes(q) ||
          i.kategori.toLowerCase().includes(q)
        );
      });
  }, [data.incomes, search, filterCat, dateFrom, dateTo]);

  const totalSah = filtered.filter((i) => i.status === 'sah').reduce((s, i) => s + i.nominal, 0);

  const openAdd = () => {
    setEditing(null);
    setForm({
      tanggal: todayISO(),
      kategori: INCOME_CATEGORIES[3].label,
      sumber: '',
      keterangan: '',
      nominal: '',
      metodePembayaran: PAYMENT_METHODS[1],
      akunId: activeAccounts[0]?.id || '',
      petugas: userProfile.displayName,
      buktiRef: '',
    });
    setModalOpen(true);
  };

  const openEdit = (inc: Income) => {
    setEditing(inc);
    setForm({
      tanggal: inc.tanggal,
      kategori: inc.kategori,
      sumber: inc.sumber,
      keterangan: inc.keterangan,
      nominal: String(inc.nominal),
      metodePembayaran: inc.metodePembayaran,
      akunId: inc.akunId,
      petugas: inc.petugas,
      buktiRef: inc.buktiRef,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await updateIncomeMetadata(editing, form, actor);
        notify('success', `Detail pemasukan ${editing.nomorTransaksi} berhasil diperbarui.`);
      } else {
        const akun = activeAccounts.find((a) => a.id === form.akunId);
        if (!akun) throw new Error('Pilih akun penerima kas/bank.');
        await saveIncome(
          {
            tanggal: form.tanggal,
            kategori: form.kategori,
            sumber: form.sumber,
            keterangan: form.keterangan,
            nominal: Number(form.nominal),
            metodePembayaran: form.metodePembayaran,
            akun,
            petugas: form.petugas,
            buktiRef: form.buktiRef,
          },
          data.coa,
          actor
        );
        notify('success', 'Pemasukan berhasil dicatat dan dijurnal secara otomatis.');
      }
      setModalOpen(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan pemasukan.');
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = async (reason: string) => {
    if (!voidTarget) return;
    setSaving(true);
    try {
      await voidIncome(voidTarget, reason, data.cashMutations, data.journals, actor);
      notify('success', `Pemasukan ${voidTarget.nomorTransaksi} dibatalkan dan jurnal koreksi dibuat.`);
      setVoidTarget(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal membatalkan pemasukan.');
    } finally {
      setSaving(false);
    }
  };

  const openReceipt = (i: Income) => {
    onPrintReceipt({
      judul: 'BUKTI PENERIMAAN KAS',
      nomor: i.nomorTransaksi,
      tanggal: i.tanggal,
      pihakLabel: 'Diterima Dari',
      pihakNama: i.sumber || '-',
      kategori: i.kategori,
      keterangan: i.keterangan || i.kategori,
      metode: i.metodePembayaran,
      akun: i.akunNama,
      nominal: i.nominal,
      petugas: i.petugas,
      status: i.status,
      alasanBatal: i.alasanBatal,
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pemasukan Lembaga"
        subtitle={`Total pemasukan sah terfilter: ${formatRupiah(totalSah)}`}
        actions={
          canWrite ? (
            <button onClick={openAdd} className={btnPrimary}>
              <Plus className="w-4 h-4" />
              Tambah Pemasukan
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
            placeholder="Cari nomor transaksi, sumber, atau keterangan..."
            className={`${inputCls} pl-9`}
          />
        </div>
        <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} className={inputCls}>
          <option value="">Semua Kategori</option>
          {INCOME_CATEGORIES.map((c) => (
            <option key={c.label} value={c.label}>{c.label}</option>
          ))}
        </select>
        <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className={inputCls} />
        <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={inputCls} />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            title="Belum ada transaksi pemasukan"
            description="Tambahkan pemasukan non-siswa di sini. Pembayaran pendidikan siswa otomatis tampil di tabel ini agar tidak terhitung dua kali."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#10243A] text-white text-xs">
                <tr>
                  <th className="text-left font-semibold px-4 py-3">No. Transaksi</th>
                  <th className="text-left font-semibold px-4 py-3">Tanggal</th>
                  <th className="text-left font-semibold px-4 py-3">Kategori & Sumber</th>
                  <th className="text-left font-semibold px-4 py-3">Akun Penerima</th>
                  <th className="text-right font-semibold px-4 py-3">Nominal</th>
                  <th className="text-left font-semibold px-4 py-3">Status</th>
                  <th className="text-right font-semibold px-4 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((inc) => (
                  <tr key={inc.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-mono text-xs font-medium text-[#10243A]">{inc.nomorTransaksi}</div>
                      <div className="text-[11px] text-slate-400">
                        {inc.sumberModul === 'pembayaran_siswa' ? 'Otomatis · Siswa' : 'Input Manual'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{formatTanggal(inc.tanggal)}</td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-semibold text-[#10243A]">{inc.kategori}</div>
                      <div className="text-[11px] text-slate-500 max-w-[260px] truncate">{inc.sumber} · {inc.keterangan}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{inc.akunNama}</div>
                      <div className="text-[11px] text-slate-400">{inc.metodePembayaran}</div>
                    </td>
                    <td className={`px-4 py-3 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${inc.status === 'dibatalkan' ? 'text-slate-400 line-through' : 'text-emerald-700'}`}>
                      {formatRupiah(inc.nominal)}
                    </td>
                    <td className="px-4 py-3"><StatusText status={inc.status} /></td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openReceipt(inc)}
                          className="p-1.5 text-slate-500 hover:text-[#10243A] hover:bg-slate-100 rounded-md cursor-pointer"
                          title="Cetak bukti penerimaan"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {canWrite && inc.status === 'sah' && inc.sumberModul === 'manual' && (
                          <>
                            <button
                              onClick={() => openEdit(inc)}
                              className="p-1.5 text-slate-500 hover:text-[#10243A] hover:bg-slate-100 rounded-md cursor-pointer"
                              title="Edit keterangan"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setVoidTarget(inc)}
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
        title={editing ? 'Edit Keterangan Pemasukan' : 'Tambah Pemasukan Manual'}
        subtitle={
          editing
            ? 'Untuk koreksi nominal atau akun, batalkan transaksi dan buat entri baru agar jurnal tetap valid.'
            : 'Untuk pembayaran siswa, gunakan menu Pembayaran Siswa agar tidak terhitung ganda.'
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Tanggal Transaksi</label>
              <input type="date" required value={form.tanggal} onChange={(e) => setForm({ ...form, tanggal: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Kategori Pemasukan</label>
              <select
                disabled={Boolean(editing)}
                value={form.kategori}
                onChange={(e) => setForm({ ...form, kategori: e.target.value })}
                className={inputCls}
              >
                {INCOME_CATEGORIES.map((c) => (
                  <option key={c.label} value={c.label}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Sumber Pemasukan</label>
              <input type="text" required value={form.sumber} onChange={(e) => setForm({ ...form, sumber: e.target.value })} placeholder="Contoh: Hotel Grand Mulia" className={inputCls} />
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
              <label className={labelCls}>Akun Penerima</label>
              <select disabled={Boolean(editing)} required value={form.akunId} onChange={(e) => setForm({ ...form, akunId: e.target.value })} className={inputCls}>
                <option value="">-- Pilih Akun Kas / Bank --</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.nama}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Nama Petugas</label>
              <input type="text" value={form.petugas} onChange={(e) => setForm({ ...form, petugas: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Bukti Transaksi (URL / Referensi)</label>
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
              {saving ? 'Menyimpan...' : 'Simpan Pemasukan'}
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
