import { createPortal } from 'react-dom';
import { Download, Printer, X } from 'lucide-react';
import {
  DEFAULT_LOGO_PATH,
  InstitutionSettings,
  Invoice,
  InvoicePayment,
  InvoiceSettings,
  formatRupiah,
  formatTanggal,
  invoiceStatusLabel,
  resolveEffectiveInvoiceStatus,
  safeExternalUrl,
  terbilangRupiah,
} from '../types';
import { downloadInvoicePDF, downloadInvoiceReceiptPDF } from '../utils/invoicePdf';

export function InvoiceStatusBadge({ status }: { status: string }) {
  const s = status.toUpperCase();
  let cls = 'text-slate-600';
  if (s === 'LUNAS') cls = 'text-emerald-700 font-bold';
  else if (s === 'DIBAYAR_SEBAGIAN' || s === 'DIBAYAR SEBAGIAN') cls = 'text-amber-700 font-bold';
  else if (s === 'BELUM_LUNAS' || s === 'BELUM LUNAS') cls = 'text-[#10243A] font-bold';
  else if (s === 'JATUH_TEMPO' || s === 'JATUH TEMPO' || s === 'DIBATALKAN') cls = 'text-red-700 font-bold';
  else if (s === 'DRAFT') cls = 'text-slate-500 font-semibold';
  return (
    <span className={`text-xs whitespace-nowrap tracking-wide ${cls}`}>
      {s.replace(/_/g, ' ')}
    </span>
  );
}

export function InvoicePrintModal({
  invoice,
  payments,
  settings,
  invSettings,
  onClose,
}: {
  invoice: Invoice | null;
  payments: InvoicePayment[];
  settings: InstitutionSettings;
  invSettings: InvoiceSettings;
  onClose: () => void;
}) {
  if (!invoice) return null;
  const logoSrc = safeExternalUrl(settings.logoUrl) || DEFAULT_LOGO_PATH;
  const status = resolveEffectiveInvoiceStatus(invoice);
  const sahPayments = payments.filter((p) => p.statusTransaksi === 'sah');
  const dense = invoice.items.length + sahPayments.length > 7;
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
              Pratinjau Invoice · {invoice.nomorInvoice}
            </div>
            <div className="text-[11px] text-slate-500">
              A4 Portrait · 210 mm × 297 mm · Margin 15 mm
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => void downloadInvoicePDF(invoice, payments, settings, invSettings)}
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

        {/* Scroll wrapper agar tetap responsif di layar kecil tanpa mengubah dimensi A4 */}
        <div className="print-scroll-wrap p-3 sm:p-6 overflow-x-auto">
          <div className="invoice-container shadow-lg">
            {/* Header Navy Blue (#10243A) + Gold (#D4AF37) */}
            <div className="print-keep-together bg-[#10243A] text-white px-5 py-4 border-b-[5px] border-[#D4AF37] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <img
                  src={logoSrc}
                  alt="Logo Grand Hospitality Institute"
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-full object-contain shrink-0"
                />
                <div className="min-w-0">
                  <h2 className="text-[15px] font-bold tracking-tight uppercase leading-tight truncate">
                    {settings.namaLembaga || 'GRAND HOSPITALITY INSTITUTE'}
                  </h2>
                  <p className="text-[10px] font-bold text-[#E7CC6B] mt-0.5 tracking-wide">
                    {settings.namaAplikasi || 'LP-GHI FINANCE'}
                  </p>
                  {settings.alamat && (
                    <p className="text-[9.5px] text-slate-200 mt-0.5 leading-snug truncate">
                      {settings.alamat}
                    </p>
                  )}
                  {contactLine && (
                    <p className="text-[9px] text-slate-300 mt-0.5 truncate">{contactLine}</p>
                  )}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[22px] font-extrabold tracking-widest leading-none text-white">
                  INVOICE
                </div>
                <div className="text-[11px] font-bold text-[#E7CC6B] mt-1.5 tracking-wide">
                  {invoice.nomorInvoice}
                </div>
                <div
                  className={`text-[9.5px] font-bold mt-1 tracking-wider uppercase ${
                    status === 'LUNAS'
                      ? 'text-emerald-300'
                      : status === 'JATUH_TEMPO' || status === 'DIBATALKAN'
                        ? 'text-red-300'
                        : 'text-slate-100'
                  }`}
                >
                  Status: {invoiceStatusLabel(status)}
                </div>
              </div>
            </div>

            {/* Body */}
            <div className={`${dense ? 'pt-4 space-y-3.5' : 'pt-6 space-y-5'} flex-1 flex flex-col`}>
              {/* Identitas Siswa & Metadata */}
              <div className="print-keep-together grid grid-cols-[1fr_76mm] gap-4 pb-4 border-b border-slate-200">
                <div className="space-y-0.5">
                  <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#B08E22]">
                    Tagihan Kepada
                  </div>
                  <div className="text-[14px] font-bold text-[#10243A] leading-snug">
                    {invoice.studentNama}
                  </div>
                  <div className="text-[10.5px] text-slate-600">
                    NIS: <span className="font-semibold text-[#10243A]">{invoice.studentNis || '-'}</span>
                  </div>
                  <div className="text-[10.5px] text-slate-600">Program: {invoice.program || '-'}</div>
                  <div className="text-[10.5px] text-slate-600">Angkatan: {invoice.angkatan || '-'}</div>
                  {invoice.studentWhatsapp && (
                    <div className="text-[10.5px] text-slate-600">WhatsApp: {invoice.studentWhatsapp}</div>
                  )}
                </div>

                <div className="bg-[#F4F6F9] border border-slate-200 rounded-md px-3.5 py-2.5 space-y-1.5 text-[10.5px] self-start">
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500">Tanggal Penerbitan</span>
                    <span className="font-bold text-[#10243A] whitespace-nowrap">
                      {formatTanggal(invoice.tanggalInvoice)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500">Tanggal Jatuh Tempo</span>
                    <span className="font-bold text-[#10243A] whitespace-nowrap">
                      {formatTanggal(invoice.tanggalJatuhTempo)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500">Petugas Penerbit</span>
                    <span className="font-bold text-[#10243A] truncate max-w-[130px]">
                      {invoice.dibuatOleh || invSettings.signatoryName || settings.namaBendahara}
                    </span>
                  </div>
                </div>
              </div>

              {/* Tabel Rincian Tagihan */}
              <table className="w-full text-[10.5px] border-collapse border border-slate-200">
                <thead>
                  <tr className="bg-[#10243A] text-white">
                    <th className={`${dense ? 'py-1.5' : 'py-2'} px-2.5 text-center w-9 border border-[#10243A]`}>
                      No
                    </th>
                    <th className={`${dense ? 'py-1.5' : 'py-2'} px-2.5 text-left border border-[#10243A]`}>
                      Deskripsi Tagihan
                    </th>
                    <th className={`${dense ? 'py-1.5' : 'py-2'} px-2 text-center w-11 border border-[#10243A]`}>
                      Qty
                    </th>
                    <th className={`${dense ? 'py-1.5' : 'py-2'} px-2.5 text-right w-28 border border-[#10243A]`}>
                      Harga
                    </th>
                    <th className={`${dense ? 'py-1.5' : 'py-2'} px-2.5 text-right w-24 border border-[#10243A]`}>
                      Diskon
                    </th>
                    <th className={`${dense ? 'py-1.5' : 'py-2'} px-2.5 text-right w-28 border border-[#10243A]`}>
                      Subtotal
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.items.map((item, idx) => (
                    <tr key={item.id || idx} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                      <td className={`${dense ? 'py-1.5' : 'py-2'} px-2.5 text-center text-slate-500 border border-slate-200`}>
                        {idx + 1}
                      </td>
                      <td className={`${dense ? 'py-1.5' : 'py-2'} px-2.5 font-medium text-[#10243A] border border-slate-200`}>
                        {item.deskripsi}
                      </td>
                      <td className={`${dense ? 'py-1.5' : 'py-2'} px-2 text-center tabular-nums border border-slate-200`}>
                        {item.qty}
                      </td>
                      <td className={`${dense ? 'py-1.5' : 'py-2'} px-2.5 text-right tabular-nums border border-slate-200 whitespace-nowrap`}>
                        {formatRupiah(item.harga)}
                      </td>
                      <td className={`${dense ? 'py-1.5' : 'py-2'} px-2.5 text-right tabular-nums text-red-700 border border-slate-200 whitespace-nowrap`}>
                        {formatRupiah(item.diskon)}
                      </td>
                      <td className={`${dense ? 'py-1.5' : 'py-2'} px-2.5 text-right tabular-nums font-bold text-[#10243A] border border-slate-200 whitespace-nowrap`}>
                        {formatRupiah(item.subtotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Terbilang / Info Rekening & Ringkasan Total */}
              <div className="print-keep-together grid grid-cols-[92mm_1fr] gap-5 items-start">
                <div className="space-y-2.5">
                  <div>
                    <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#B08E22]">
                      Terbilang
                    </div>
                    <p className="text-[10.5px] italic text-[#10243A] mt-0.5 leading-snug">
                      {terbilangRupiah(invoice.totalTagihan)}
                    </p>
                  </div>
                  <div className="bg-[#F4F6F9] border border-slate-200 rounded-md px-3.5 py-2.5 text-[10px] space-y-0.5">
                    <div className="font-bold text-[#10243A] uppercase tracking-wider text-[9px] mb-1">
                      Informasi Rekening Pembayaran
                    </div>
                    <div className="text-slate-600">
                      Bank: <span className="font-semibold text-[#10243A]">{invSettings.bankName || settings.bankUtama || '-'}</span>
                    </div>
                    <div className="text-slate-600">
                      No. Rek: <span className="font-semibold text-[#10243A] tabular-nums">{invSettings.bankAccountNo || settings.nomorRekening || '-'}</span>
                    </div>
                    <div className="text-slate-600">
                      Atas Nama: <span className="font-semibold text-[#10243A]">{invSettings.bankAccountHolder || settings.atasNamaRekening || '-'}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 text-[10.5px]">
                  <div className="flex justify-between px-1 py-0.5">
                    <span className="text-slate-600">Total Biaya</span>
                    <span className="tabular-nums font-bold text-[#10243A]">
                      {formatRupiah(invoice.totalBiaya)}
                    </span>
                  </div>
                  {invoice.diskon > 0 && (
                    <div className="flex justify-between px-1 py-0.5">
                      <span className="text-slate-600">Diskon</span>
                      <span className="tabular-nums font-bold text-red-700">
                        - {formatRupiah(invoice.diskon)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between items-center py-2 px-3 bg-[#10243A] text-white rounded font-bold text-[11.5px]">
                    <span>TOTAL TAGIHAN</span>
                    <span className="tabular-nums">{formatRupiah(invoice.totalTagihan)}</span>
                  </div>
                  <div className="flex justify-between px-1 pt-1">
                    <span className="text-slate-600">Total Pembayaran</span>
                    <span className="tabular-nums font-bold text-emerald-700">
                      {formatRupiah(invoice.totalPembayaran)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-2 px-3 bg-[#F4F6F9] border border-slate-200 rounded font-bold text-[11.5px] text-[#10243A]">
                    <span>SISA TAGIHAN</span>
                    <span className="tabular-nums">{formatRupiah(invoice.sisaTagihan)}</span>
                  </div>
                </div>
              </div>

              {/* Riwayat Pembayaran Sah */}
              {sahPayments.length > 0 && (
                <div className="print-keep-together">
                  <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#10243A] mb-1.5">
                    Riwayat Pembayaran Sah
                  </div>
                  <table className="w-full text-[10px] border-collapse border border-slate-200">
                    <thead>
                      <tr className="bg-[#1A3654] text-white">
                        <th className="py-1.5 px-2.5 text-left border border-[#1A3654]">No. Kwitansi</th>
                        <th className="py-1.5 px-2.5 text-left border border-[#1A3654]">Tanggal</th>
                        <th className="py-1.5 px-2.5 text-left border border-[#1A3654]">Metode</th>
                        <th className="py-1.5 px-2.5 text-left border border-[#1A3654]">Akun</th>
                        <th className="py-1.5 px-2.5 text-right border border-[#1A3654]">Nominal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sahPayments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-1.5 px-2.5 border border-slate-200 whitespace-nowrap font-medium">
                            {p.nomorKwitansi}
                          </td>
                          <td className="py-1.5 px-2.5 border border-slate-200 whitespace-nowrap">
                            {formatTanggal(p.tanggalPembayaran)}
                          </td>
                          <td className="py-1.5 px-2.5 border border-slate-200">{p.metode}</td>
                          <td className="py-1.5 px-2.5 border border-slate-200">{p.akunNama}</td>
                          <td className="py-1.5 px-2.5 text-right tabular-nums font-bold border border-slate-200 whitespace-nowrap">
                            {formatRupiah(p.nominal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Catatan & Status Pembatalan */}
              {(invoice.catatan || invSettings.defaultNotes) && (
                <div className="print-keep-together text-[10px] text-slate-600 pt-2 border-t border-slate-200 leading-relaxed">
                  <span className="font-bold text-[#10243A]">Catatan: </span>
                  {invoice.catatan || invSettings.defaultNotes}
                </div>
              )}

              {invoice.status === 'DIBATALKAN' && invoice.alasanBatal && (
                <div className="print-keep-together px-3.5 py-2 bg-red-50 border border-red-200 rounded text-[10px] text-red-800">
                  <strong>DIBATALKAN:</strong> {invoice.alasanBatal}
                </div>
              )}

              {/* Tanda Tangan & Footer di bagian bawah halaman A4 */}
              <div className="mt-auto pt-4 space-y-4">
                <div className="print-keep-together flex justify-end">
                  <div className="text-center text-[10.5px] text-slate-600 w-[56mm]">
                    <p>Hormat kami,</p>
                    <p className="font-bold text-[#10243A]">
                      {invSettings.signatoryTitle || 'Petugas Keuangan'}
                    </p>
                    <div className="h-14" />
                    <p className="font-bold text-[#10243A] border-t border-[#10243A] pt-1">
                      {invoice.dibuatOleh || invSettings.signatoryName || settings.namaBendahara}
                    </p>
                  </div>
                </div>

                <div className="print-keep-together pt-2 border-t border-slate-200 flex items-center justify-between gap-4 text-[9.5px] text-slate-400">
                  <span>{settings.subjudul || 'Grand Hospitality Institute – Financial Management System'}</span>
                  <span>Dokumen resmi {settings.namaAplikasi || 'LP-GHI FINANCE'}</span>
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

export function InvoiceReceiptPrintModal({
  payment,
  invoice,
  settings,
  invSettings,
  onClose,
}: {
  payment: InvoicePayment | null;
  invoice?: Invoice;
  settings: InstitutionSettings;
  invSettings: InvoiceSettings;
  onClose: () => void;
}) {
  if (!payment) return null;
  const logoSrc = safeExternalUrl(settings.logoUrl) || DEFAULT_LOGO_PATH;
  const sisa = payment.sisaSetelahBayar ?? invoice?.sisaTagihan ?? 0;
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
              Kwitansi Pembayaran · {payment.nomorKwitansi}
            </div>
            <div className="text-[11px] text-slate-500">
              A4 Portrait · 210 mm × 297 mm · Margin 15 mm
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => void downloadInvoiceReceiptPDF(payment, invoice, settings, invSettings)}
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
                  className="w-14 h-14 rounded-full object-contain shrink-0"
                />
                <div className="min-w-0">
                  <h2 className="text-[15px] font-bold uppercase tracking-tight leading-tight truncate">
                    {settings.namaLembaga || 'GRAND HOSPITALITY INSTITUTE'}
                  </h2>
                  <p className="text-[10px] text-[#E7CC6B] font-bold mt-0.5 tracking-wide">
                    KWITANSI PEMBAYARAN RESMI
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
                <div className="text-[20px] font-extrabold tracking-widest leading-none text-white">
                  KWITANSI
                </div>
                <div className="text-[11px] font-bold text-[#E7CC6B] mt-1.5">
                  {payment.nomorKwitansi}
                </div>
                {payment.statusTransaksi === 'dibatalkan' ? (
                  <div className="text-[9.5px] font-bold text-red-300 mt-1">STATUS: DIBATALKAN</div>
                ) : (
                  <div className="text-[9.5px] font-semibold text-[#E7CC6B] mt-1">
                    Ref: {payment.nomorInvoice}
                  </div>
                )}
              </div>
            </div>

            {/* Body */}
            <div className="pt-7 space-y-6 flex-1 flex flex-col">
              <div className="print-keep-together divide-y divide-slate-200 border-b border-slate-200 text-[11.5px]">
                {[
                  ['Nomor Kwitansi', payment.nomorKwitansi, true],
                  ['Nomor Invoice', payment.nomorInvoice, false],
                  ['Tanggal Pembayaran', formatTanggal(payment.tanggalPembayaran), false],
                  ['Nama Siswa', `${payment.studentNama} (NIS: ${payment.studentNis || '-'})`, true],
                  ['Program Pelatihan', `${payment.program || '-'} · Angkatan ${payment.angkatan || '-'}`, false],
                  ['Metode Pembayaran', `${payment.metode} (${payment.akunNama})`, false],
                  ['Keterangan', payment.keterangan || '-', false],
                  ['Sisa Tagihan Invoice', formatRupiah(sisa), true],
                  ['Petugas Penerima', payment.petugas || invSettings.signatoryName || settings.namaBendahara || '-', false],
                ].map(([label, value, bold]) => (
                  <div key={String(label)} className="grid grid-cols-[52mm_1fr] py-2.5 gap-3">
                    <span className="font-bold text-slate-600">{label}</span>
                    <span className={`text-[#10243A] ${bold ? 'font-bold tabular-nums' : ''}`}>
                      {value}
                    </span>
                  </div>
                ))}
              </div>

              {/* Box Nominal Utama Navy & Gold */}
              <div className="print-keep-together bg-[#10243A] text-white rounded-lg border-l-[6px] border-[#D4AF37] px-5 py-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#E7CC6B]">
                    Nominal Pembayaran Diterima
                  </div>
                  <div className="text-[22px] font-bold tabular-nums mt-0.5 leading-tight">
                    {formatRupiah(payment.nominal)}
                  </div>
                </div>
                <div className="text-[10.5px] italic text-slate-200 text-right max-w-[80mm] leading-snug">
                  {terbilangRupiah(payment.nominal)}
                </div>
              </div>

              {payment.statusTransaksi === 'dibatalkan' && payment.alasanBatal && (
                <div className="print-keep-together p-3 bg-red-50 border border-red-200 rounded-md text-[10.5px] text-red-800">
                  <strong>Alasan pembatalan:</strong> {payment.alasanBatal}
                </div>
              )}

              {/* Tanda Tangan & Footer */}
              <div className="mt-auto pt-8 space-y-6">
                <div className="print-keep-together grid grid-cols-2 gap-10 text-center text-[10.5px] text-slate-600">
                  <div>
                    <p>Penyetor / Siswa,</p>
                    <div className="h-16" />
                    <p className="font-bold text-[#10243A] border-t border-[#10243A] pt-1 inline-block w-[56mm]">
                      {payment.studentNama}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] mb-0.5">{formatTanggal(payment.tanggalPembayaran)}</p>
                    <p>Petugas Keuangan,</p>
                    <div className="h-12" />
                    <p className="font-bold text-[#10243A] border-t border-[#10243A] pt-1 inline-block w-[56mm]">
                      {payment.petugas || invSettings.signatoryName || settings.namaBendahara}
                    </p>
                  </div>
                </div>

                <div className="print-keep-together bg-[#F4F6F9] rounded-md px-4 py-2.5 text-center text-[9.5px] text-slate-600">
                  Catatan: Kwitansi ini adalah bukti pembayaran sah yang diterbitkan secara elektronik oleh sistem keuangan LP-GHI FINANCE.
                </div>

                <div className="print-keep-together pt-2 border-t border-slate-200 flex items-center justify-between gap-4 text-[9.5px] text-slate-400">
                  <span>{settings.subjudul || 'Grand Hospitality Institute – Financial Management System'}</span>
                  <span>Sah apabila tercatat di sistem {settings.namaAplikasi || 'LP-GHI FINANCE'}</span>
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
