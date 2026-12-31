import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Pencil, Plus } from 'lucide-react';
import {
  AppDataState,
  CashAccount,
  CashAccountType,
  UserProfile,
  formatRupiah,
  formatTanggal,
  todayISO,
} from '../types';
import { Actor, saveCashAccount, saveCashTransfer } from '../services/financeService';
import {
  EmptyState,
  Modal,
  PageHeader,
  StatCard,
  StatusText,
  btnGold,
  btnPrimary,
  btnSecondary,
  inputCls,
  labelCls,
} from '../components/UiPrimitives';

export function CashBankPage({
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
  const canWrite = userProfile.role === 'admin' || userProfile.role === 'bendahara';
  const [accountModal, setAccountModal] = useState(false);
  const [editing, setEditing] = useState<CashAccount | null>(null);
  const [transferModal, setTransferModal] = useState(false);
  const [filterAkun, setFilterAkun] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    kode: '',
    nama: '',
    jenis: 'bank' as CashAccountType,
    bankNama: '',
    nomorRekening: '',
    saldoAwal: '0',
    coaKode: '1102',
    aktif: true,
  });

  const [trfForm, setTrfForm] = useState({
    tanggal: todayISO(),
    dariAkunId: '',
    keAkunId: '',
    nominal: '',
    keterangan: '',
  });

  const totalSaldo = data.cashAccounts.filter((a) => a.aktif).reduce((s, a) => s + a.saldoBerjalan, 0);
  const totalKas = data.cashAccounts.filter((a) => a.aktif && a.jenis === 'kas').reduce((s, a) => s + a.saldoBerjalan, 0);
  const totalBank = data.cashAccounts.filter((a) => a.aktif && a.jenis === 'bank').reduce((s, a) => s + a.saldoBerjalan, 0);

  const sortedMutations = useMemo(() => {
    return [...data.cashMutations]
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
      .filter((m) => {
        if (!filterAkun) return true;
        return m.dariAkunId === filterAkun || m.keAkunId === filterAkun;
      });
  }, [data.cashMutations, filterAkun]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      kode: `AKUN-${String(data.cashAccounts.length + 1).padStart(2, '0')}`,
      nama: '',
      jenis: 'bank',
      bankNama: '',
      nomorRekening: '',
      saldoAwal: '0',
      coaKode: '1102',
      aktif: true,
    });
    setAccountModal(true);
  };

  const openEdit = (a: CashAccount) => {
    setEditing(a);
    setForm({
      kode: a.kode,
      nama: a.nama,
      jenis: a.jenis,
      bankNama: a.bankNama,
      nomorRekening: a.nomorRekening,
      saldoAwal: String(a.saldoAwal),
      coaKode: a.coaKode,
      aktif: a.aktif,
    });
    setAccountModal(true);
  };

  const submitAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveCashAccount({ ...form, saldoAwal: Number(form.saldoAwal) || 0 }, actor, editing || undefined);
      notify('success', editing ? 'Akun kas/bank diperbarui.' : 'Akun kas/bank baru ditambahkan.');
      setAccountModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan akun.');
    } finally {
      setSaving(false);
    }
  };

  const submitTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const dari = data.cashAccounts.find((a) => a.id === trfForm.dariAkunId);
    const ke = data.cashAccounts.find((a) => a.id === trfForm.keAkunId);
    if (!dari || !ke) return notify('error', 'Pilih akun asal dan tujuan.');
    setSaving(true);
    try {
      await saveCashTransfer(
        { tanggal: trfForm.tanggal, dariAkun: dari, keAkun: ke, nominal: Number(trfForm.nominal), keterangan: trfForm.keterangan },
        data.coa,
        actor
      );
      notify('success', 'Transfer antar rekening berhasil dicatat (tidak memengaruhi pendapatan/pengeluaran).');
      setTransferModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memproses transfer.');
    } finally {
      setSaving(false);
    }
  };

  const assetCoas = data.coa.filter((c) => c.tipe === 'aset');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kas & Bank"
        subtitle="Rumus: Saldo Akhir = Saldo Awal + Total Pemasukan − Total Pengeluaran (± Transfer Antar Rekening)."
        actions={
          canWrite ? (
            <>
              <button
                onClick={() => {
                  const active = data.cashAccounts.filter((a) => a.aktif);
                  setTrfForm({
                    tanggal: todayISO(),
                    dariAkunId: active[0]?.id || '',
                    keAkunId: active[1]?.id || active[0]?.id || '',
                    nominal: '',
                    keterangan: '',
                  });
                  setTransferModal(true);
                }}
                className={btnGold}
                disabled={data.cashAccounts.filter((a) => a.aktif).length < 2}
              >
                <ArrowLeftRight className="w-4 h-4" />
                Transfer Antar Rekening
              </button>
              <button onClick={openAdd} className={btnPrimary}>
                <Plus className="w-4 h-4" />
                Tambah Akun
              </button>
            </>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Saldo Seluruh Akun" value={formatRupiah(totalSaldo)} tone="navy" />
        <StatCard label="Total Saldo Kas Tunai" value={formatRupiah(totalKas)} />
        <StatCard label="Total Saldo Rekening Bank" value={formatRupiah(totalBank)} />
      </div>

      {/* Accounts Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#10243A]">Daftar Akun Kas & Bank</h2>
        </div>
        {data.cashAccounts.length === 0 ? (
          <EmptyState title="Belum ada akun kas atau bank" description="Tambahkan akun Kas Tunai atau Rekening Bank untuk mulai mencatat transaksi." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F4F6F9] text-xs text-slate-600">
                <tr>
                  <th className="text-left font-semibold px-4 py-3">Kode</th>
                  <th className="text-left font-semibold px-4 py-3">Nama Akun</th>
                  <th className="text-left font-semibold px-4 py-3">Jenis / Bank</th>
                  <th className="text-left font-semibold px-4 py-3">Kode COA</th>
                  <th className="text-right font-semibold px-4 py-3">Saldo Awal</th>
                  <th className="text-right font-semibold px-4 py-3">Saldo Berjalan</th>
                  <th className="text-left font-semibold px-4 py-3">Status</th>
                  {canWrite && <th className="text-right font-semibold px-4 py-3">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.cashAccounts.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{a.kode}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-[#10243A]">{a.nama}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 capitalize">
                      {a.jenis} {a.bankNama ? `· ${a.bankNama}` : ''} {a.nomorRekening ? `(${a.nomorRekening})` : ''}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{a.coaKode}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-slate-600">{formatRupiah(a.saldoAwal)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-xs font-bold text-[#10243A]">{formatRupiah(a.saldoBerjalan)}</td>
                    <td className="px-4 py-3"><StatusText status={a.aktif ? 'Aktif' : 'Nonaktif'} /></td>
                    {canWrite && (
                      <td className="px-4 py-3 text-right">
                        <button onClick={() => openEdit(a)} className="p-1.5 text-slate-500 hover:text-[#10243A] hover:bg-slate-100 rounded-md cursor-pointer" title="Edit akun">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Mutation Ledger */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#10243A]">Riwayat Mutasi Kas & Bank</h2>
          <select value={filterAkun} onChange={(e) => setFilterAkun(e.target.value)} className={`${inputCls} sm:w-64`}>
            <option value="">Semua Akun</option>
            {data.cashAccounts.map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}
          </select>
        </div>
        {sortedMutations.length === 0 ? (
          <EmptyState title="Belum ada mutasi kas" description="Seluruh arus masuk, keluar, dan transfer antar rekening akan tercatat secara kronologis di sini." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#10243A] text-white text-xs">
                <tr>
                  <th className="text-left font-semibold px-4 py-3">Tanggal</th>
                  <th className="text-left font-semibold px-4 py-3">No. Transaksi</th>
                  <th className="text-left font-semibold px-4 py-3">Tipe</th>
                  <th className="text-left font-semibold px-4 py-3">Akun Asal / Tujuan</th>
                  <th className="text-left font-semibold px-4 py-3">Keterangan</th>
                  <th className="text-right font-semibold px-4 py-3">Nominal</th>
                  <th className="text-left font-semibold px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedMutations.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{formatTanggal(m.tanggal)}</td>
                    <td className="px-4 py-3 font-mono text-xs">{m.nomorTransaksi}</td>
                    <td className="px-4 py-3 text-xs font-semibold capitalize text-[#10243A]">{m.tipe}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {m.tipe === 'transfer' ? `${m.dariAkunNama} → ${m.keAkunNama}` : m.tipe === 'masuk' ? m.keAkunNama : m.dariAkunNama}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 max-w-[260px] truncate">{m.keterangan}</td>
                    <td className={`px-4 py-3 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${m.status === 'dibatalkan' ? 'line-through text-slate-400' : m.tipe === 'masuk' ? 'text-emerald-700' : m.tipe === 'keluar' ? 'text-red-700' : 'text-[#10243A]'}`}>
                      {formatRupiah(m.nominal)}
                    </td>
                    <td className="px-4 py-3"><StatusText status={m.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Account Modal */}
      <Modal open={accountModal} onClose={() => setAccountModal(false)} title={editing ? 'Edit Akun Kas / Bank' : 'Tambah Akun Kas / Bank'}>
        <form onSubmit={submitAccount} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className={labelCls}>Kode Akun</label><input required value={form.kode} onChange={(e) => setForm({ ...form, kode: e.target.value })} className={`${inputCls} font-mono`} /></div>
            <div><label className={labelCls}>Jenis Akun</label><select value={form.jenis} onChange={(e) => setForm({ ...form, jenis: e.target.value as CashAccountType })} className={inputCls}><option value="kas">Kas Tunai</option><option value="bank">Rekening Bank</option><option value="lainnya">Lainnya</option></select></div>
            <div className="sm:col-span-2"><label className={labelCls}>Nama Akun</label><input required value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} placeholder="Contoh: Bank BCA Operasional" className={inputCls} /></div>
            <div><label className={labelCls}>Nama Bank (Opsional)</label><input value={form.bankNama} onChange={(e) => setForm({ ...form, bankNama: e.target.value })} className={inputCls} /></div>
            <div><label className={labelCls}>Nomor Rekening (Opsional)</label><input value={form.nomorRekening} onChange={(e) => setForm({ ...form, nomorRekening: e.target.value })} className={`${inputCls} font-mono`} /></div>
            <div><label className={labelCls}>Saldo Awal (IDR)</label><input type="number" required value={form.saldoAwal} onChange={(e) => setForm({ ...form, saldoAwal: e.target.value })} className={`${inputCls} font-mono`} /></div>
            <div><label className={labelCls}>Terhubung ke COA</label><select value={form.coaKode} onChange={(e) => setForm({ ...form, coaKode: e.target.value })} className={inputCls}>{(assetCoas.length > 0 ? assetCoas : [{ kode: '1101', nama: 'Kas Tunai' }, { kode: '1102', nama: 'Bank Operasional' }, { kode: '1103', nama: 'Bank Cadangan' }]).map((c) => <option key={c.kode} value={c.kode}>{c.kode} – {c.nama}</option>)}</select></div>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-[#10243A]"><input type="checkbox" checked={form.aktif} onChange={(e) => setForm({ ...form, aktif: e.target.checked })} />Akun Aktif</label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setAccountModal(false)} className={btnSecondary}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimary}>{saving ? 'Menyimpan...' : 'Simpan Akun'}</button>
          </div>
        </form>
      </Modal>

      {/* Transfer Modal */}
      <Modal open={transferModal} onClose={() => setTransferModal(false)} title="Transfer Antar Rekening" subtitle="Tidak dihitung sebagai pemasukan maupun pengeluaran lembaga.">
        <form onSubmit={submitTransfer} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className={labelCls}>Tanggal Transfer</label><input type="date" required value={trfForm.tanggal} onChange={(e) => setTrfForm({ ...trfForm, tanggal: e.target.value })} className={inputCls} /></div>
            <div><label className={labelCls}>Nominal Transfer (IDR)</label><input type="number" min={1} required value={trfForm.nominal} onChange={(e) => setTrfForm({ ...trfForm, nominal: e.target.value })} className={`${inputCls} font-mono`} /></div>
            <div><label className={labelCls}>Dari Akun</label><select required value={trfForm.dariAkunId} onChange={(e) => setTrfForm({ ...trfForm, dariAkunId: e.target.value })} className={inputCls}>{data.cashAccounts.filter((a) => a.aktif).map((a) => <option key={a.id} value={a.id}>{a.nama} ({formatRupiah(a.saldoBerjalan)})</option>)}</select></div>
            <div><label className={labelCls}>Ke Akun</label><select required value={trfForm.keAkunId} onChange={(e) => setTrfForm({ ...trfForm, keAkunId: e.target.value })} className={inputCls}>{data.cashAccounts.filter((a) => a.aktif).map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}</select></div>
            <div className="sm:col-span-2"><label className={labelCls}>Keterangan</label><input value={trfForm.keterangan} onChange={(e) => setTrfForm({ ...trfForm, keterangan: e.target.value })} placeholder="Contoh: Tarik tunai untuk operasional kas kecil" className={inputCls} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setTransferModal(false)} className={btnSecondary}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimary}>{saving ? 'Memproses...' : 'Simpan Transfer'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
