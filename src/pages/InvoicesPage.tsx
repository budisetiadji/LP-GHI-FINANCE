import React, { useMemo, useState } from 'react';
import {
  Ban,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  Eye,
  FilePlus2,
  Pencil,
  Printer,
  RefreshCw,
  Search,
  Send,
} from 'lucide-react';
import {
  AppDataState,
  Invoice,
  InvoicePayment,
  InvoiceSettings,
  InvoiceStatus,
  NavPage,
  UserProfile,
  formatRupiah,
  formatTanggal,
  generateId,
  resolveEffectiveInvoiceStatus,
  terbilangRupiah,
  todayISO,
} from '../types';
import { INVOICE_PAYMENT_METHODS } from '../data/defaults';
import { Actor } from '../services/financeService';
import {
  cancelInvoice,
  computeInvoiceTotals,
  createInvoice,
  defaultDueDate,
  previewNextInvoiceNumber,
  publishInvoice,
  saveInvoicePayment,
  saveInvoiceSettings,
  syncOverdueInvoiceStatuses,
  updateInvoiceDraft,
  voidInvoicePayment,
} from '../services/invoiceService';
import { downloadInvoicePDF, downloadInvoiceReceiptPDF } from '../utils/invoicePdf';
import {
  InvoicePrintModal,
  InvoiceReceiptPrintModal,
  InvoiceStatusBadge,
} from '../components/InvoiceDocumentModal';
import {
  EmptyState,
  Modal,
  PageHeader,
  StatCard,
  StatusText,
  VoidModal,
  btnGold,
  btnPrimary,
  btnSecondary,
  inputCls,
  labelCls,
} from '../components/UiPrimitives';

const PAGE_SIZE = 10;

const MODE_FILTER_MAP: Partial<Record<NavPage, InvoiceStatus | 'ALL'>> = {
  invoices_list: 'ALL',
  invoices_unpaid: 'BELUM_LUNAS',
  invoices_partial: 'DIBAYAR_SEBAGIAN',
  invoices_paid: 'LUNAS',
  invoices_overdue: 'JATUH_TEMPO',
};

const MODE_TITLES: Partial<Record<NavPage, { title: string; subtitle: string }>> = {
  invoices_list: {
    title: 'Daftar Invoice Siswa',
    subtitle: 'Seluruh tagihan resmi dan draft siswa dengan nomor otomatis tahunan & integrasi keuangan bebas duplikasi.',
  },
  invoices_create: {
    title: 'Buat Invoice Baru',
    subtitle: 'Terbitkan tagihan resmi dari Data Siswa. Invoice belum dihitung sebagai pemasukan sebelum pembayaran diterima.',
  },
  invoices_unpaid: {
    title: 'Invoice Belum Lunas',
    subtitle: 'Daftar invoice resmi yang belum menerima pembayaran.',
  },
  invoices_partial: {
    title: 'Invoice Dibayar Sebagian',
    subtitle: 'Daftar invoice yang sudah menerima pembayaran DP atau cicilan dan masih memiliki sisa tagihan.',
  },
  invoices_paid: {
    title: 'Invoice Lunas',
    subtitle: 'Daftar invoice yang seluruh tagihannya telah diselesaikan.',
  },
  invoices_overdue: {
    title: 'Invoice Jatuh Tempo',
    subtitle: 'Daftar invoice belum lunas yang telah melewati tanggal jatuh tempo pembayaran.',
  },
  invoices_payments: {
    title: 'Riwayat Pembayaran Invoice',
    subtitle: 'Seluruh kwitansi pembayaran bertahap yang tercatat ke Pemasukan, Kas/Bank, dan Jurnal Umum.',
  },
  invoices_settings: {
    title: 'Pengaturan Invoice',
    subtitle: 'Konfigurasi format penomoran otomatis, jatuh tempo default, rekening pembayaran, dan catatan cetak A4.',
  },
};

export function InvoicesPage({
  mode,
  data,
  userProfile,
  actor,
  notify,
  onNavigate,
}: {
  mode: NavPage;
  data: AppDataState;
  userProfile: UserProfile;
  actor: Actor;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
  onNavigate: (page: NavPage) => void;
}) {
  const isAdmin = userProfile.role === 'admin';
  const canWrite = userProfile.role === 'admin' || userProfile.role === 'bendahara';

  const [search, setSearch] = useState('');
  const [filterYear, setFilterYear] = useState('ALL');
  const [filterProgram, setFilterProgram] = useState('ALL');
  const [filterAngkatan, setFilterAngkatan] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const [saving, setSaving] = useState(false);
  const [detailInvoiceId, setDetailInvoiceId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState<Invoice | null>(null);
  const [printInvoice, setPrintInvoice] = useState<Invoice | null>(null);
  const [printReceipt, setPrintReceipt] = useState<{ payment: InvoicePayment; invoice?: Invoice } | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Invoice | null>(null);
  const [voidPayTarget, setVoidPayTarget] = useState<InvoicePayment | null>(null);

  // Payment modal state with unique idempotency key per modal open
  const [payInvoice, setPayInvoice] = useState<Invoice | null>(null);
  const [payForm, setPayForm] = useState({
    tanggalPembayaran: todayISO(),
    nominal: '',
    metode: 'Transfer Bank',
    akunId: '',
    petugas: userProfile.displayName,
    keterangan: '',
    idempotencyKey: '',
  });

  // Enrich invoices with live effective status (auto-detect overdue without mutating DB)
  const enrichedInvoices = useMemo(
    () =>
      data.invoices
        .map((inv) => ({
          ...inv,
          effectiveStatus: resolveEffectiveInvoiceStatus(inv),
        }))
        .sort((a, b) => {
          const cmp = b.tanggalInvoice.localeCompare(a.tanggalInvoice);
          return cmp !== 0 ? cmp : b.nomorInvoice.localeCompare(a.nomorInvoice);
        }),
    [data.invoices]
  );

  const years = useMemo(
    () => Array.from(new Set(data.invoices.map((i) => String(i.tahun)))).sort((a, b) => b.localeCompare(a)),
    [data.invoices]
  );
  const programs = useMemo(
    () => Array.from(new Set(data.invoices.map((i) => i.program).filter(Boolean))).sort(),
    [data.invoices]
  );
  const angkatans = useMemo(
    () => Array.from(new Set(data.invoices.map((i) => i.angkatan).filter(Boolean))).sort((a, b) => b.localeCompare(a)),
    [data.invoices]
  );

  const forcedStatus = MODE_FILTER_MAP[mode] || 'ALL';
  const activeStatusFilter = forcedStatus === 'ALL' ? filterStatus : forcedStatus;

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedInvoices.filter((inv) => {
      if (activeStatusFilter !== 'ALL' && inv.effectiveStatus !== activeStatusFilter) return false;
      if (filterYear !== 'ALL' && String(inv.tahun) !== filterYear) return false;
      if (filterProgram !== 'ALL' && inv.program !== filterProgram) return false;
      if (filterAngkatan !== 'ALL' && inv.angkatan !== filterAngkatan) return false;
      if (dateFrom && inv.tanggalInvoice < dateFrom) return false;
      if (dateTo && inv.tanggalInvoice > dateTo) return false;
      if (!q) return true;
      return (
        inv.nomorInvoice.toLowerCase().includes(q) ||
        inv.studentNama.toLowerCase().includes(q) ||
        inv.studentNis.toLowerCase().includes(q) ||
        inv.program.toLowerCase().includes(q)
      );
    });
  }, [enrichedInvoices, activeStatusFilter, filterYear, filterProgram, filterAngkatan, dateFrom, dateTo, search]);

  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedInvoices = filteredInvoices.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // KPI metrics (only official non-DRAFT, non-DIBATALKAN invoices counted!)
  const stats = useMemo(() => {
    const official = enrichedInvoices.filter((i) => i.effectiveStatus !== 'DRAFT' && i.effectiveStatus !== 'DIBATALKAN');
    return {
      totalTagihan: official.reduce((s, i) => s + i.totalTagihan, 0),
      totalTerbayar: official.reduce((s, i) => s + i.totalPembayaran, 0),
      sisaPiutang: official.reduce((s, i) => s + i.sisaTagihan, 0),
      jumlahJatuhTempo: official.filter((i) => i.effectiveStatus === 'JATUH_TEMPO').length,
    };
  }, [enrichedInvoices]);

  const paymentsByInvoice = useMemo(() => {
    const map = new Map<string, InvoicePayment[]>();
    for (const p of data.invoicePayments) {
      const list = map.get(p.invoiceId) || [];
      list.push(p);
      map.set(p.invoiceId, list);
    }
    return map;
  }, [data.invoicePayments]);

  const activeAccounts = useMemo(() => data.cashAccounts.filter((a) => a.aktif), [data.cashAccounts]);
  const detailInvoice = useMemo(
    () => enrichedInvoices.find((i) => i.id === detailInvoiceId) || null,
    [enrichedInvoices, detailInvoiceId]
  );

  const openPaymentModal = (inv: Invoice) => {
    const defaultAkun = activeAccounts.find((a) => a.jenis === 'bank') || activeAccounts[0];
    setPayInvoice(inv);
    setPayForm({
      tanggalPembayaran: todayISO(),
      nominal: String(inv.sisaTagihan),
      metode: defaultAkun?.jenis === 'bank' ? 'Transfer Bank' : 'Tunai',
      akunId: defaultAkun?.id || '',
      petugas: userProfile.displayName,
      keterangan: `Pembayaran invoice ${inv.nomorInvoice}`,
      idempotencyKey: generateId('PAYIDEM'),
    });
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payInvoice) return;
    const akun = activeAccounts.find((a) => a.id === payForm.akunId);
    if (!akun) return notify('error', 'Pilih akun kas/bank penerima.');
    setSaving(true);
    try {
      const result = await saveInvoicePayment(
        {
          invoiceId: payInvoice.id,
          tanggalPembayaran: payForm.tanggalPembayaran,
          nominal: Number(payForm.nominal),
          metode: payForm.metode,
          akun,
          petugas: payForm.petugas,
          keterangan: payForm.keterangan,
          idempotencyKey: payForm.idempotencyKey,
        },
        data.coa,
        data.invoiceSettings,
        actor
      );
      if (result.alreadyProcessed) {
        notify('info', `Pembayaran ${result.payment.nomorKwitansi} sudah tercatat sebelumnya (pencegahan duplikasi aktif).`);
      } else {
        notify(
          'success',
          `Pembayaran ${result.payment.nomorKwitansi} berhasil dicatat. Status ${result.updatedInvoice.nomorInvoice}: ${result.updatedInvoice.status.replace(/_/g, ' ')}.`
        );
      }
      setPayInvoice(null);
      setPrintReceipt({ payment: result.payment, invoice: result.updatedInvoice });
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan pembayaran invoice.');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncStatuses = async () => {
    setSaving(true);
    try {
      const count = await syncOverdueInvoiceStatuses(data.invoices, actor);
      notify('info', count > 0 ? `${count} status invoice berhasil diperbarui otomatis.` : 'Semua status invoice sudah sinkron.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyinkronkan status.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async (inv: Invoice) => {
    setSaving(true);
    try {
      await publishInvoice(inv, actor);
      notify('success', `Invoice ${inv.nomorInvoice} berhasil diterbitkan.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menerbitkan invoice.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelInvoice = async (reason: string) => {
    if (!cancelTarget) return;
    setSaving(true);
    try {
      await cancelInvoice(cancelTarget, reason, actor);
      notify('success', `Invoice ${cancelTarget.nomorInvoice} dibatalkan dan tetap tersimpan di histori.`);
      setCancelTarget(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal membatalkan invoice.');
    } finally {
      setSaving(false);
    }
  };

  const handleVoidPayment = async (reason: string) => {
    if (!voidPayTarget) return;
    setSaving(true);
    try {
      await voidInvoicePayment(voidPayTarget, reason, data.cashMutations, data.journals, actor);
      notify('success', `Kwitansi ${voidPayTarget.nomorKwitansi} dibatalkan, saldo & status invoice telah diperbarui.`);
      setVoidPayTarget(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal membatalkan pembayaran.');
    } finally {
      setSaving(false);
    }
  };

  const meta = MODE_TITLES[mode] || MODE_TITLES.invoices_list!;

  // --------- Mode: Buat / Edit Draft Invoice ---------
  if (mode === 'invoices_create' || editingDraft) {
    return (
      <InvoiceFormView
        data={data}
        editingDraft={editingDraft}
        userProfile={userProfile}
        actor={actor}
        notify={notify}
        onDone={() => {
          setEditingDraft(null);
          onNavigate('invoices_list');
        }}
        onPrint={(inv) => setPrintInvoice(inv)}
      />
    );
  }

  // --------- Mode: Pengaturan Invoice ---------
  if (mode === 'invoices_settings') {
    return (
      <InvoiceSettingsView
        settings={data.invoiceSettings}
        isAdmin={isAdmin}
        actor={actor}
        notify={notify}
      />
    );
  }

  // --------- Mode: Riwayat Pembayaran ---------
  if (mode === 'invoices_payments') {
    const q = search.trim().toLowerCase();
    const rows = [...data.invoicePayments]
      .sort((a, b) => b.tanggalPembayaran.localeCompare(a.tanggalPembayaran))
      .filter((p) => {
        if (!q) return true;
        return (
          p.nomorKwitansi.toLowerCase().includes(q) ||
          p.nomorInvoice.toLowerCase().includes(q) ||
          p.studentNama.toLowerCase().includes(q) ||
          p.studentNis.toLowerCase().includes(q)
        );
      });

    return (
      <div className="space-y-5">
        <PageHeader title={meta.title} subtitle={meta.subtitle} />
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kwitansi, invoice, nama, NIS..."
            className={`${inputCls} pl-9`}
          />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {rows.length === 0 ? (
            <EmptyState
              title="Belum ada riwayat pembayaran invoice"
              description="Setiap pembayaran bertahap dari Daftar Invoice akan otomatis menerbitkan kwitansi resmi dan tercatat di sini."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#10243A] text-white text-xs">
                  <tr>
                    <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Kwitansi</th>
                    <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">No. Invoice</th>
                    <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Tanggal</th>
                    <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Siswa</th>
                    <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Metode &amp; Akun</th>
                    <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">Nominal</th>
                    <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Status</th>
                    <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((p) => {
                    const inv = enrichedInvoices.find((i) => i.id === p.invoiceId);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#10243A] whitespace-nowrap">{p.nomorKwitansi}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">{p.nomorInvoice}</td>
                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{formatTanggal(p.tanggalPembayaran)}</td>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-semibold text-[#10243A]">{p.studentNama}</div>
                          <div className="text-[11px] text-slate-500">{p.program}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                          {p.metode} · {p.akunNama}
                        </td>
                        <td className="px-4 py-3 text-xs font-mono tabular-nums font-bold text-right text-[#10243A] whitespace-nowrap">
                          {formatRupiah(p.nominal)}
                        </td>
                        <td className="px-4 py-3"><StatusText status={p.statusTransaksi} /></td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => setPrintReceipt({ payment: p, invoice: inv })}
                              title="Cetak Kwitansi"
                              className="p-1.5 text-slate-500 hover:text-[#10243A] hover:bg-slate-100 rounded-md cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => downloadInvoiceReceiptPDF(p, inv, data.settings, data.invoiceSettings)}
                              title="Download PDF Kwitansi"
                              className="p-1.5 text-slate-500 hover:text-[#10243A] hover:bg-slate-100 rounded-md cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            {canWrite && p.statusTransaksi === 'sah' && (
                              <button
                                onClick={() => setVoidPayTarget(p)}
                                title="Batalkan Pembayaran"
                                className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <InvoiceReceiptPrintModal
          payment={printReceipt?.payment || null}
          invoice={printReceipt?.invoice}
          settings={data.settings}
          invSettings={data.invoiceSettings}
          onClose={() => setPrintReceipt(null)}
        />
        <VoidModal
          open={Boolean(voidPayTarget)}
          onClose={() => setVoidPayTarget(null)}
          onConfirm={handleVoidPayment}
          txLabel={voidPayTarget ? `${voidPayTarget.nomorKwitansi} (${formatRupiah(voidPayTarget.nominal)})` : ''}
          loading={saving}
        />
      </div>
    );
  }

  // --------- Mode: Daftar Invoice & Sub-filter ---------
  return (
    <div className="space-y-5">
      <PageHeader
        title={meta.title}
        subtitle={meta.subtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canWrite && (
              <button onClick={handleSyncStatuses} disabled={saving} className={btnSecondary}>
                <RefreshCw className="w-4 h-4" />
                Sinkron Status
              </button>
            )}
            {canWrite && (
              <button onClick={() => onNavigate('invoices_create')} className={btnGold}>
                <FilePlus2 className="w-4 h-4" />
                Buat Invoice
              </button>
            )}
          </div>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Tagihan Resmi" value={formatRupiah(stats.totalTagihan)} tone="navy" hint="Tidak termasuk DRAFT & Batal" />
        <StatCard label="Total Pembayaran Invoice" value={formatRupiah(stats.totalTerbayar)} tone="positive" />
        <StatCard label="Sisa Piutang Invoice" value={formatRupiah(stats.sisaPiutang)} tone="gold" />
        <StatCard label="Invoice Jatuh Tempo" value={`${stats.jumlahJatuhTempo} Invoice`} tone={stats.jumlahJatuhTempo > 0 ? 'negative' : 'default'} />
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Cari no. invoice, nama, NIS..."
            className={`${inputCls} pl-9`}
          />
        </div>
        <select value={filterYear} onChange={(e) => { setFilterYear(e.target.value); setPage(1); }} className={inputCls}>
          <option value="ALL">Semua Tahun</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <select value={filterProgram} onChange={(e) => { setFilterProgram(e.target.value); setPage(1); }} className={inputCls}>
          <option value="ALL">Semua Program</option>
          {programs.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select value={filterAngkatan} onChange={(e) => { setFilterAngkatan(e.target.value); setPage(1); }} className={inputCls}>
          <option value="ALL">Semua Angkatan</option>
          {angkatans.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        {forcedStatus === 'ALL' ? (
          <select value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setPage(1); }} className={inputCls}>
            <option value="ALL">Semua Status</option>
            <option value="DRAFT">DRAFT</option>
            <option value="BELUM_LUNAS">BELUM LUNAS</option>
            <option value="DIBAYAR_SEBAGIAN">DIBAYAR SEBAGIAN</option>
            <option value="LUNAS">LUNAS</option>
            <option value="JATUH_TEMPO">JATUH TEMPO</option>
            <option value="DIBATALKAN">DIBATALKAN</option>
          </select>
        ) : (
          <div className="flex items-center px-3 text-xs font-semibold text-[#10243A] bg-[#F4F6F9] rounded-lg">
            Filter: {forcedStatus.replace(/_/g, ' ')}
          </div>
        )}
        <div className="flex items-center gap-2 lg:col-span-3">
          <input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} className={inputCls} />
          <span className="text-xs text-slate-400">s.d.</span>
          <input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} className={inputCls} />
        </div>
        {(search || filterYear !== 'ALL' || filterProgram !== 'ALL' || filterAngkatan !== 'ALL' || filterStatus !== 'ALL' || dateFrom || dateTo) && (
          <div className="flex items-center lg:col-span-3 lg:justify-end">
            <button
              onClick={() => {
                setSearch(''); setFilterYear('ALL'); setFilterProgram('ALL');
                setFilterAngkatan('ALL'); setFilterStatus('ALL'); setDateFrom(''); setDateTo(''); setPage(1);
              }}
              className="text-xs font-semibold text-[#10243A] hover:underline cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {pagedInvoices.length === 0 ? (
          <EmptyState
            title="Tidak ada invoice ditemukan"
            description="Buat invoice pertama dari menu Buat Invoice atau sesuaikan filter pencarian."
            action={canWrite ? (
              <button onClick={() => onNavigate('invoices_create')} className={btnPrimary}>
                <FilePlus2 className="w-4 h-4" /> Buat Invoice
              </button>
            ) : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#10243A] text-white text-xs">
                <tr>
                  <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Nomor Invoice</th>
                  <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Tanggal</th>
                  <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Nama Siswa</th>
                  <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Program</th>
                  <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">Total Tagihan</th>
                  <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">Total Pembayaran</th>
                  <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">Sisa Tagihan</th>
                  <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Status</th>
                  <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedInvoices.map((inv) => {
                  const invPayments = paymentsByInvoice.get(inv.id) || [];
                  const canPay = canWrite && inv.effectiveStatus !== 'DRAFT' && inv.effectiveStatus !== 'DIBATALKAN' && inv.effectiveStatus !== 'LUNAS' && inv.sisaTagihan > 0;
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#10243A] whitespace-nowrap">{inv.nomorInvoice}</td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        <div>{formatTanggal(inv.tanggalInvoice)}</div>
                        <div className="text-[11px] text-slate-400">JT: {formatTanggal(inv.tanggalJatuhTempo)}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-semibold text-[#10243A]">{inv.studentNama}</div>
                        <div className="text-[11px] text-slate-500">NIS: {inv.studentNis} · Angk. {inv.angkatan}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">{inv.program}</td>
                      <td className="px-4 py-3 text-xs font-mono tabular-nums font-semibold text-right text-[#10243A] whitespace-nowrap">
                        {formatRupiah(inv.totalTagihan)}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono tabular-nums text-right text-emerald-700 whitespace-nowrap">
                        {formatRupiah(inv.totalPembayaran)}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono tabular-nums font-bold text-right text-[#10243A] whitespace-nowrap">
                        {formatRupiah(inv.sisaTagihan)}
                      </td>
                      <td className="px-4 py-3"><InvoiceStatusBadge status={inv.effectiveStatus} /></td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button onClick={() => setDetailInvoiceId(inv.id)} title="Detail" className="p-1.5 text-slate-500 hover:text-[#10243A] hover:bg-slate-100 rounded-md cursor-pointer">
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canWrite && inv.status === 'DRAFT' && (
                            <>
                              <button onClick={() => setEditingDraft(inv)} title="Edit Draft" className="p-1.5 text-slate-500 hover:text-[#10243A] hover:bg-slate-100 rounded-md cursor-pointer">
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button onClick={() => handlePublish(inv)} disabled={saving} title="Terbitkan Invoice" className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer">
                                <Send className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {canPay && (
                            <button onClick={() => openPaymentModal(inv)} title="Catat Pembayaran" className="p-1.5 text-[#B08E22] hover:bg-amber-50 rounded-md cursor-pointer">
                              <CreditCard className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button onClick={() => setPrintInvoice(inv)} title="Cetak / Preview A4" className="p-1.5 text-slate-500 hover:text-[#10243A] hover:bg-slate-100 rounded-md cursor-pointer">
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => downloadInvoicePDF(inv, invPayments, data.settings, data.invoiceSettings)} title="Download PDF" className="p-1.5 text-slate-500 hover:text-[#10243A] hover:bg-slate-100 rounded-md cursor-pointer">
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          {isAdmin && inv.status !== 'DIBATALKAN' && (
                            <button onClick={() => setCancelTarget(inv)} title="Batalkan Invoice" className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer">
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {filteredInvoices.length > PAGE_SIZE && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-xs text-slate-600">
            <span>
              Menampilkan {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredInvoices.length)} dari {filteredInvoices.length} invoice
            </span>
            <div className="inline-flex items-center gap-1.5">
              <button disabled={safePage <= 1} onClick={() => setPage((p) => p - 1)} className="p-1.5 border border-slate-300 rounded-md disabled:opacity-40 cursor-pointer">
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="font-semibold text-[#10243A]">Hal {safePage} / {totalPages}</span>
              <button disabled={safePage >= totalPages} onClick={() => setPage((p) => p + 1)} className="p-1.5 border border-slate-300 rounded-md disabled:opacity-40 cursor-pointer">
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Detail Invoice Modal */}
      <Modal
        open={Boolean(detailInvoice)}
        onClose={() => setDetailInvoiceId(null)}
        title={detailInvoice ? `Detail Invoice · ${detailInvoice.nomorInvoice}` : ''}
        subtitle={detailInvoice ? `${detailInvoice.studentNama} (NIS: ${detailInvoice.studentNis}) · ${detailInvoice.program}` : ''}
        maxWidth="max-w-3xl"
      >
        {detailInvoice && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F4F6F9] p-4 rounded-lg">
              <div><div className="text-slate-500">Total Tagihan</div><div className="font-mono font-bold text-sm text-[#10243A] mt-0.5">{formatRupiah(detailInvoice.totalTagihan)}</div></div>
              <div><div className="text-slate-500">Total Dibayar</div><div className="font-mono font-bold text-sm text-emerald-700 mt-0.5">{formatRupiah(detailInvoice.totalPembayaran)}</div></div>
              <div><div className="text-slate-500">Sisa Tagihan</div><div className="font-mono font-bold text-sm text-[#10243A] mt-0.5">{formatRupiah(detailInvoice.sisaTagihan)}</div></div>
              <div><div className="text-slate-500">Status</div><div className="mt-1"><InvoiceStatusBadge status={detailInvoice.effectiveStatus} /></div></div>
            </div>

            <div>
              <h3 className="font-bold text-[#10243A] mb-2">Rincian Biaya</h3>
              <table className="w-full border border-slate-200">
                <thead className="bg-[#10243A] text-white">
                  <tr>
                    <th className="py-2 px-3 text-left">Deskripsi</th>
                    <th className="py-2 px-3 text-right">Harga</th>
                    <th className="py-2 px-3 text-right">Diskon</th>
                    <th className="py-2 px-3 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detailInvoice.items.map((it, idx) => (
                    <tr key={it.id || idx}>
                      <td className="py-2 px-3">{it.deskripsi}</td>
                      <td className="py-2 px-3 text-right font-mono">{formatRupiah(it.harga)}</td>
                      <td className="py-2 px-3 text-right font-mono text-red-700">{formatRupiah(it.diskon)}</td>
                      <td className="py-2 px-3 text-right font-mono font-semibold">{formatRupiah(it.subtotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-bold text-[#10243A]">Riwayat Pembayaran</h3>
                {canWrite && detailInvoice.effectiveStatus !== 'DRAFT' && detailInvoice.effectiveStatus !== 'DIBATALKAN' && detailInvoice.sisaTagihan > 0 && (
                  <button onClick={() => { setDetailInvoiceId(null); openPaymentModal(detailInvoice); }} className={btnGold}>
                    <CreditCard className="w-3.5 h-3.5" /> Catat Pembayaran
                  </button>
                )}
              </div>
              {(paymentsByInvoice.get(detailInvoice.id) || []).length === 0 ? (
                <p className="text-slate-500 py-3">Belum ada pembayaran yang tercatat untuk invoice ini.</p>
              ) : (
                <table className="w-full border border-slate-200">
                  <thead className="bg-[#F4F6F9] text-slate-600">
                    <tr>
                      <th className="py-2 px-3 text-left">Kwitansi</th>
                      <th className="py-2 px-3 text-left">Tanggal</th>
                      <th className="py-2 px-3 text-left">Metode</th>
                      <th className="py-2 px-3 text-right">Nominal</th>
                      <th className="py-2 px-3 text-left">Status</th>
                      <th className="py-2 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(paymentsByInvoice.get(detailInvoice.id) || []).map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 px-3 font-mono font-semibold">{p.nomorKwitansi}</td>
                        <td className="py-2 px-3">{formatTanggal(p.tanggalPembayaran)}</td>
                        <td className="py-2 px-3">{p.metode} ({p.akunNama})</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold">{formatRupiah(p.nominal)}</td>
                        <td className="py-2 px-3"><StatusText status={p.statusTransaksi} /></td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <button onClick={() => setPrintReceipt({ payment: p, invoice: detailInvoice })} className="p-1 text-slate-500 hover:text-[#10243A] cursor-pointer" title="Kwitansi"><Printer className="w-3.5 h-3.5" /></button>
                          {canWrite && p.statusTransaksi === 'sah' && (
                            <button onClick={() => setVoidPayTarget(p)} className="p-1 text-slate-500 hover:text-red-700 cursor-pointer" title="Batalkan"><Ban className="w-3.5 h-3.5" /></button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100">
              <button onClick={() => setPrintInvoice(detailInvoice)} className={btnSecondary}><Printer className="w-3.5 h-3.5" /> Preview / Cetak A4</button>
              <button onClick={() => downloadInvoicePDF(detailInvoice, paymentsByInvoice.get(detailInvoice.id) || [], data.settings, data.invoiceSettings)} className={btnPrimary}><Download className="w-3.5 h-3.5" /> Download PDF</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Catat Pembayaran Invoice Modal */}
      <Modal
        open={Boolean(payInvoice)}
        onClose={() => setPayInvoice(null)}
        title={payInvoice ? `Catat Pembayaran · ${payInvoice.nomorInvoice}` : ''}
        subtitle={payInvoice ? `${payInvoice.studentNama} · Sisa tagihan: ${formatRupiah(payInvoice.sisaTagihan)}` : ''}
        maxWidth="max-w-lg"
      >
        {payInvoice && (
          <form onSubmit={handleSavePayment} className="space-y-4">
            <div className="bg-[#F4F6F9] rounded-lg p-3 text-xs flex justify-between items-center">
              <span className="text-slate-600">Sisa Tagihan Saat Ini</span>
              <span className="font-mono font-bold text-sm text-[#10243A]">{formatRupiah(payInvoice.sisaTagihan)}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Tanggal Pembayaran</label>
                <input type="date" required value={payForm.tanggalPembayaran} onChange={(e) => setPayForm({ ...payForm, tanggalPembayaran: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Metode Pembayaran</label>
                <select value={payForm.metode} onChange={(e) => setPayForm({ ...payForm, metode: e.target.value })} className={inputCls}>
                  {INVOICE_PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#10243A]">Jumlah Pembayaran (Rp)</label>
                <div className="flex gap-2 text-[11px]">
                  <button type="button" onClick={() => setPayForm({ ...payForm, nominal: String(Math.round(payInvoice.sisaTagihan / 2)) })} className="text-[#10243A] font-semibold hover:underline cursor-pointer">50%</button>
                  <button type="button" onClick={() => setPayForm({ ...payForm, nominal: String(payInvoice.sisaTagihan) })} className="text-[#B08E22] font-semibold hover:underline cursor-pointer">Lunas</button>
                </div>
              </div>
              <input
                type="number"
                required
                min={1}
                max={payInvoice.sisaTagihan}
                value={payForm.nominal}
                onChange={(e) => setPayForm({ ...payForm, nominal: e.target.value })}
                className={`${inputCls} font-mono`}
              />
              {Number(payForm.nominal) > 0 && (
                <p className="text-[11px] italic text-slate-500 mt-1">
                  {terbilangRupiah(Number(payForm.nominal))} · Sisa setelah bayar: {formatRupiah(Math.max(0, payInvoice.sisaTagihan - Number(payForm.nominal)))}
                </p>
              )}
            </div>
            <div>
              <label className={labelCls}>Akun Kas / Bank Penerima</label>
              <select required value={payForm.akunId} onChange={(e) => setPayForm({ ...payForm, akunId: e.target.value })} className={inputCls}>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.nama} ({a.kode})</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Nama Petugas</label>
              <input required value={payForm.petugas} onChange={(e) => setPayForm({ ...payForm, petugas: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Keterangan</label>
              <input value={payForm.keterangan} onChange={(e) => setPayForm({ ...payForm, keterangan: e.target.value })} className={inputCls} />
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setPayInvoice(null)} className={btnSecondary}>Batal</button>
              <button type="submit" disabled={saving} className={btnGold}>{saving ? 'Memproses...' : 'Simpan & Terbitkan Kwitansi'}</button>
            </div>
          </form>
        )}
      </Modal>

      <InvoicePrintModal
        invoice={printInvoice}
        payments={printInvoice ? paymentsByInvoice.get(printInvoice.id) || [] : []}
        settings={data.settings}
        invSettings={data.invoiceSettings}
        onClose={() => setPrintInvoice(null)}
      />
      <InvoiceReceiptPrintModal
        payment={printReceipt?.payment || null}
        invoice={printReceipt?.invoice}
        settings={data.settings}
        invSettings={data.invoiceSettings}
        onClose={() => setPrintReceipt(null)}
      />
      <VoidModal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleCancelInvoice}
        txLabel={cancelTarget ? `${cancelTarget.nomorInvoice} (${cancelTarget.studentNama})` : ''}
        loading={saving}
      />
      <VoidModal
        open={Boolean(voidPayTarget)}
        onClose={() => setVoidPayTarget(null)}
        onConfirm={handleVoidPayment}
        txLabel={voidPayTarget ? `${voidPayTarget.nomorKwitansi} (${formatRupiah(voidPayTarget.nominal)})` : ''}
        loading={saving}
      />
    </div>
  );
}

// ---------- Form Buat / Edit Draft Invoice ----------
function InvoiceFormView({
  data,
  editingDraft,
  userProfile,
  actor,
  notify,
  onDone,
  onPrint,
}: {
  data: AppDataState;
  editingDraft: Invoice | null;
  userProfile: UserProfile;
  actor: Actor;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
  onDone: () => void;
  onPrint: (inv: Invoice) => void;
}) {
  const isAdmin = userProfile.role === 'admin';
  const [saving, setSaving] = useState(false);

  const [studentId, setStudentId] = useState(editingDraft?.studentId || data.students[0]?.id || '');
  const [tanggalInvoice, setTanggalInvoice] = useState(editingDraft?.tanggalInvoice || todayISO());
  const [tanggalJatuhTempo, setTanggalJatuhTempo] = useState(
    editingDraft?.tanggalJatuhTempo || defaultDueDate(todayISO(), data.invoiceSettings)
  );
  const [initialStatus, setInitialStatus] = useState<'DRAFT' | 'BELUM_LUNAS'>('BELUM_LUNAS');
  const [biayaPendidikan, setBiayaPendidikan] = useState(
    editingDraft ? String(editingDraft.biayaPendidikan) : String(data.students[0]?.totalBiaya || 0)
  );
  const [uangPendaftaran, setUangPendaftaran] = useState(editingDraft ? String(editingDraft.uangPendaftaran) : '0');
  const [biayaPelatihan, setBiayaPelatihan] = useState(editingDraft ? String(editingDraft.biayaPelatihan) : '0');
  const [biayaLainnya, setBiayaLainnya] = useState(editingDraft ? String(editingDraft.biayaLainnya) : '0');
  const [catatanBiayaLainnya, setCatatanBiayaLainnya] = useState('');
  const [diskon, setDiskon] = useState(editingDraft ? String(editingDraft.diskon) : '0');
  const [catatan, setCatatan] = useState(editingDraft?.catatan || data.invoiceSettings.defaultNotes || '');
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const [alasanDuplikat, setAlasanDuplikat] = useState('');

  const selectedStudent = data.students.find((s) => s.id === studentId);
  const previewNo = editingDraft
    ? editingDraft.nomorInvoice
    : previewNextInvoiceNumber(data.invoices, tanggalInvoice, data.invoiceSettings.prefix);

  const calc = useMemo(() => {
    try {
      return {
        ok: true as const,
        ...computeInvoiceTotals({
          biayaPendidikan: Number(biayaPendidikan),
          uangPendaftaran: Number(uangPendaftaran),
          biayaPelatihan: Number(biayaPelatihan),
          biayaLainnya: Number(biayaLainnya),
          diskon: Number(diskon),
          catatanBiayaLainnya,
        }),
      };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : 'Perhitungan tidak valid', totalBiaya: 0, totalTagihan: 0, diskon: 0 };
    }
  }, [biayaPendidikan, uangPendaftaran, biayaPelatihan, biayaLainnya, diskon, catatanBiayaLainnya]);

  const duplicateWarning = useMemo(() => {
    if (editingDraft || !selectedStudent || !calc.ok || calc.totalTagihan <= 0) return null;
    return data.invoices.find(
      (i) => i.studentId === selectedStudent.id && i.status !== 'DIBATALKAN' && i.totalTagihan === calc.totalTagihan
    ) || null;
  }, [data.invoices, editingDraft, selectedStudent, calc]);

  const handleStudentChange = (nextId: string) => {
    setStudentId(nextId);
    const st = data.students.find((s) => s.id === nextId);
    if (st && !editingDraft) {
      setBiayaPendidikan(String(st.totalBiaya || 0));
    }
  };

  const handleSubmit = async (e: React.FormEvent, publishDraftNow = false) => {
    e.preventDefault();
    if (!selectedStudent) return notify('error', 'Pilih siswa dari Data Siswa.');
    setSaving(true);
    try {
      const amounts = {
        biayaPendidikan: Number(biayaPendidikan),
        uangPendaftaran: Number(uangPendaftaran),
        biayaPelatihan: Number(biayaPelatihan),
        biayaLainnya: Number(biayaLainnya),
        diskon: Number(diskon),
        catatanBiayaLainnya,
      };
      if (editingDraft) {
        await updateInvoiceDraft(
          editingDraft,
          { tanggalInvoice, tanggalJatuhTempo, amounts, catatan, publishNow: publishDraftNow },
          actor
        );
        notify('success', `Draft ${editingDraft.nomorInvoice} berhasil ${publishDraftNow ? 'diterbitkan' : 'diperbarui'}.`);
        onDone();
      } else {
        const created = await createInvoice(
          {
            student: selectedStudent,
            tanggalInvoice,
            tanggalJatuhTempo,
            initialStatus,
            amounts,
            catatan,
            allowDuplicateOverride: allowDuplicate,
            alasanDuplikat,
          },
          data.invoices,
          data.invoiceSettings,
          actor
        );
        notify('success', `Invoice ${created.nomorInvoice} berhasil dibuat (${created.status.replace(/_/g, ' ')}).`);
        onPrint(created);
        onDone();
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan invoice.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={editingDraft ? `Edit Draft · ${editingDraft.nomorInvoice}` : 'Buat Invoice Baru'}
        subtitle="Nomor invoice dibuat otomatis dengan format INV/LP-GHI/TAHUN/NOMOR dan tidak dapat digunakan ulang."
        actions={<button onClick={onDone} className={btnSecondary}>Kembali ke Daftar</button>}
      />

      <form onSubmit={(e) => handleSubmit(e, false)} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        {/* A. Identitas Invoice */}
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-[#10243A] border-b border-slate-100 pb-2">A. Identitas Invoice</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={labelCls}>Nomor Invoice (Otomatis)</label>
              <input value={previewNo} readOnly className={`${inputCls} font-mono bg-slate-50 font-semibold`} />
            </div>
            <div>
              <label className={labelCls}>Tanggal Invoice</label>
              <input
                type="date"
                required
                value={tanggalInvoice}
                onChange={(e) => {
                  setTanggalInvoice(e.target.value);
                  if (!editingDraft) setTanggalJatuhTempo(defaultDueDate(e.target.value, data.invoiceSettings));
                }}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Tanggal Jatuh Tempo</label>
              <input type="date" required value={tanggalJatuhTempo} onChange={(e) => setTanggalJatuhTempo(e.target.value)} className={inputCls} />
            </div>
            {!editingDraft && (
              <div>
                <label className={labelCls}>Status Awal</label>
                <select value={initialStatus} onChange={(e) => setInitialStatus(e.target.value as 'DRAFT' | 'BELUM_LUNAS')} className={inputCls}>
                  <option value="BELUM_LUNAS">BELUM LUNAS (Terbitkan Resmi)</option>
                  <option value="DRAFT">DRAFT (Belum Resmi)</option>
                </select>
              </div>
            )}
          </div>
        </div>

        {/* B. Identitas Siswa */}
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-[#10243A] border-b border-slate-100 pb-2">B. Identitas Siswa (Data_Siswa)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="sm:col-span-2 lg:col-span-1">
              <label className={labelCls}>Pilih Siswa</label>
              <select required disabled={Boolean(editingDraft)} value={studentId} onChange={(e) => handleStudentChange(e.target.value)} className={inputCls}>
                {data.students.map((st) => (
                  <option key={st.id} value={st.id}>{st.nama} ({st.nis})</option>
                ))}
              </select>
            </div>
            <div><label className={labelCls}>Nomor Induk (NIS)</label><input readOnly value={selectedStudent?.nis || '-'} className={`${inputCls} bg-slate-50 font-mono`} /></div>
            <div><label className={labelCls}>WhatsApp</label><input readOnly value={selectedStudent?.whatsapp || '-'} className={`${inputCls} bg-slate-50`} /></div>
            <div><label className={labelCls}>Program Pelatihan</label><input readOnly value={selectedStudent?.program || '-'} className={`${inputCls} bg-slate-50`} /></div>
            <div><label className={labelCls}>Angkatan</label><input readOnly value={selectedStudent?.angkatan || '-'} className={`${inputCls} bg-slate-50`} /></div>
            <div><label className={labelCls}>Biaya Terdaftar Siswa</label><input readOnly value={formatRupiah(selectedStudent?.totalBiaya || 0)} className={`${inputCls} bg-slate-50 font-mono`} /></div>
          </div>
        </div>

        {/* C. Rincian Tagihan */}
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-[#10243A] border-b border-slate-100 pb-2">C. Rincian Tagihan</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div><label className={labelCls}>Biaya Pendidikan (Rp)</label><input type="number" min={0} value={biayaPendidikan} onChange={(e) => setBiayaPendidikan(e.target.value)} className={`${inputCls} font-mono`} /></div>
            <div><label className={labelCls}>Uang Pendaftaran (Rp)</label><input type="number" min={0} value={uangPendaftaran} onChange={(e) => setUangPendaftaran(e.target.value)} className={`${inputCls} font-mono`} /></div>
            <div><label className={labelCls}>Biaya Pelatihan (Rp)</label><input type="number" min={0} value={biayaPelatihan} onChange={(e) => setBiayaPelatihan(e.target.value)} className={`${inputCls} font-mono`} /></div>
            <div><label className={labelCls}>Biaya Lainnya (Rp)</label><input type="number" min={0} value={biayaLainnya} onChange={(e) => setBiayaLainnya(e.target.value)} className={`${inputCls} font-mono`} /></div>
            <div><label className={labelCls}>Keterangan Biaya Lainnya</label><input value={catatanBiayaLainnya} onChange={(e) => setCatatanBiayaLainnya(e.target.value)} placeholder="Contoh: Seragam & Modul" className={inputCls} /></div>
            <div><label className={labelCls}>Diskon (Rp)</label><input type="number" min={0} value={diskon} onChange={(e) => setDiskon(e.target.value)} className={`${inputCls} font-mono`} /></div>
          </div>

          <div className="bg-[#10243A] text-white rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1 text-xs text-slate-200">
              <div>Total Biaya: <span className="font-mono font-semibold text-white">{formatRupiah(calc.totalBiaya)}</span></div>
              <div>Diskon: <span className="font-mono font-semibold text-[#E7CC6B]">- {formatRupiah(calc.diskon)}</span></div>
              {calc.ok && <div className="italic text-slate-300">{terbilangRupiah(calc.totalTagihan)}</div>}
              {!calc.ok && <div className="text-red-300 font-semibold">{calc.error}</div>}
            </div>
            <div className="sm:text-right">
              <div className="text-[11px] uppercase tracking-wider text-[#E7CC6B] font-bold">Total Tagihan</div>
              <div className="text-2xl font-bold font-mono tabular-nums">{formatRupiah(calc.totalTagihan)}</div>
            </div>
          </div>

          <div>
            <label className={labelCls}>Catatan Invoice</label>
            <textarea rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} className={inputCls} />
          </div>

          {duplicateWarning && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg space-y-2 text-xs text-amber-900">
              <p className="font-semibold">
                Peringatan Duplikasi: Siswa ini sudah memiliki invoice aktif <span className="font-mono">{duplicateWarning.nomorInvoice}</span> dengan nominal yang sama ({formatRupiah(duplicateWarning.totalTagihan)}).
              </p>
              {isAdmin ? (
                <>
                  <label className="flex items-center gap-2 font-medium cursor-pointer">
                    <input type="checkbox" checked={allowDuplicate} onChange={(e) => setAllowDuplicate(e.target.checked)} />
                    Setujui pembuatan invoice tambahan sebagai Administrator
                  </label>
                  {allowDuplicate && (
                    <input required value={alasanDuplikat} onChange={(e) => setAlasanDuplikat(e.target.value)} placeholder="Alasan pembuatan invoice tambahan..." className={inputCls} />
                  )}
                </>
              ) : (
                <p>Hanya Administrator yang dapat menyetujui pembuatan invoice duplikat untuk tagihan yang sama.</p>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" onClick={onDone} className={btnSecondary}>Batal</button>
          {editingDraft && (
            <button type="button" disabled={saving || !calc.ok} onClick={(e) => handleSubmit(e, true)} className={btnGold}>
              Terbitkan Invoice
            </button>
          )}
          <button type="submit" disabled={saving || !calc.ok} className={btnPrimary}>
            {saving ? 'Menyimpan...' : editingDraft ? 'Simpan Perubahan Draft' : 'Simpan Invoice'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------- Pengaturan Invoice ----------
function InvoiceSettingsView({
  settings,
  isAdmin,
  actor,
  notify,
}: {
  settings: InvoiceSettings;
  isAdmin: boolean;
  actor: Actor;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [form, setForm] = useState<InvoiceSettings>(settings);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveInvoiceSettings(form, actor);
      notify('success', 'Pengaturan invoice berhasil disimpan.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan pengaturan invoice.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pengaturan Invoice"
        subtitle="Hanya Administrator yang dapat mengubah konfigurasi penomoran, jatuh tempo default, dan rekening tujuan."
      />
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>Prefix Nomor Invoice</label>
            <input disabled={!isAdmin} value={form.prefix} onChange={(e) => setForm({ ...form, prefix: e.target.value })} className={`${inputCls} font-mono`} />
            <p className="text-[11px] text-slate-500 mt-1">Contoh: {form.prefix}/2026/001</p>
          </div>
          <div>
            <label className={labelCls}>Prefix Nomor Kwitansi</label>
            <input disabled={!isAdmin} value={form.receiptPrefix} onChange={(e) => setForm({ ...form, receiptPrefix: e.target.value })} className={`${inputCls} font-mono`} />
            <p className="text-[11px] text-slate-500 mt-1">Contoh: {form.receiptPrefix}/2026/001</p>
          </div>
          <div>
            <label className={labelCls}>Jatuh Tempo Default (Hari)</label>
            <input type="number" min={1} max={365} disabled={!isAdmin} value={form.defaultDueDays} onChange={(e) => setForm({ ...form, defaultDueDays: Number(e.target.value) })} className={`${inputCls} font-mono`} />
          </div>
          <div><label className={labelCls}>Nama Bank Pembayaran</label><input disabled={!isAdmin} value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} className={inputCls} /></div>
          <div><label className={labelCls}>Nomor Rekening</label><input disabled={!isAdmin} value={form.bankAccountNo} onChange={(e) => setForm({ ...form, bankAccountNo: e.target.value })} className={`${inputCls} font-mono`} /></div>
          <div><label className={labelCls}>Atas Nama Rekening</label><input disabled={!isAdmin} value={form.bankAccountHolder} onChange={(e) => setForm({ ...form, bankAccountHolder: e.target.value })} className={inputCls} /></div>
          <div><label className={labelCls}>Nama Penanda Tangan</label><input disabled={!isAdmin} value={form.signatoryName} onChange={(e) => setForm({ ...form, signatoryName: e.target.value })} className={inputCls} /></div>
          <div><label className={labelCls}>Jabatan Penanda Tangan</label><input disabled={!isAdmin} value={form.signatoryTitle} onChange={(e) => setForm({ ...form, signatoryTitle: e.target.value })} className={inputCls} /></div>
        </div>
        <div><label className={labelCls}>Catatan Default Invoice</label><textarea rows={2} disabled={!isAdmin} value={form.defaultNotes} onChange={(e) => setForm({ ...form, defaultNotes: e.target.value })} className={inputCls} /></div>
        <div><label className={labelCls}>Syarat &amp; Ketentuan</label><textarea rows={3} disabled={!isAdmin} value={form.termsText} onChange={(e) => setForm({ ...form, termsText: e.target.value })} className={inputCls} /></div>
        <label className="flex items-center gap-2 text-xs font-medium text-[#10243A]">
          <input type="checkbox" disabled={!isAdmin} checked={form.autoMarkOverdue} onChange={(e) => setForm({ ...form, autoMarkOverdue: e.target.checked })} />
          Tandai otomatis invoice melewati jatuh tempo sebagai JATUH TEMPO
        </label>
        {isAdmin && (
          <div className="flex justify-end pt-3 border-t border-slate-100">
            <button type="submit" disabled={saving} className={btnPrimary}>{saving ? 'Menyimpan...' : 'Simpan Pengaturan Invoice'}</button>
          </div>
        )}
      </form>
    </div>
  );
}
