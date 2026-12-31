import { LogOut, ShieldCheck } from 'lucide-react';
import { DEFAULT_LOGO_PATH } from '../types';

export function LoginScreen({
  onSignIn,
  signingIn,
  errorMessage,
}: {
  onSignIn: () => void;
  signingIn: boolean;
  errorMessage: string | null;
}) {
  return (
    <div className="min-h-screen bg-[#10243A] flex flex-col lg:flex-row">
      <div className="lg:w-7/12 flex flex-col justify-between p-8 sm:p-12 lg:p-16 text-white relative overflow-hidden">
        <div className="flex items-center gap-3.5">
          <img
            src={DEFAULT_LOGO_PATH}
            alt="Logo Grand Hospitality Institute"
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-full object-contain shrink-0"
          />
          <div>
            <div className="text-lg font-bold tracking-tight text-white">LP-GHI FINANCE</div>
            <div className="text-xs text-[#E7CC6B]">Grand Hospitality Institute</div>
          </div>
        </div>

        <div className="my-12 lg:my-0 max-w-xl">
          <p className="text-xs font-medium tracking-wider text-[#D4AF37] mb-3">
            Financial Management System
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold leading-tight tracking-tight text-white [text-wrap:balance]">
            Pengelolaan Keuangan Lembaga Pendidikan & Pelatihan Perhotelan Terintegrasi
          </h1>
          <p className="text-sm sm:text-base text-slate-300 mt-4 leading-relaxed">
            Satu pusat kendali untuk pencatatan pembayaran siswa, arus kas dan bank, honor pengajar,
            gaji staf, jurnal double-entry otomatis, serta pelaporan keuangan siap cetak Excel dan PDF.
          </p>

          <div className="grid grid-cols-3 gap-6 mt-10 pt-8 border-t border-white/15">
            <div>
              <div className="text-sm font-semibold text-[#D4AF37]">Admin</div>
              <div className="text-xs text-slate-300 mt-1">Kontrol penuh, pengguna, COA & backup</div>
            </div>
            <div>
              <div className="text-sm font-semibold text-[#D4AF37]">Bendahara</div>
              <div className="text-xs text-slate-300 mt-1">Transaksi, pembayaran, kas & laporan</div>
            </div>
            <div>
              <div className="text-sm font-semibold text-[#D4AF37]">Pimpinan</div>
              <div className="text-xs text-slate-300 mt-1">Monitoring dashboard & laporan baca-saja</div>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-400">
          © {new Date().getFullYear()} Grand Hospitality Institute · Seluruh transaksi tercatat dalam Rupiah (IDR)
        </div>
      </div>

      <div className="lg:w-5/12 bg-[#F4F6F9] flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
          <div className="flex flex-col items-center text-center mb-8">
            <img
              src={DEFAULT_LOGO_PATH}
              alt="Logo GHI"
              referrerPolicy="no-referrer"
              className="w-20 h-20 rounded-full object-contain mb-4"
            />
            <h2 className="text-xl font-bold text-[#10243A]">Masuk ke LP-GHI FINANCE</h2>
            <p className="text-sm text-slate-500 mt-1">
              Gunakan akun Google yang telah terdaftar pada lembaga
            </p>
          </div>

          {errorMessage && (
            <div className="mb-5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed">
              {errorMessage}
            </div>
          )}

          <button
            onClick={onSignIn}
            disabled={signingIn}
            className="w-full flex items-center justify-center gap-3 px-4 py-3 bg-white border border-slate-300 hover:bg-slate-50 text-[#10243A] font-semibold text-sm rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            <svg viewBox="0 0 48 48" className="w-5 h-5 shrink-0" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            <span>{signingIn ? 'Memverifikasi akun...' : 'Masuk dengan Google'}</span>
          </button>

          <div className="mt-6 pt-5 border-t border-slate-100 flex items-start gap-2.5 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-[#B08E22] shrink-0 mt-0.5" />
            <span>
              Akses dilindungi oleh validasi hak pengguna (Admin, Bendahara, Pimpinan) dan pencatatan
              jejak audit di server.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function UnauthorizedScreen({
  email,
  onLogout,
}: {
  email: string;
  onLogout: () => void;
}) {
  return (
    <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center">
        <img
          src={DEFAULT_LOGO_PATH}
          alt="Logo GHI"
          referrerPolicy="no-referrer"
          className="w-16 h-16 mx-auto rounded-full object-contain mb-4"
        />
        <h1 className="text-lg font-bold text-[#10243A]">Akses Belum Diotorisasi</h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          Akun <span className="font-semibold text-[#10243A]">{email}</span> belum terdaftar atau
          sedang dinonaktifkan pada sistem LP-GHI FINANCE. Hubungi Administrator lembaga untuk
          mendapatkan hak akses Admin, Bendahara, atau Pimpinan.
        </p>
        <button
          onClick={onLogout}
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 bg-[#10243A] hover:bg-[#1A3654] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Keluar Akun
        </button>
      </div>
    </div>
  );
}
