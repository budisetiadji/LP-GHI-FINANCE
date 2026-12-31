import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none no-print">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-lg border shadow-sm text-sm transition-all ${
            t.type === 'success'
              ? 'bg-white border-emerald-200 text-[#10243A]'
              : t.type === 'error'
              ? 'bg-white border-red-200 text-[#10243A]'
              : 'bg-white border-slate-200 text-[#10243A]'
          }`}
        >
          {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />}
          {t.type === 'error' && <XCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />}
          {t.type === 'info' && <Info className="w-4 h-4 text-[#10243A] shrink-0 mt-0.5" />}
          <span className="flex-1 leading-snug">{t.text}</span>
          <button
            onClick={() => onDismiss(t.id)}
            className="text-slate-400 hover:text-slate-700 shrink-0 cursor-pointer"
            aria-label="Tutup notifikasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1827]/60 backdrop-blur-[1px] no-print">
      <div
        className={`w-full ${maxWidth} bg-white rounded-xl border border-slate-200 shadow-xl max-h-[90vh] flex flex-col overflow-hidden`}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200 bg-white shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#10243A] truncate">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-[#10243A] hover:bg-slate-100 rounded-lg transition-colors shrink-0 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5 flex-1">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Hapus',
  loading = false,
  danger = true,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  loading?: boolean;
  danger?: boolean;
}) {
  if (!open) return null;
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <div className="flex items-start gap-3 mb-5">
        <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${danger ? 'text-red-700' : 'text-amber-700'}`} />
        <p className="text-sm text-slate-700 leading-relaxed">{description}</p>
      </div>
      <div className="flex justify-end gap-2.5">
        <button
          onClick={onClose}
          disabled={loading}
          className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
        >
          Batal
        </button>
        <button
          onClick={onConfirm}
          disabled={loading}
          className={`px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors disabled:opacity-50 cursor-pointer ${
            danger ? 'bg-red-700 hover:bg-red-800' : 'bg-[#10243A] hover:bg-[#1A3654]'
          }`}
        >
          {loading ? 'Memproses...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function VoidModal({
  open,
  onClose,
  onConfirm,
  txLabel,
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
  txLabel: string;
  loading?: boolean;
}) {
  const [reason, setReason] = useState('');
  if (!open) return null;
  return (
    <Modal
      open={open}
      onClose={() => {
        setReason('');
        onClose();
      }}
      title="Pembatalan & Jurnal Koreksi"
      subtitle="Transaksi tidak akan dihapus permanen demi keamanan audit."
      maxWidth="max-w-md"
    >
      <p className="text-sm text-slate-700 mb-3">
        Membatalkan transaksi <span className="font-semibold text-[#10243A]">{txLabel}</span> akan
        mengembalikan saldo akun kas/bank serta membuat jurnal koreksi otomatis yang tercatat pada Audit Log.
      </p>
      <label className="block text-xs font-semibold text-[#10243A] mb-1.5">Alasan Pembatalan</label>
      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={3}
        placeholder="Contoh: Kesalahan input nominal atau duplikasi pencatatan..."
        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/50 focus:border-[#10243A]"
      />
      <div className="flex justify-end gap-2.5 mt-5">
        <button
          onClick={() => {
            setReason('');
            onClose();
          }}
          disabled={loading}
          className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
        >
          Tutup
        </button>
        <button
          onClick={() => {
            onConfirm(reason.trim() || 'Dibatalkan oleh petugas');
            setReason('');
          }}
          disabled={loading}
          className="px-4 py-2 text-sm font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg disabled:opacity-50 cursor-pointer"
        >
          {loading ? 'Membatalkan...' : 'Konfirmasi Batal'}
        </button>
      </div>
    </Modal>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#10243A]">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'default' | 'navy' | 'positive' | 'negative' | 'gold';
}) {
  const isNavy = tone === 'navy';
  return (
    <div
      className={`rounded-xl border p-4 sm:p-5 flex flex-col justify-between transition-colors ${
        isNavy
          ? 'bg-[#10243A] border-[#10243A] text-white'
          : 'bg-white border-slate-200 text-[#10243A]'
      }`}
    >
      <div className={`text-xs font-medium ${isNavy ? 'text-slate-300' : 'text-slate-500'}`}>
        {label}
      </div>
      <div
        className={`mt-2 text-lg sm:text-xl font-bold font-mono tabular-nums tracking-tight ${
          tone === 'positive'
            ? 'text-emerald-700'
            : tone === 'negative'
            ? 'text-red-700'
            : tone === 'gold'
            ? 'text-[#B08E22]'
            : isNavy
            ? 'text-white'
            : 'text-[#10243A]'
        }`}
      >
        {value}
      </div>
      {hint && (
        <div className={`mt-1.5 text-xs ${isNavy ? 'text-[#E7CC6B]' : 'text-slate-500'}`}>
          {hint}
        </div>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center">
      <h3 className="text-sm font-semibold text-[#10243A]">{title}</h3>
      <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingOverlay({ label = 'Memuat data...' }: { label?: string }) {
  return (
    <div className="min-h-[260px] flex flex-col items-center justify-center gap-3 text-slate-500">
      <div className="w-7 h-7 border-2 border-slate-200 border-t-[#10243A] rounded-full animate-spin" />
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
}

export function StatusText({ status }: { status: string }) {
  const s = status.toLowerCase();
  let cls = 'text-slate-600';
  let text = status;
  if (s === 'sah' || s === 'lunas' || s === 'dibayar' || s === 'aktif') {
    cls = 'text-emerald-700 font-semibold';
    if (s === 'sah') text = 'Sah';
    if (s === 'dibayar') text = 'Dibayar';
  } else if (s === 'cicilan' || s === 'belum_dibayar' || s === 'cuti' || s === 'koreksi') {
    cls = 'text-amber-700 font-semibold';
    if (s === 'belum_dibayar') text = 'Belum Dibayar';
    if (s === 'koreksi') text = 'Koreksi';
  } else if (s === 'dibatalkan' || s === 'belum bayar' || s === 'nonaktif') {
    cls = 'text-red-700 font-semibold';
    if (s === 'dibatalkan') text = 'Dibatalkan';
  } else if (s === 'lulus') {
    cls = 'text-[#10243A] font-semibold';
  }
  return <span className={`text-xs whitespace-nowrap ${cls}`}>{text}</span>;
}

export const inputCls =
  'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-[#10243A] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/40 focus:border-[#10243A] transition-colors';
export const labelCls = 'block text-xs font-semibold text-[#10243A] mb-1.5';
export const btnPrimary =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#10243A] hover:bg-[#1A3654] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50';
export const btnGold =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-[#10243A] bg-[#D4AF37] hover:bg-[#C39E2B] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50';
export const btnSecondary =
  'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#10243A] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50';
