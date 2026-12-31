import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { InstitutionSettings, Student, formatAngka } from '../types';

export function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): void {
  const wb = XLSX.utils.book_new();
  const data = [headers, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(data);
  const colWidths = headers.map((h, i) => {
    const maxLen = Math.max(
      h.length,
      ...rows.slice(0, 200).map((r) => String(r[i] ?? '').length)
    );
    return { wch: Math.min(Math.max(maxLen + 3, 12), 45) };
  });
  ws['!cols'] = colWidths;
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportToPDF(
  filename: string,
  title: string,
  subtitle: string,
  settings: InstitutionSettings,
  headers: string[],
  rows: (string | number)[][],
  summaryLines?: { label: string; value: string }[],
  orientation: 'portrait' | 'landscape' = 'landscape'
): void {
  const pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();

  // Header band
  pdf.setFillColor(16, 36, 58);
  pdf.rect(0, 0, pageWidth, 24, 'F');
  pdf.setFillColor(212, 175, 55);
  pdf.rect(0, 24, pageWidth, 1.5, 'F');

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.text(settings.namaAplikasi || 'LP-GHI FINANCE', 14, 10);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.text(settings.namaLembaga || 'Grand Hospitality Institute', 14, 15.5);
  pdf.setTextColor(212, 175, 55);
  pdf.text(settings.alamat || '', 14, 20.5);

  pdf.setTextColor(16, 36, 58);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text(title, 14, 34);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(90, 100, 115);
  pdf.text(subtitle, 14, 39);

  autoTable(pdf, {
    startY: 44,
    head: [headers],
    body: rows.map((r) => r.map((cell) => (typeof cell === 'number' ? formatAngka(cell) : String(cell ?? '')))),
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [16, 36, 58],
    },
    headStyles: {
      fillColor: [16, 36, 58],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [244, 246, 249],
    },
    margin: { left: 14, right: 14 },
  });

  if (summaryLines && summaryLines.length > 0) {
    const finalY = (pdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 60;
    let y = finalY + 8;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.5);
    pdf.setTextColor(16, 36, 58);
    for (const line of summaryLines) {
      pdf.text(`${line.label}:`, 14, y);
      pdf.text(line.value, 75, y);
      y += 5.5;
    }
  }

  // Footer signature timestamp
  const pageCount = pdf.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    pdf.setPage(i);
    pdf.setFontSize(7.5);
    pdf.setTextColor(130, 140, 155);
    pdf.text(
      `Dicetak dari ${settings.namaAplikasi} pada ${new Date().toLocaleString('id-ID')} · Halaman ${i} dari ${pageCount}`,
      14,
      pdf.internal.pageSize.getHeight() - 8
    );
  }

  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export async function parseStudentsExcel(
  file: File
): Promise<Omit<Student, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const pick = (row: Record<string, unknown>, keys: string[]): string => {
    for (const k of keys) {
      const exact = Object.keys(row).find((rk) => rk.trim().toLowerCase() === k.toLowerCase());
      if (exact && row[exact] !== undefined && row[exact] !== '') return String(row[exact]).trim();
    }
    return '';
  };

  return json
    .map((row) => {
      const nis = pick(row, ['NIS', 'Nomor Induk', 'No Induk', 'nis']);
      const nama = pick(row, ['Nama Lengkap', 'Nama', 'nama']);
      const jkRaw = pick(row, ['Jenis Kelamin', 'JK', 'Gender']).toLowerCase();
      const totalRaw = pick(row, ['Total Biaya Pendidikan', 'Total Biaya', 'Biaya', 'totalBiaya']);
      const totalBiaya = Number(totalRaw.replace(/[^\d.-]/g, '')) || 0;
      const statusRaw = pick(row, ['Status', 'Status Siswa', 'status']);
      const status: Student['status'] = ['Aktif', 'Lulus', 'Cuti', 'Nonaktif'].includes(statusRaw)
        ? (statusRaw as Student['status'])
        : 'Aktif';
      return {
        nis,
        nama,
        jenisKelamin: (jkRaw.startsWith('p') ? 'Perempuan' : 'Laki-laki') as Student['jenisKelamin'],
        alamat: pick(row, ['Alamat', 'alamat']),
        whatsapp: pick(row, ['Nomor WhatsApp', 'WhatsApp', 'No WA', 'HP', 'Telepon', 'whatsapp']),
        program: pick(row, ['Program Pelatihan', 'Program', 'program']) || 'Front Office Management',
        angkatan: pick(row, ['Angkatan', 'angkatan']) || String(new Date().getFullYear()),
        tanggalMasuk: pick(row, ['Tanggal Masuk', 'tanggalMasuk']) || new Date().toISOString().slice(0, 10),
        totalBiaya,
        status,
      };
    })
    .filter((s) => s.nis && s.nama);
}

export function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
