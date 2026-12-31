import React, { useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Code2,
  FileBarChart2,
  FileText,
  GraduationCap,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Settings,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_LOGO_PATH,
  InstitutionSettings,
  NavPage,
  UserProfile,
  roleLabel,
  safeExternalUrl,
} from '../types';

interface NavItem {
  id: NavPage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const INVOICE_SUBMENU: { id: NavPage; label: string }[] = [
  { id: 'invoices_list', label: 'Daftar Invoice' },
  { id: 'invoices_create', label: 'Buat Invoice' },
  { id: 'invoices_unpaid', label: 'Invoice Belum Lunas' },
  { id: 'invoices_partial', label: 'Invoice Dibayar Sebagian' },
  { id: 'invoices_paid', label: 'Invoice Lunas' },
  { id: 'invoices_overdue', label: 'Invoice Jatuh Tempo' },
  { id: 'invoices_payments', label: 'Riwayat Pembayaran' },
  { id: 'invoices_settings', label: 'Pengaturan Invoice' },
];

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'students', label: 'Data Siswa', icon: GraduationCap },
  { id: 'payments', label: 'Pembayaran Siswa', icon: Receipt },
  { id: 'incomes', label: 'Pemasukan', icon: ArrowDownCircle },
  { id: 'expenses', label: 'Pengeluaran', icon: ArrowUpCircle },
  { id: 'payroll', label: 'Honor & Gaji', icon: Users },
  { id: 'cash', label: 'Kas & Bank', icon: Landmark },
  { id: 'accounting', label: 'Pembukuan', icon: BookOpen },
  { id: 'reports', label: 'Laporan Keuangan', icon: FileBarChart2 },
  { id: 'settings', label: 'Pengaturan & Audit', icon: Settings },
  { id: 'gas', label: 'Google Apps Script', icon: Code2 },
];

export function AppShell({
  activePage,
  onNavigate,
  userProfile,
  settings,
  onLogout,
  children,
}: {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  userProfile: UserProfile;
  settings: InstitutionSettings;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isInvoiceActive = activePage.startsWith('invoices_');
  const [invoiceOpen, setInvoiceOpen] = useState(isInvoiceActive);
  const logoSrc = safeExternalUrl(settings.logoUrl) || DEFAULT_LOGO_PATH;
  const activeInvoiceSub = INVOICE_SUBMENU.find((n) => n.id === activePage);
  const activeNav = NAV_ITEMS.find((n) => n.id === activePage);
  const headerLabel = activeInvoiceSub ? `Invoice / ${activeInvoiceSub.label}` : activeNav?.label || 'Dashboard';

  const visibleItems = NAV_ITEMS.filter((item) => {
    if (item.adminOnly && userProfile.role !== 'admin') return false;
    return true;
  });

  const handleSelect = (id: NavPage) => {
    onNavigate(id);
    setDrawerOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#10243A] text-white">
      <div className="flex items-center justify-between gap-3 px-5 py-5 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={logoSrc}
            alt="Logo GHI"
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-full object-contain shrink-0"
          />
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-white truncate">
              {settings.namaAplikasi || 'LP-GHI FINANCE'}
            </div>
            <div className="text-[11px] text-[#E7CC6B] truncate">
              {settings.namaLembaga || 'Grand Hospitality Institute'}
            </div>
          </div>
        </div>
        <button
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1 text-slate-300 hover:text-white cursor-pointer"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-0.5">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <div key={item.id}>
              <button
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#1A3654] text-[#E7CC6B] font-semibold'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white font-medium'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#D4AF37]' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>

              {item.id === 'payments' && (
                <div className="mt-0.5">
                  <button
                    onClick={() => setInvoiceOpen((prev) => !prev)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isInvoiceActive
                        ? 'bg-[#1A3654] text-[#E7CC6B] font-semibold'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <FileText className={`w-4 h-4 shrink-0 ${isInvoiceActive ? 'text-[#D4AF37]' : 'text-slate-400'}`} />
                      <span className="truncate">Invoice</span>
                    </span>
                    {invoiceOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    )}
                  </button>
                  {invoiceOpen && (
                    <div className="ml-4 pl-3 border-l border-white/15 my-1 space-y-0.5">
                      {INVOICE_SUBMENU.filter((sub) => {
                        if (sub.id === 'invoices_create' && userProfile.role === 'pimpinan') return false;
                        return true;
                      }).map((sub) => {
                        const subActive = activePage === sub.id;
                        return (
                          <button
                            key={sub.id}
                            onClick={() => handleSelect(sub.id)}
                            className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors whitespace-nowrap cursor-pointer ${
                              subActive
                                ? 'bg-white/10 text-[#E7CC6B] font-semibold'
                                : 'text-slate-300 hover:bg-white/5 hover:text-white'
                            }`}
                          >
                            {sub.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 shrink-0">
        <div className="px-2 mb-3">
          <div className="text-xs font-semibold text-white truncate">{userProfile.displayName}</div>
          <div className="text-[11px] text-[#D4AF37] truncate mt-0.5">
            {roleLabel(userProfile.role)}
          </div>
        </div>
        <button
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/15 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Keluar
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F6F9]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 z-30 no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-[#0A1827]/60"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-20 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-1.5 text-[#10243A] hover:bg-slate-100 rounded-lg cursor-pointer"
              aria-label="Buka navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                {settings.namaLembaga}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-[#10243A] truncate whitespace-nowrap">
                {headerLabel}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0 text-xs text-slate-600">
            <span className="hidden md:inline whitespace-nowrap">
              Tahun Buku {settings.tahunBuku}
            </span>
            <span className="hidden md:inline text-slate-300">·</span>
            <span className="font-semibold text-[#10243A] whitespace-nowrap">
              {roleLabel(userProfile.role)}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
