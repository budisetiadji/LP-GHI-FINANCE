import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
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
import type { ReceiptData } from '../components/ReceiptModal';

// Spesifikasi Cetak Standar LP-GHI FINANCE: A4 Portrait (210 × 297 mm), Margin 15 mm
const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 15;
const CONTENT_W = PAGE_W - MARGIN * 2; // 180 mm
const CONTENT_BOTTOM = PAGE_H - MARGIN; // 282 mm

const NAVY: [number, number, number] = [16, 36, 58]; // #10243A
const NAVY_ALT: [number, number, number] = [26, 54, 84]; // #1A3654
const GOLD: [number, number, number] = [212, 175, 55]; // #D4AF37
const GOLD_LIGHT: [number, number, number] = [231, 204, 107]; // #E7CC6B
const GOLD_DARK: [number, number, number] = [176, 142, 34]; // #B08E22
const CANVAS: [number, number, number] = [244, 246, 249]; // #F4F6F9
const BORDER: [number, number, number] = [226, 232, 240]; // #E2E8F0
const MUTED: [number, number, number] = [71, 85, 105]; // #475569
const LIGHT_MUTED: [number, number, number] = [148, 163, 184]; // #94A3B8
const EMERALD: [number, number, number] = [4, 120, 87]; // #047857
const RED: [number, number, number] = [185, 28, 28]; // #B91C1C
const RED_BG: [number, number, number] = [254, 242, 242]; // #FEF2F2
const RED_BORDER: [number, number, number] = [254, 202, 202]; // #FECACA

function getLastAutoTableY(pdf: jsPDF, fallback: number): number {
  return (pdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? fallback;
}

async function fetchAsPngDataUrl(src: string): Promise<string | null> {
  try {
    const res = await fetch(src, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objectUrl;
      });
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      const ratio = Math.min(size / img.width, size / img.height);
      const dw = img.width * ratio;
      const dh = img.height * ratio;
      ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
      return canvas.toDataURL('image/png');
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}

async function loadLogoDataUrl(settings: InstitutionSettings): Promise<string | null> {
  const custom = safeExternalUrl(settings.logoUrl);
  if (custom) {
    const loaded = await fetchAsPngDataUrl(custom);
    if (loaded) return loaded;
  }
  return fetchAsPngDataUrl(DEFAULT_LOGO_PATH);
}

function drawDocumentHeader(
  pdf: jsPDF,
  logoDataUrl: string | null,
  opts: {
    institutionName: string;
    subtitleLine: string;
    address: string;
    contactLine: string;
    rightTitle: string;
    rightNumber: string;
    rightMeta?: string;
    rightMetaColor?: [number, number, number];
    height?: number;
  }
): number {
  const headerH = opts.height ?? 29;

  // Boxed Navy header inside 15mm margins (matches HTML preview 1-to-1)
  pdf.setFillColor(...NAVY);
  pdf.rect(MARGIN, MARGIN, CONTENT_W, headerH, 'F');
  pdf.setFillColor(...GOLD);
  pdf.rect(MARGIN, MARGIN + headerH, CONTENT_W, 1.4, 'F');

  const textLeftX = logoDataUrl ? MARGIN + 24 : MARGIN + 6;
  if (logoDataUrl) {
    pdf.addImage(logoDataUrl, 'PNG', MARGIN + 5, MARGIN + (headerH - 16) / 2, 16, 16, undefined, 'FAST');
  }

  // Left institution identity (clamped width to avoid overlapping right title)
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  const nameLines = pdf.splitTextToSize(opts.institutionName.toUpperCase(), 96);
  pdf.text(nameLines[0] || '', textLeftX, MARGIN + 9);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.5);
  pdf.setTextColor(...GOLD_LIGHT);
  pdf.text(opts.subtitleLine, textLeftX, MARGIN + 13.8);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.setTextColor(226, 232, 240);
  if (opts.address) {
    const addrLine = pdf.splitTextToSize(opts.address, 96)[0] || '';
    pdf.text(addrLine, textLeftX, MARGIN + 18.8);
  }
  if (opts.contactLine) {
    const contactClamped = pdf.splitTextToSize(opts.contactLine, 96)[0] || '';
    pdf.text(contactClamped, textLeftX, MARGIN + 23.2);
  }

  // Right document title & number
  const rx = PAGE_W - MARGIN - 6;
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(opts.rightTitle.length > 10 ? 13 : 18);
  pdf.text(opts.rightTitle, rx, MARGIN + 11, { align: 'right' });

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(...GOLD_LIGHT);
  pdf.text(opts.rightNumber, rx, MARGIN + 17.5, { align: 'right' });

  if (opts.rightMeta) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.5);
    pdf.setTextColor(...(opts.rightMetaColor ?? [241, 245, 249]));
    pdf.text(opts.rightMeta, rx, MARGIN + 22.8, { align: 'right' });
  }

  return MARGIN + headerH + 1.4;
}

function drawDocumentFooter(pdf: jsPDF, leftText: string, rightText: string): void {
  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    pdf.setDrawColor(...BORDER);
    pdf.setLineWidth(0.3);
    pdf.line(MARGIN, CONTENT_BOTTOM - 6.5, PAGE_W - MARGIN, CONTENT_BOTTOM - 6.5);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.2);
    pdf.setTextColor(...LIGHT_MUTED);
    pdf.text(leftText, MARGIN, CONTENT_BOTTOM - 2);
    const pageSuffix = totalPages > 1 ? ` · Hal. ${p}/${totalPages}` : '';
    pdf.text(`${rightText}${pageSuffix}`, PAGE_W - MARGIN, CONTENT_BOTTOM - 2, { align: 'right' });
  }
}

export async function downloadInvoicePDF(
  invoice: Invoice,
  payments: InvoicePayment[],
  settings: InstitutionSettings,
  invSettings: InvoiceSettings
): Promise<void> {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const logoDataUrl = await loadLogoDataUrl(settings);
  const status = resolveEffectiveInvoiceStatus(invoice);
  const sahPayments = payments.filter((p) => p.statusTransaksi === 'sah');

  const contactLine = [settings.telepon && settings.telepon !== '-' ? `WA/Telp: ${settings.telepon}` : '', settings.email]
    .filter(Boolean)
    .join(' · ');

  const headerBottomY = drawDocumentHeader(pdf, logoDataUrl, {
    institutionName: settings.namaLembaga || 'GRAND HOSPITALITY INSTITUTE',
    subtitleLine: settings.namaAplikasi || 'LP-GHI FINANCE',
    address: settings.alamat || '',
    contactLine,
    rightTitle: 'INVOICE',
    rightNumber: invoice.nomorInvoice,
    rightMeta: `STATUS: ${invoiceStatusLabel(status).toUpperCase()}`,
    rightMetaColor:
      status === 'LUNAS'
        ? [110, 231, 183]
        : status === 'JATUH_TEMPO' || status === 'DIBATALKAN'
          ? [252, 165, 165]
          : [241, 245, 249],
    height: 29,
  });

  // Compact vertical rhythm when invoice has many items or payment rows so it stays on 1 A4 page
  const dense = invoice.items.length + sahPayments.length > 7;
  let cursorY = headerBottomY + (dense ? 5 : 7);

  // Student Info (left)
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.5);
  pdf.setTextColor(...GOLD_DARK);
  pdf.text('TAGIHAN KEPADA', MARGIN, cursorY);

  pdf.setFontSize(11);
  pdf.setTextColor(...NAVY);
  pdf.text(invoice.studentNama, MARGIN, cursorY + 5.2);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.2);
  pdf.setTextColor(...MUTED);
  pdf.text(`NIS: ${invoice.studentNis || '-'}`, MARGIN, cursorY + 10);
  pdf.text(`Program: ${invoice.program || '-'}`, MARGIN, cursorY + 14.3);
  pdf.text(`Angkatan: ${invoice.angkatan || '-'}`, MARGIN, cursorY + 18.6);
  if (invoice.studentWhatsapp) {
    pdf.text(`WhatsApp: ${invoice.studentWhatsapp}`, MARGIN, cursorY + 22.9);
  }

  // Meta card (right)
  const metaW = 76;
  const metaX = PAGE_W - MARGIN - metaW;
  const metaH = 22.5;
  pdf.setFillColor(...CANVAS);
  pdf.setDrawColor(...BORDER);
  pdf.setLineWidth(0.25);
  pdf.roundedRect(metaX, cursorY - 2, metaW, metaH, 1.5, 1.5, 'FD');

  pdf.setFontSize(7.9);
  const metaRows: [string, string][] = [
    ['Tanggal Penerbitan', formatTanggal(invoice.tanggalInvoice)],
    ['Tanggal Jatuh Tempo', formatTanggal(invoice.tanggalJatuhTempo)],
    ['Petugas Penerbit', (invoice.dibuatOleh || invSettings.signatoryName || settings.namaBendahara || '-').slice(0, 22)],
  ];
  metaRows.forEach(([label, val], idx) => {
    const ry = cursorY + 3.2 + idx * 6.2;
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(...MUTED);
    pdf.text(label, metaX + 3.5, ry);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(...NAVY);
    pdf.text(val, metaX + metaW - 3.5, ry, { align: 'right' });
  });

  cursorY += invoice.studentWhatsapp ? 26.5 : 23;
  pdf.setDrawColor(...BORDER);
  pdf.setLineWidth(0.3);
  pdf.line(MARGIN, cursorY, PAGE_W - MARGIN, cursorY);
  cursorY += dense ? 4 : 6;

  // Rincian Tagihan Table
  const itemRows = invoice.items.map((item, idx) => [
    String(idx + 1),
    item.deskripsi,
    String(item.qty),
    formatRupiah(item.harga),
    formatRupiah(item.diskon),
    formatRupiah(item.subtotal),
  ]);

  autoTable(pdf, {
    startY: cursorY,
    head: [['No', 'Deskripsi Tagihan', 'Qty', 'Harga', 'Diskon', 'Subtotal']],
    body: itemRows,
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontSize: dense ? 7.8 : 8.2,
      fontStyle: 'bold',
      cellPadding: dense ? 2.2 : 2.8,
      halign: 'left',
    },
    styles: {
      font: 'helvetica',
      fontSize: dense ? 7.8 : 8.2,
      cellPadding: dense ? 2 : 2.6,
      textColor: NAVY,
      lineColor: BORDER,
      lineWidth: 0.2,
      overflow: 'linebreak',
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 12, halign: 'center' },
      3: { cellWidth: 32, halign: 'right' },
      4: { cellWidth: 26, halign: 'right', textColor: RED },
      5: { cellWidth: 34, halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: { fillColor: [250, 251, 253] },
    margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: MARGIN + 8 },
    theme: 'grid',
    didParseCell: (data) => {
      if (data.section === 'head' && (data.column.index === 0 || data.column.index === 2)) {
        data.cell.styles.halign = 'center';
      } else if (data.section === 'head' && data.column.index >= 3) {
        data.cell.styles.halign = 'right';
      }
    },
  });

  const tableEndY = getLastAutoTableY(pdf, cursorY + 30) + (dense ? 5 : 7);

  // Guard: keep Totals + Terbilang + Bank block intact on one page
  if (tableEndY + 42 > CONTENT_BOTTOM - 10) {
    pdf.addPage();
    cursorY = MARGIN;
  } else {
    cursorY = tableEndY;
  }

  // Left column: Terbilang & Bank Info
  const leftW = 92;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.5);
  pdf.setTextColor(...GOLD_DARK);
  pdf.text('TERBILANG', MARGIN, cursorY + 3);
  pdf.setFont('helvetica', 'italic');
  pdf.setFontSize(8);
  pdf.setTextColor(...NAVY);
  const terbilangLines = pdf.splitTextToSize(terbilangRupiah(invoice.totalTagihan), leftW);
  pdf.text(terbilangLines, MARGIN, cursorY + 7.5);

  const bankY = cursorY + 10.5 + terbilangLines.length * 3.8;
  const bankH = 21.5;
  pdf.setFillColor(...CANVAS);
  pdf.setDrawColor(...BORDER);
  pdf.setLineWidth(0.25);
  pdf.roundedRect(MARGIN, bankY, leftW, bankH, 1.5, 1.5, 'FD');

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.3);
  pdf.setTextColor(...NAVY);
  pdf.text('INFORMASI REKENING PEMBAYARAN', MARGIN + 3.5, bankY + 5);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.8);
  pdf.setTextColor(...MUTED);
  pdf.text(`Bank: ${invSettings.bankName || settings.bankUtama || '-'}`, MARGIN + 3.5, bankY + 10);
  pdf.text(`No. Rek: ${invSettings.bankAccountNo || settings.nomorRekening || '-'}`, MARGIN + 3.5, bankY + 14.5);
  pdf.text(`Atas Nama: ${invSettings.bankAccountHolder || settings.atasNamaRekening || '-'}`, MARGIN + 3.5, bankY + 19);

  // Right column: Summary totals
  const sumW = 78;
  const sumX = PAGE_W - MARGIN - sumW;
  let sy = cursorY + 3;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.2);
  pdf.setTextColor(...MUTED);
  pdf.text('Total Biaya', sumX + 1, sy);
  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(...NAVY);
  pdf.text(formatRupiah(invoice.totalBiaya), PAGE_W - MARGIN - 1, sy, { align: 'right' });
  sy += 5.2;

  if (invoice.diskon > 0) {
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(...MUTED);
    pdf.text('Diskon', sumX + 1, sy);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(...RED);
    pdf.text(`- ${formatRupiah(invoice.diskon)}`, PAGE_W - MARGIN - 1, sy, { align: 'right' });
    sy += 5.2;
  }

  pdf.setFillColor(...NAVY);
  pdf.roundedRect(sumX, sy - 2, sumW, 8.2, 1.2, 1.2, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.8);
  pdf.text('TOTAL TAGIHAN', sumX + 3, sy + 3.4);
  pdf.text(formatRupiah(invoice.totalTagihan), PAGE_W - MARGIN - 3, sy + 3.4, { align: 'right' });
  sy += 10.5;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.2);
  pdf.setTextColor(...MUTED);
  pdf.text('Total Pembayaran', sumX + 1, sy);
  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(...EMERALD);
  pdf.text(formatRupiah(invoice.totalPembayaran), PAGE_W - MARGIN - 1, sy, { align: 'right' });
  sy += 5.5;

  pdf.setFillColor(...CANVAS);
  pdf.setDrawColor(...BORDER);
  pdf.roundedRect(sumX, sy - 2, sumW, 8.2, 1.2, 1.2, 'FD');
  pdf.setTextColor(...NAVY);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.8);
  pdf.text('SISA TAGIHAN', sumX + 3, sy + 3.4);
  pdf.text(formatRupiah(invoice.sisaTagihan), PAGE_W - MARGIN - 3, sy + 3.4, { align: 'right' });
  sy += 9;

  cursorY = Math.max(bankY + bankH, sy) + (dense ? 5 : 7);

  // Payment history table (if any)
  if (sahPayments.length > 0) {
    if (cursorY + 24 > CONTENT_BOTTOM - 10) {
      pdf.addPage();
      cursorY = MARGIN;
    }
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.8);
    pdf.setTextColor(...NAVY);
    pdf.text('RIWAYAT PEMBAYARAN SAH', MARGIN, cursorY);
    autoTable(pdf, {
      startY: cursorY + 2.5,
      head: [['No. Kwitansi', 'Tanggal', 'Metode', 'Akun', 'Nominal']],
      body: sahPayments.map((p) => [
        p.nomorKwitansi,
        formatTanggal(p.tanggalPembayaran),
        p.metode,
        p.akunNama,
        formatRupiah(p.nominal),
      ]),
      headStyles: {
        fillColor: NAVY_ALT,
        textColor: [255, 255, 255],
        fontSize: 7.6,
        fontStyle: 'bold',
        cellPadding: 2,
      },
      styles: {
        font: 'helvetica',
        fontSize: 7.6,
        cellPadding: 1.9,
        textColor: NAVY,
        lineColor: BORDER,
        lineWidth: 0.2,
      },
      columnStyles: {
        0: { cellWidth: 42 },
        1: { cellWidth: 28 },
        2: { cellWidth: 26 },
        3: { cellWidth: 'auto' },
        4: { cellWidth: 32, halign: 'right', fontStyle: 'bold' },
      },
      margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: MARGIN + 8 },
      theme: 'grid',
      didParseCell: (data) => {
        if (data.section === 'head' && data.column.index === 4) {
          data.cell.styles.halign = 'right';
        }
      },
    });
    cursorY = getLastAutoTableY(pdf, cursorY + 18) + (dense ? 4 : 6);
  }

  // Notes
  const notes = invoice.catatan || invSettings.defaultNotes;
  if (notes) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.8);
    const noteLines = pdf.splitTextToSize(notes, CONTENT_W - 4);
    const noteBlockH = 7 + noteLines.length * 3.6;
    if (cursorY + noteBlockH > CONTENT_BOTTOM - 10) {
      pdf.addPage();
      cursorY = MARGIN;
    }
    pdf.setDrawColor(...BORDER);
    pdf.setLineWidth(0.25);
    pdf.line(MARGIN, cursorY, PAGE_W - MARGIN, cursorY);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(...NAVY);
    pdf.text('Catatan:', MARGIN, cursorY + 4.5);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(...MUTED);
    pdf.text(noteLines, MARGIN + 14, cursorY + 4.5);
    cursorY += noteBlockH + 2;
  }

  // Cancelled banner
  if (invoice.status === 'DIBATALKAN' && invoice.alasanBatal) {
    const cancelLines = pdf.splitTextToSize(`DIBATALKAN: ${invoice.alasanBatal}`, CONTENT_W - 8);
    const boxH = 6 + cancelLines.length * 4;
    if (cursorY + boxH > CONTENT_BOTTOM - 10) {
      pdf.addPage();
      cursorY = MARGIN;
    }
    pdf.setFillColor(...RED_BG);
    pdf.setDrawColor(...RED_BORDER);
    pdf.roundedRect(MARGIN, cursorY, CONTENT_W, boxH, 1.5, 1.5, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.8);
    pdf.setTextColor(...RED);
    pdf.text(cancelLines, MARGIN + 4, cursorY + 5);
    cursorY += boxH + 4;
  }

  // Signature block (never clipped / never split)
  const sigBlockH = 30;
  if (cursorY + sigBlockH > CONTENT_BOTTOM - 10) {
    pdf.addPage();
    cursorY = MARGIN + 8;
  }
  const sigY = Math.min(CONTENT_BOTTOM - 10 - sigBlockH, Math.max(cursorY + 6, 224));
  const sigCenterX = PAGE_W - MARGIN - 30;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.2);
  pdf.setTextColor(...MUTED);
  pdf.text('Hormat kami,', sigCenterX, sigY, { align: 'center' });
  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(...NAVY);
  pdf.text(invSettings.signatoryTitle || 'Petugas Keuangan', sigCenterX, sigY + 4.8, { align: 'center' });
  pdf.setDrawColor(...NAVY);
  pdf.setLineWidth(0.35);
  pdf.line(sigCenterX - 27, sigY + 21, sigCenterX + 27, sigY + 21);
  pdf.text(
    invoice.dibuatOleh || invSettings.signatoryName || settings.namaBendahara || '-',
    sigCenterX,
    sigY + 25.5,
    { align: 'center' }
  );

  drawDocumentFooter(
    pdf,
    settings.subjudul || 'Grand Hospitality Institute – Financial Management System',
    `Dokumen resmi ${settings.namaAplikasi || 'LP-GHI FINANCE'}`
  );

  const safeName = invoice.nomorInvoice.replace(/[^\w-]/g, '_');
  pdf.save(`Invoice_${safeName}.pdf`);
}

export async function downloadInvoiceReceiptPDF(
  payment: InvoicePayment,
  invoice: Invoice | undefined,
  settings: InstitutionSettings,
  invSettings: InvoiceSettings
): Promise<void> {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const logoDataUrl = await loadLogoDataUrl(settings);
  const sisa = payment.sisaSetelahBayar ?? invoice?.sisaTagihan ?? 0;

  const contactLine = [settings.telepon && settings.telepon !== '-' ? `WA/Telp: ${settings.telepon}` : '', settings.email]
    .filter(Boolean)
    .join(' · ');

  const headerBottomY = drawDocumentHeader(pdf, logoDataUrl, {
    institutionName: settings.namaLembaga || 'GRAND HOSPITALITY INSTITUTE',
    subtitleLine: 'KWITANSI PEMBAYARAN RESMI',
    address: settings.alamat || '',
    contactLine,
    rightTitle: 'KWITANSI',
    rightNumber: payment.nomorKwitansi,
    rightMeta:
      payment.statusTransaksi === 'dibatalkan' ? 'STATUS: DIBATALKAN' : `REF: ${payment.nomorInvoice}`,
    rightMetaColor: payment.statusTransaksi === 'dibatalkan' ? [252, 165, 165] : GOLD_LIGHT,
    height: 29,
  });

  const rows: [string, string][] = [
    ['Nomor Kwitansi', payment.nomorKwitansi],
    ['Nomor Invoice', payment.nomorInvoice],
    ['Tanggal Pembayaran', formatTanggal(payment.tanggalPembayaran)],
    ['Nama Siswa', `${payment.studentNama} (NIS: ${payment.studentNis || '-'})`],
    ['Program Pelatihan', `${payment.program || '-'} · Angkatan ${payment.angkatan || '-'}`],
    ['Metode Pembayaran', `${payment.metode} (${payment.akunNama})`],
    ['Keterangan', payment.keterangan || '-'],
    ['Sisa Tagihan Invoice', formatRupiah(sisa)],
    ['Petugas Penerima', payment.petugas || invSettings.signatoryName || settings.namaBendahara || '-'],
  ];

  autoTable(pdf, {
    startY: headerBottomY + 8,
    body: rows,
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 3.4,
      textColor: NAVY,
      overflow: 'linebreak',
    },
    columnStyles: {
      0: { cellWidth: 52, fontStyle: 'bold', textColor: MUTED },
      1: { cellWidth: 'auto', fontStyle: 'normal' },
    },
    didDrawCell: (data) => {
      if (data.section === 'body') {
        pdf.setDrawColor(...BORDER);
        pdf.setLineWidth(0.25);
        pdf.line(MARGIN, data.cell.y + data.cell.height, PAGE_W - MARGIN, data.cell.y + data.cell.height);
      }
    },
    margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: MARGIN + 8 },
  });

  let y = getLastAutoTableY(pdf, headerBottomY + 90) + 9;

  // Highlight Nominal Box (Navy & Gold)
  const terbilangLines = pdf.splitTextToSize(terbilangRupiah(payment.nominal), 80);
  const boxH = Math.max(24, 14 + terbilangLines.length * 4);
  pdf.setFillColor(...NAVY);
  pdf.roundedRect(MARGIN, y, CONTENT_W, boxH, 2, 2, 'F');
  pdf.setFillColor(...GOLD);
  pdf.rect(MARGIN, y, 2.2, boxH, 'F');

  pdf.setTextColor(...GOLD_LIGHT);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.8);
  pdf.text('NOMINAL PEMBAYARAN DITERIMA', MARGIN + 6.5, y + 7.5);

  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(17);
  pdf.text(formatRupiah(payment.nominal), MARGIN + 6.5, y + 17);

  pdf.setFont('helvetica', 'italic');
  pdf.setFontSize(8.2);
  pdf.setTextColor(226, 232, 240);
  pdf.text(terbilangLines, PAGE_W - MARGIN - 6, y + boxH / 2 + 1, { align: 'right' });

  y += boxH + 6;

  if (payment.statusTransaksi === 'dibatalkan' && payment.alasanBatal) {
    const cancelLines = pdf.splitTextToSize(`Alasan pembatalan: ${payment.alasanBatal}`, CONTENT_W - 8);
    const ch = 6 + cancelLines.length * 4;
    pdf.setFillColor(...RED_BG);
    pdf.setDrawColor(...RED_BORDER);
    pdf.roundedRect(MARGIN, y, CONTENT_W, ch, 1.5, 1.5, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(...RED);
    pdf.text(cancelLines, MARGIN + 4, y + 5);
    y += ch + 6;
  }

  // Symmetrical Signatures
  const sigY = Math.max(y + 12, 185);
  const leftSigX = MARGIN + 35;
  const rightSigX = PAGE_W - MARGIN - 35;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(...MUTED);
  pdf.text('Penyetor / Siswa,', leftSigX, sigY, { align: 'center' });
  pdf.text(formatTanggal(payment.tanggalPembayaran), rightSigX, sigY - 4.8, { align: 'center' });
  pdf.text('Petugas Keuangan,', rightSigX, sigY, { align: 'center' });

  pdf.setDrawColor(...NAVY);
  pdf.setLineWidth(0.35);
  pdf.line(leftSigX - 27, sigY + 22, leftSigX + 27, sigY + 22);
  pdf.line(rightSigX - 27, sigY + 22, rightSigX + 27, sigY + 22);

  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(...NAVY);
  pdf.text(payment.studentNama, leftSigX, sigY + 27, { align: 'center' });
  pdf.text(
    payment.petugas || invSettings.signatoryName || settings.namaBendahara || '-',
    rightSigX,
    sigY + 27,
    { align: 'center' }
  );

  // Subtle authenticity note above footer
  pdf.setFillColor(...CANVAS);
  pdf.roundedRect(MARGIN, sigY + 38, CONTENT_W, 13, 1.5, 1.5, 'F');
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.setTextColor(...MUTED);
  pdf.text(
    'Catatan: Kwitansi ini adalah bukti pembayaran sah yang diterbitkan secara elektronik oleh sistem keuangan LP-GHI FINANCE.',
    PAGE_W / 2,
    sigY + 46,
    { align: 'center' }
  );

  drawDocumentFooter(
    pdf,
    settings.subjudul || 'Grand Hospitality Institute – Financial Management System',
    `Sah apabila tercatat di sistem ${settings.namaAplikasi || 'LP-GHI FINANCE'}`
  );

  const safeName = payment.nomorKwitansi.replace(/[^\w-]/g, '_');
  pdf.save(`Kwitansi_${safeName}.pdf`);
}

export async function downloadGeneralReceiptPDF(
  receipt: ReceiptData,
  settings: InstitutionSettings
): Promise<void> {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const logoDataUrl = await loadLogoDataUrl(settings);

  const contactLine = [settings.telepon && settings.telepon !== '-' ? `WA/Telp: ${settings.telepon}` : '', settings.email]
    .filter(Boolean)
    .join(' · ');

  const headerBottomY = drawDocumentHeader(pdf, logoDataUrl, {
    institutionName: settings.namaLembaga || 'GRAND HOSPITALITY INSTITUTE',
    subtitleLine: settings.namaAplikasi || 'LP-GHI FINANCE',
    address: settings.alamat || '',
    contactLine,
    rightTitle: receipt.judul.toUpperCase().slice(0, 18),
    rightNumber: `No: ${receipt.nomor}`,
    rightMeta:
      receipt.status === 'dibatalkan' ? 'STATUS: DIBATALKAN' : formatTanggal(receipt.tanggal),
    rightMetaColor: receipt.status === 'dibatalkan' ? [252, 165, 165] : GOLD_LIGHT,
    height: 29,
  });

  const rows: [string, string][] = [
    ['Tanggal Transaksi', formatTanggal(receipt.tanggal)],
    [
      receipt.pihakLabel,
      receipt.pihakSub ? `${receipt.pihakNama} (${receipt.pihakSub})` : receipt.pihakNama,
    ],
    ['Kategori', receipt.kategori],
    ['Untuk Keperluan', receipt.keterangan || '-'],
    ['Metode & Akun', `${receipt.metode} · ${receipt.akun}`],
    ['Petugas', receipt.petugas || settings.namaBendahara || '-'],
  ];

  autoTable(pdf, {
    startY: headerBottomY + 8,
    body: rows,
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 9.2,
      cellPadding: 3.8,
      textColor: NAVY,
      overflow: 'linebreak',
    },
    columnStyles: {
      0: { cellWidth: 52, fontStyle: 'bold', textColor: MUTED },
      1: { cellWidth: 'auto', fontStyle: 'normal' },
    },
    didDrawCell: (data) => {
      if (data.section === 'body') {
        pdf.setDrawColor(...BORDER);
        pdf.setLineWidth(0.25);
        pdf.line(MARGIN, data.cell.y + data.cell.height, PAGE_W - MARGIN, data.cell.y + data.cell.height);
      }
    },
    margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: MARGIN + 8 },
  });

  let y = getLastAutoTableY(pdf, headerBottomY + 80) + 10;

  const terbilangLines = pdf.splitTextToSize(terbilangRupiah(receipt.nominal), 80);
  const boxH = Math.max(24, 14 + terbilangLines.length * 4);
  pdf.setFillColor(...NAVY);
  pdf.roundedRect(MARGIN, y, CONTENT_W, boxH, 2, 2, 'F');
  pdf.setFillColor(...GOLD);
  pdf.rect(MARGIN, y, 2.2, boxH, 'F');

  pdf.setTextColor(...GOLD_LIGHT);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.8);
  pdf.text('JUMLAH UANG', MARGIN + 6.5, y + 7.5);
  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(17);
  pdf.text(formatRupiah(receipt.nominal), MARGIN + 6.5, y + 17);
  pdf.setFont('helvetica', 'italic');
  pdf.setFontSize(8.2);
  pdf.setTextColor(226, 232, 240);
  pdf.text(terbilangLines, PAGE_W - MARGIN - 6, y + boxH / 2 + 1, { align: 'right' });

  y += boxH + 6;

  if (receipt.status === 'dibatalkan' && receipt.alasanBatal) {
    const cancelLines = pdf.splitTextToSize(`Alasan pembatalan: ${receipt.alasanBatal}`, CONTENT_W - 8);
    const ch = 6 + cancelLines.length * 4;
    pdf.setFillColor(...RED_BG);
    pdf.setDrawColor(...RED_BORDER);
    pdf.roundedRect(MARGIN, y, CONTENT_W, ch, 1.5, 1.5, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(...RED);
    pdf.text(cancelLines, MARGIN + 4, y + 5);
    y += ch + 6;
  }

  const sigY = Math.max(y + 16, 185);
  const leftSigX = MARGIN + 35;
  const rightSigX = PAGE_W - MARGIN - 35;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(...MUTED);
  pdf.text('Penerima / Penyetor,', leftSigX, sigY, { align: 'center' });
  pdf.text(formatTanggal(receipt.tanggal), rightSigX, sigY - 4.8, { align: 'center' });
  pdf.text('Petugas Keuangan,', rightSigX, sigY, { align: 'center' });

  pdf.setDrawColor(...NAVY);
  pdf.setLineWidth(0.35);
  pdf.line(leftSigX - 27, sigY + 22, leftSigX + 27, sigY + 22);
  pdf.line(rightSigX - 27, sigY + 22, rightSigX + 27, sigY + 22);

  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(...NAVY);
  pdf.text(receipt.pihakNama, leftSigX, sigY + 27, { align: 'center' });
  pdf.text(receipt.petugas || settings.namaBendahara || '-', rightSigX, sigY + 27, { align: 'center' });

  drawDocumentFooter(
    pdf,
    settings.subjudul || 'Grand Hospitality Institute – Financial Management System',
    `Sah apabila tercatat pada sistem ${settings.namaAplikasi || 'LP-GHI FINANCE'}`
  );

  const safeName = receipt.nomor.replace(/[^\w-]/g, '_');
  pdf.save(`Kwitansi_${safeName}.pdf`);
}
