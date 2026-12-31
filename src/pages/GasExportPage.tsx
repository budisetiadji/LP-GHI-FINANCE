import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { GAS_FILES, GAS_SETUP_GUIDE } from '../data/gasFiles';
import { downloadTextFile } from '../utils/exportUtils';
import { PageHeader, btnGold, btnPrimary, btnSecondary } from '../components/UiPrimitives';

export function GasExportPage({
  notify,
}: {
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [selected, setSelected] = useState(GAS_FILES[0].filename);
  const [copied, setCopied] = useState(false);

  const activeFile = GAS_FILES.find((f) => f.filename === selected) || GAS_FILES[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      notify('success', `Kode ${activeFile.filename} berhasil disalin.`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      notify('error', 'Tidak dapat menyalin otomatis. Pilih teks dan salin manual.');
    }
  };

  const handleDownloadOne = () => {
    downloadTextFile(activeFile.filename, activeFile.content);
    notify('success', `File ${activeFile.filename} berhasil diunduh.`);
  };

  const handleDownloadAllBundle = () => {
    const bundle = GAS_FILES.map(
      (f) => `/* ==================== FILE: ${f.filename} ==================== */\n/* ${f.description} */\n\n${f.content}\n`
    ).join('\n\n');
    downloadTextFile('LP-GHI_FINANCE_GoogleAppsScript_Bundle.txt', bundle);
    notify('success', 'Paket 11 file Google Apps Script berhasil diunduh.');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Paket Source Code Google Apps Script"
        subtitle="Seluruh 11 file siap pakai (Code.gs – Script.html) terintegrasi Google Sheets dengan SHA-256 Auth, LockService, dan Jurnal Double-Entry."
        actions={
          <button onClick={handleDownloadAllBundle} className={btnGold}>
            <Download className="w-4 h-4" />
            Unduh Semua (Bundle)
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-2">
          {GAS_FILES.map((file) => {
            const active = file.filename === selected;
            return (
              <button
                key={file.filename}
                onClick={() => setSelected(file.filename)}
                className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#10243A] border-[#10243A] text-white'
                    : 'bg-white border-slate-200 text-[#10243A] hover:bg-slate-50'
                }`}
              >
                <div className={`font-mono text-xs font-bold ${active ? 'text-[#D4AF37]' : 'text-[#10243A]'}`}>
                  {file.filename}
                </div>
                <div className={`text-[11px] mt-1 leading-snug ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                  {file.description}
                </div>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-[#F4F6F9] border-b border-slate-200">
            <div>
              <div className="font-mono text-sm font-bold text-[#10243A]">{activeFile.filename}</div>
              <div className="text-[11px] text-slate-500">{activeFile.description}</div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={handleCopy} className={btnSecondary}>
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Disalin' : 'Salin Kode'}
              </button>
              <button onClick={handleDownloadOne} className={btnPrimary}>
                <Download className="w-3.5 h-3.5" />
                Unduh File
              </button>
            </div>
          </div>
          <pre className="p-5 bg-[#0A1827] text-slate-100 text-xs font-mono overflow-x-auto max-h-[540px] leading-relaxed">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </div>

      {/* Deployment Guide */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-bold text-[#10243A] mb-1">
          Panduan Pemasangan & Deploy Google Apps Script (8 Langkah)
        </h2>
        <p className="text-xs text-slate-500 mb-5">
          Ikuti langkah berurutan berikut untuk mengaktifkan versi Google Sheets Web App secara aman.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {GAS_SETUP_GUIDE.map((g) => (
            <div key={g.step} className="p-4 rounded-lg bg-[#F4F6F9] border border-slate-200">
              <div className="text-xs font-bold text-[#B08E22] font-mono">{g.step}.</div>
              <h3 className="text-sm font-bold text-[#10243A] mt-0.5">{g.title}</h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">{g.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
