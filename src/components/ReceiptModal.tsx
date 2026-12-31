import { createPortal } from 'react-dom';
import { Download, Printer, X } from 'lucide-react';
import {
  DEFAULT_LOGO_PATH,
  InstitutionSettings,
  formatRupiah,
  formatTanggal,
  safeExternalUrl,
  terbilangRupiah,
} from '../types';
import { downloadGeneralReceiptPDF } from '../utils/invoicePdf';

export interface ReceiptData {
  judul: string;
  nomor: string;
  tanggal: string;
  pihakLabel: string;
  pihakNama: string;
  pihakSub?: string;
  kategori: string;
  keterangan: string;
  metode: string;
  akun: string;
  nominal: number;
  petugas: string;
  status: 'sah' | 'dibatalkan';
  alasanBatal?: string;
}

export function ReceiptModal({
  receipt,
  settings,
  onClose,
}: {
  receipt: ReceiptData | null;
  settings: InstitutionSettings;
  onClose: () => void;
}) {
  if (!receipt) return null;
  const logoSrc = safeExternalUrl(settings.logoUrl) || DEFAULT_LOGO_PATH;
  const contactLine = [settings.telepon && settings.telepon !== '-' ? `WA/Telp: ${settings.telepon}` : '', settings.email]
    .filter(Boolean)
    .join(' · ');

  return createPortal(
    <div className="print-modal-root fixed inset-0 z-50 flex items-start justify-center p-2 sm:p-5 bg-[#0A1827]/75 overflow-y-auto">
      <div className="print-modal-shell w-full max-w-[920px] bg-slate-200 rounded-xl shadow-2xl overflow-hidden my-2">
        {/* Toolbar Preview (Disembunyikan saat cetak) */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-[#F4F6F9] border-b border-slate-300 no-print">
          <div>
            <div className="text-sm font-bold text-[#10243A]">
              Pratinjau Dokumen · {receipt.nomor}
            </div>
            <div className="text-[11px] text-slate-500">
              A4 Portrait · 210 mm × 297 mm · Margin 15 mm
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => void downloadGeneralReceiptPDF(receipt, settings)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#10243A] bg-[#D4AF37] hover:bg-[#C39E2B] rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#10243A] hover:bg-[#1A3654] rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-[#10243A] rounded-lg hover:bg-slate-200/70 cursor-pointer"
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="print-scroll-wrap p-3 sm:p-6 overflow-x-auto">
          <div className="invoice-container shadow-lg">
            {/* Header Navy Blue (#10243A) + Gold (#D4AF37) */}
            <div className="print-keep-together bg-[#10243A] text-white px-5 py-4 border-b-[5px] border-[#D4AF37] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <img
                  src={logoSrc}
                  alt="Logo Grand Hospitality Institute"
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 object-contain rounded-full shrink-0"
                />
                <div className="min-w-0">
                  <h2 className="text-[15px] font-bold uppercase tracking-tight leading-tight truncate">
                    {settings.namaLembaga || 'GRAND HOSPITALITY INSTITUTE'}
                  </h2>
                  <p className="text-[10px] font-bold text-[#E7CC6B] mt-0.5 tracking-wide">
                    {settings.namaAplikasi || 'LP-GHI FINANCE'}
                  </p>
                  {settings.alamat && (
                    <p className="text-[9.5px] text-slate-200 mt-0.5 truncate">{settings.alamat}</p>
                  )}
                  {contactLine && (
                    <p className="text-[9px] text-slate-300 mt-0.5 truncate">{contactLine}</p>
                  )}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[17px] font-extrabold tracking-wide leading-tight uppercase text-white">
                  {receipt.judul}
                </div>
                <div className="text-[11px] font-bold text-[#E7CC6B] mt-1">
                  No: {receipt.nomor}
                </div>
                <div
                  className={`text-[9.5px] font-bold mt-1 ${
                    receipt.status === 'dibatalkan' ? 'text-red-300' : 'text-slate-100'
                  }`}
                >
                  {receipt.status === 'dibatalkan' ? 'STATUS: DIBATALKAN' : formatTanggal(receipt.tanggal)}
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="pt-7 space-y-6 flex-1 flex flex-col">
              <div className="print-keep-together divide-y divide-slate-200 border-b border-slate-200 text-[11.5px]">
                <div className="grid grid-cols-[52mm_1fr] gap-3 py-2.5">
                  <span className="font-bold text-slate-600">Tanggal Transaksi</span>
                  <span className="text-[#10243A]">{formatTanggal(receipt.tanggal)}</span>
                </div>
                <div className="grid grid-cols-[52mm_1fr] gap-3 py-2.5">
                  <span className="font-bold text-slate-600">{receipt.pihakLabel}</span>
                  <span className="font-bold text-[#10243A]">
                    {receipt.pihakNama}
                    {receipt.pihakSub ? (
                      <span className="block text-[10px] font-normal text-slate-500 mt-0.5">
                        {receipt.pihakSub}
                      </span>
                    ) : null}
                  </span>
                </div>
                <div className="grid grid-cols-[52mm_1fr] gap-3 py-2.5">
                  <span className="font-bold text-slate-600">Kategori</span>
                  <span className="text-[#10243A]">{receipt.kategori}</span>
                </div>
                <div className="grid grid-cols-[52mm_1fr] gap-3 py-2.5">
                  <span className="font-bold text-slate-600">Untuk Keperluan</span>
                  <span className="text-[#10243A]">{receipt.keterangan || '-'}</span>
                </div>
                <div className="grid grid-cols-[52mm_1fr] gap-3 py-2.5">
                  <span className="font-bold text-slate-600">Metode & Akun</span>
                  <span className="text-[#10243A]">
                    {receipt.metode} · {receipt.akun}
                  </span>
                </div>
                <div className="grid grid-cols-[52mm_1fr] gap-3 py-2.5">
                  <span className="font-bold text-slate-600">Petugas</span>
                  <span className="text-[#10243A]">{receipt.petugas || settings.namaBendahara || '-'}</span>
                </div>
              </div>

              <div className="print-keep-together bg-[#10243A] text-white rounded-lg border-l-[6px] border-[#D4AF37] px-5 py-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#E7CC6B]">
                    Jumlah Uang
                  </div>
                  <div className="text-[22px] font-bold tabular-nums mt-0.5 leading-tight">
                    {formatRupiah(receipt.nominal)}
                  </div>
                </div>
                <div className="text-[10.5px] italic text-slate-200 text-right max-w-[80mm] leading-snug">
                  {terbilangRupiah(receipt.nominal)}
                </div>
              </div>

              {receipt.status === 'dibatalkan' && receipt.alasanBatal && (
                <div className="print-keep-together p-3 bg-red-50 border border-red-200 rounded-md text-[10.5px] text-red-800">
                  <strong>Alasan pembatalan:</strong> {receipt.alasanBatal}
                </div>
              )}

              <div className="mt-auto pt-8 space-y-6">
                <div className="print-keep-together grid grid-cols-2 gap-10 text-center text-[10.5px] text-slate-600">
                  <div>
                    <p>Penerima / Penyetor,</p>
                    <div className="h-16" />
                    <p className="font-bold text-[#10243A] border-t border-[#10243A] pt-1 inline-block w-[56mm]">
                      {receipt.pihakNama}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] mb-0.5">{formatTanggal(receipt.tanggal)}</p>
                    <p>Petugas Keuangan,</p>
                    <div className="h-12" />
                    <p className="font-bold text-[#10243A] border-t border-[#10243A] pt-1 inline-block w-[56mm]">
                      {receipt.petugas || settings.namaBendahara}
                    </p>
                  </div>
                </div>

                <div className="print-keep-together pt-2 border-t border-slate-200 flex items-center justify-between gap-4 text-[9.5px] text-slate-400">
                  <span>{settings.subjudul || 'Grand Hospitality Institute – Financial Management System'}</span>
                  <span>Sah apabila tercatat pada sistem {settings.namaAplikasi || 'LP-GHI FINANCE'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
