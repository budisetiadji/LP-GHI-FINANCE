import React, { useMemo, useState } from 'react';
import { Ban, CheckCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  AppDataState,
  Staff,
  StaffSalary,
  Teacher,
  TeacherHonor,
  UserProfile,
  currentMonthISO,
  formatRupiah,
  formatTanggal,
  todayISO,
} from '../types';
import { PAYMENT_METHODS } from '../data/defaults';
import {
  Actor,
  deleteStaff,
  deleteTeacher,
  payPendingStaffSalary,
  payPendingTeacherHonor,
  saveStaff,
  saveStaffSalary,
  saveTeacher,
  saveTeacherHonor,
  voidStaffSalary,
  voidTeacherHonor,
} from '../services/financeService';
import {
  ConfirmDialog,
  EmptyState,
  Modal,
  PageHeader,
  StatusText,
  VoidModal,
  btnGold,
  btnPrimary,
  btnSecondary,
  inputCls,
  labelCls,
} from '../components/UiPrimitives';

export function PayrollPage({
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
  const isAdmin = userProfile.role === 'admin';
  const [tab, setTab] = useState<'honor' | 'teachers' | 'salary' | 'staff'>('honor');
  const [saving, setSaving] = useState(false);

  const activeAccounts = useMemo(() => data.cashAccounts.filter((a) => a.aktif), [data.cashAccounts]);

  // Teacher modal
  const [teacherModal, setTeacherModal] = useState(false);
  const [editTeacher, setEditTeacher] = useState<Teacher | null>(null);
  const [delTeacher, setDelTeacher] = useState<Teacher | null>(null);
  const [tForm, setTForm] = useState({ nama: '', mataPelajaran: '', tarifPerJam: '100000', whatsapp: '', aktif: true });

  // Staff modal
  const [staffModal, setStaffModal] = useState(false);
  const [editStaff, setEditStaff] = useState<Staff | null>(null);
  const [delStaff, setDelStaff] = useState<Staff | null>(null);
  const [sForm, setSForm] = useState({ nama: '', jabatan: '', gajiPokok: '3500000', tunjanganDefault: '500000', whatsapp: '', aktif: true });

  // Honor modal
  const [honorModal, setHonorModal] = useState(false);
  const [hForm, setHForm] = useState({
    teacherId: '',
    periode: currentMonthISO(),
    jumlahJam: '10',
    tarifPerJam: '100000',
    tanggalBayar: todayISO(),
    akunId: '',
    metodePembayaran: PAYMENT_METHODS[1],
    status: 'dibayar' as 'belum_dibayar' | 'dibayar',
    keterangan: '',
  });
  const [payHonorTarget, setPayHonorTarget] = useState<TeacherHonor | null>(null);
  const [voidHonorTarget, setVoidHonorTarget] = useState<TeacherHonor | null>(null);

  // Salary modal
  const [salaryModal, setSalaryModal] = useState(false);
  const [salForm, setSalForm] = useState({
    staffId: '',
    periode: currentMonthISO(),
    gajiPokok: '0',
    tunjangan: '0',
    potongan: '0',
    tanggalBayar: todayISO(),
    akunId: '',
    metodePembayaran: PAYMENT_METHODS[1],
    status: 'dibayar' as 'belum_dibayar' | 'dibayar',
    keterangan: '',
  });
  const [paySalaryTarget, setPaySalaryTarget] = useState<StaffSalary | null>(null);
  const [voidSalaryTarget, setVoidSalaryTarget] = useState<StaffSalary | null>(null);

  const [payAkunId, setPayAkunId] = useState('');
  const [payTanggal, setPayTanggal] = useState(todayISO());
  const [payMetode, setPayMetode] = useState(PAYMENT_METHODS[1]);

  const submitTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveTeacher({ ...tForm, tarifPerJam: Number(tForm.tarifPerJam) || 0 }, actor, editTeacher?.id);
      notify('success', editTeacher ? 'Data pengajar diperbarui.' : 'Pengajar baru ditambahkan.');
      setTeacherModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan pengajar.');
    } finally {
      setSaving(false);
    }
  };

  const submitStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveStaff(
        { ...sForm, gajiPokok: Number(sForm.gajiPokok) || 0, tunjanganDefault: Number(sForm.tunjanganDefault) || 0 },
        actor,
        editStaff?.id
      );
      notify('success', editStaff ? 'Data staf diperbarui.' : 'Staf baru ditambahkan.');
      setStaffModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan staf.');
    } finally {
      setSaving(false);
    }
  };

  const submitHonor = async (e: React.FormEvent) => {
    e.preventDefault();
    const teacher = data.teachers.find((t) => t.id === hForm.teacherId);
    if (!teacher) return notify('error', 'Pilih pengajar terlebih dahulu.');
    const akun = activeAccounts.find((a) => a.id === hForm.akunId);
    if (hForm.status === 'dibayar' && !akun) return notify('error', 'Pilih akun kas/bank sumber dana.');
    setSaving(true);
    try {
      await saveTeacherHonor(
        {
          teacher,
          periode: hForm.periode,
          jumlahJam: Number(hForm.jumlahJam),
          tarifPerJam: Number(hForm.tarifPerJam),
          tanggalBayar: hForm.tanggalBayar,
          akun,
          metodePembayaran: hForm.metodePembayaran,
          status: hForm.status,
          keterangan: hForm.keterangan,
        },
        data.coa,
        actor
      );
      notify('success', hForm.status === 'dibayar' ? 'Honor dicatat, dibayar, dan otomatis masuk Pengeluaran.' : 'Honor dicatat (status Belum Dibayar).');
      setHonorModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan honor.');
    } finally {
      setSaving(false);
    }
  };

  const submitSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    const staff = data.staff.find((s) => s.id === salForm.staffId);
    if (!staff) return notify('error', 'Pilih staf terlebih dahulu.');
    const akun = activeAccounts.find((a) => a.id === salForm.akunId);
    if (salForm.status === 'dibayar' && !akun) return notify('error', 'Pilih akun kas/bank sumber dana.');
    setSaving(true);
    try {
      await saveStaffSalary(
        {
          staff,
          periode: salForm.periode,
          gajiPokok: Number(salForm.gajiPokok),
          tunjangan: Number(salForm.tunjangan),
          potongan: Number(salForm.potongan),
          tanggalBayar: salForm.tanggalBayar,
          akun,
          metodePembayaran: salForm.metodePembayaran,
          status: salForm.status,
          keterangan: salForm.keterangan,
        },
        data.coa,
        actor
      );
      notify('success', salForm.status === 'dibayar' ? 'Gaji dicatat, dibayar, dan otomatis masuk Pengeluaran.' : 'Gaji dicatat (status Belum Dibayar).');
      setSalaryModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan gaji.');
    } finally {
      setSaving(false);
    }
  };

  const confirmPayPending = async (e: React.FormEvent) => {
    e.preventDefault();
    const akun = activeAccounts.find((a) => a.id === payAkunId);
    if (!akun) return notify('error', 'Pilih akun sumber dana.');
    setSaving(true);
    try {
      if (payHonorTarget) {
        await payPendingTeacherHonor(payHonorTarget, akun, payTanggal, payMetode, data.coa, actor);
        notify('success', `Honor ${payHonorTarget.teacherNama} berhasil dibayar & dijurnal.`);
        setPayHonorTarget(null);
      } else if (paySalaryTarget) {
        await payPendingStaffSalary(paySalaryTarget, akun, payTanggal, payMetode, data.coa, actor);
        notify('success', `Gaji ${paySalaryTarget.staffNama} berhasil dibayar & dijurnal.`);
        setPaySalaryTarget(null);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memproses pembayaran.');
    } finally {
      setSaving(false);
    }
  };

  const totalHonorPreview = Math.round((Number(hForm.jumlahJam) || 0) * (Number(hForm.tarifPerJam) || 0));
  const totalSalaryPreview = Math.round((Number(salForm.gajiPokok) || 0) + (Number(salForm.tunjangan) || 0) - (Number(salForm.potongan) || 0));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Honor Pengajar & Gaji Staf"
        subtitle="Pembayaran berstatus Dibayar otomatis masuk ke Pengeluaran & Jurnal Umum tanpa duplikasi."
        actions={
          canWrite ? (
            <>
              {tab === 'honor' && (
                <button
                  onClick={() => {
                    const first = data.teachers.find((t) => t.aktif) || data.teachers[0];
                    setHForm({
                      teacherId: first?.id || '',
                      periode: currentMonthISO(),
                      jumlahJam: '10',
                      tarifPerJam: String(first?.tarifPerJam || 100000),
                      tanggalBayar: todayISO(),
                      akunId: activeAccounts[0]?.id || '',
                      metodePembayaran: PAYMENT_METHODS[1],
                      status: 'dibayar',
                      keterangan: '',
                    });
                    setHonorModal(true);
                  }}
                  className={btnGold}
                >
                  <Plus className="w-4 h-4" />
                  Input Honor
                </button>
              )}
              {tab === 'teachers' && (
                <button
                  onClick={() => {
                    setEditTeacher(null);
                    setTForm({ nama: '', mataPelajaran: '', tarifPerJam: '100000', whatsapp: '', aktif: true });
                    setTeacherModal(true);
                  }}
                  className={btnPrimary}
                >
                  <Plus className="w-4 h-4" />
                  Tambah Pengajar
                </button>
              )}
              {tab === 'salary' && (
                <button
                  onClick={() => {
                    const first = data.staff.find((s) => s.aktif) || data.staff[0];
                    setSalForm({
                      staffId: first?.id || '',
                      periode: currentMonthISO(),
                      gajiPokok: String(first?.gajiPokok || 0),
                      tunjangan: String(first?.tunjanganDefault || 0),
                      potongan: '0',
                      tanggalBayar: todayISO(),
                      akunId: activeAccounts[0]?.id || '',
                      metodePembayaran: PAYMENT_METHODS[1],
                      status: 'dibayar',
                      keterangan: '',
                    });
                    setSalaryModal(true);
                  }}
                  className={btnGold}
                >
                  <Plus className="w-4 h-4" />
                  Input Gaji
                </button>
              )}
              {tab === 'staff' && (
                <button
                  onClick={() => {
                    setEditStaff(null);
                    setSForm({ nama: '', jabatan: '', gajiPokok: '3500000', tunjanganDefault: '500000', whatsapp: '', aktif: true });
                    setStaffModal(true);
                  }}
                  className={btnPrimary}
                >
                  <Plus className="w-4 h-4" />
                  Tambah Staf
                </button>
              )}
            </>
          ) : undefined
        }
      />

      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        {[
          { id: 'honor', label: 'Honor Pengajar' },
          { id: 'teachers', label: 'Data Pengajar' },
          { id: 'salary', label: 'Gaji Staf' },
          { id: 'staff', label: 'Data Staf' },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id as typeof tab)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === item.id ? 'bg-white text-[#10243A] shadow-sm' : 'text-slate-600 hover:text-[#10243A]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Honor Pengajar */}
      {tab === 'honor' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {data.teacherHonors.length === 0 ? (
            <EmptyState title="Belum ada pencatatan honor" description="Tambahkan data pengajar terlebih dahulu, lalu catat honor per periode mengajar." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#10243A] text-white text-xs">
                  <tr>
                    <th className="text-left font-semibold px-4 py-3">No. Transaksi</th>
                    <th className="text-left font-semibold px-4 py-3">Pengajar</th>
                    <th className="text-left font-semibold px-4 py-3">Periode</th>
                    <th className="text-right font-semibold px-4 py-3">Jam × Tarif</th>
                    <th className="text-right font-semibold px-4 py-3">Total Honor</th>
                    <th className="text-left font-semibold px-4 py-3">Tanggal</th>
                    <th className="text-left font-semibold px-4 py-3">Status</th>
                    {canWrite && <th className="text-right font-semibold px-4 py-3">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...data.teacherHonors].sort((a, b) => b.tanggalBayar.localeCompare(a.tanggalBayar)).map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs">{h.nomorTransaksi}</td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-semibold text-[#10243A]">{h.teacherNama}</div>
                        <div className="text-[11px] text-slate-500">{h.mataPelajaran}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{h.periode}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {h.jumlahJam} × {formatRupiah(h.tarifPerJam)}
                      </td>
                      <td className={`px-4 py-3 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${h.status === 'dibatalkan' ? 'line-through text-slate-400' : 'text-[#10243A]'}`}>
                        {formatRupiah(h.totalHonor)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{formatTanggal(h.tanggalBayar)}</td>
                      <td className="px-4 py-3"><StatusText status={h.status} /></td>
                      {canWrite && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {h.status === 'belum_dibayar' && (
                              <button
                                onClick={() => {
                                  setPayHonorTarget(h);
                                  setPayAkunId(activeAccounts[0]?.id || '');
                                  setPayTanggal(todayISO());
                                }}
                                className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                                title="Bayar honor sekarang"
                              >
                                <CheckCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {h.status !== 'dibatalkan' && (
                              <button
                                onClick={() => setVoidHonorTarget(h)}
                                className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                                title="Batalkan honor"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Data Pengajar */}
      {tab === 'teachers' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {data.teachers.length === 0 ? (
            <EmptyState title="Belum ada data pengajar" description="Tambahkan instruktur atau pengajar beserta tarif mengajar per jam." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#10243A] text-white text-xs">
                  <tr>
                    <th className="text-left font-semibold px-4 py-3">Nama Pengajar</th>
                    <th className="text-left font-semibold px-4 py-3">Mata Pelajaran</th>
                    <th className="text-right font-semibold px-4 py-3">Tarif / Jam</th>
                    <th className="text-left font-semibold px-4 py-3">WhatsApp</th>
                    <th className="text-left font-semibold px-4 py-3">Status</th>
                    {canWrite && <th className="text-right font-semibold px-4 py-3">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.teachers.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-xs font-semibold text-[#10243A]">{t.nama}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{t.mataPelajaran}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs font-semibold">{formatRupiah(t.tarifPerJam)}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{t.whatsapp || '-'}</td>
                      <td className="px-4 py-3"><StatusText status={t.aktif ? 'Aktif' : 'Nonaktif'} /></td>
                      {canWrite && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => {
                                setEditTeacher(t);
                                setTForm({ nama: t.nama, mataPelajaran: t.mataPelajaran, tarifPerJam: String(t.tarifPerJam), whatsapp: t.whatsapp, aktif: t.aktif });
                                setTeacherModal(true);
                              }}
                              className="p-1.5 text-slate-500 hover:text-[#10243A] hover:bg-slate-100 rounded-md cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {isAdmin && (
                              <button onClick={() => setDelTeacher(t)} className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Gaji Staf */}
      {tab === 'salary' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {data.staffSalaries.length === 0 ? (
            <EmptyState title="Belum ada pencatatan gaji staf" description="Tambahkan data staf terlebih dahulu, lalu catat pembayaran gaji bulanan." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#10243A] text-white text-xs">
                  <tr>
                    <th className="text-left font-semibold px-4 py-3">No. Transaksi</th>
                    <th className="text-left font-semibold px-4 py-3">Staf & Jabatan</th>
                    <th className="text-left font-semibold px-4 py-3">Periode</th>
                    <th className="text-right font-semibold px-4 py-3">Gaji + Tunj. - Pot.</th>
                    <th className="text-right font-semibold px-4 py-3">Total Bayar</th>
                    <th className="text-left font-semibold px-4 py-3">Status</th>
                    {canWrite && <th className="text-right font-semibold px-4 py-3">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...data.staffSalaries].sort((a, b) => b.tanggalBayar.localeCompare(a.tanggalBayar)).map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs">{s.nomorTransaksi}</td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-semibold text-[#10243A]">{s.staffNama}</div>
                        <div className="text-[11px] text-slate-500">{s.jabatan}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{s.periode}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[11px] text-slate-600 whitespace-nowrap">
                        {formatRupiah(s.gajiPokok)} + {formatRupiah(s.tunjangan)} - {formatRupiah(s.potongan)}
                      </td>
                      <td className={`px-4 py-3 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${s.status === 'dibatalkan' ? 'line-through text-slate-400' : 'text-[#10243A]'}`}>
                        {formatRupiah(s.totalBayar)}
                      </td>
                      <td className="px-4 py-3"><StatusText status={s.status} /></td>
                      {canWrite && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {s.status === 'belum_dibayar' && (
                              <button
                                onClick={() => {
                                  setPaySalaryTarget(s);
                                  setPayAkunId(activeAccounts[0]?.id || '');
                                  setPayTanggal(todayISO());
                                }}
                                className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                                title="Bayar gaji sekarang"
                              >
                                <CheckCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {s.status !== 'dibatalkan' && (
                              <button
                                onClick={() => setVoidSalaryTarget(s)}
                                className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                                title="Batalkan gaji"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Data Staf */}
      {tab === 'staff' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {data.staff.length === 0 ? (
            <EmptyState title="Belum ada data staf" description="Tambahkan staf operasional dan administrasi lembaga beserta gaji pokoknya." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#10243A] text-white text-xs">
                  <tr>
                    <th className="text-left font-semibold px-4 py-3">Nama Staf</th>
                    <th className="text-left font-semibold px-4 py-3">Jabatan</th>
                    <th className="text-right font-semibold px-4 py-3">Gaji Pokok</th>
                    <th className="text-right font-semibold px-4 py-3">Tunjangan Default</th>
                    <th className="text-left font-semibold px-4 py-3">Status</th>
                    {canWrite && <th className="text-right font-semibold px-4 py-3">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.staff.map((st) => (
                    <tr key={st.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-xs font-semibold text-[#10243A]">{st.nama}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{st.jabatan}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">{formatRupiah(st.gajiPokok)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">{formatRupiah(st.tunjanganDefault)}</td>
                      <td className="px-4 py-3"><StatusText status={st.aktif ? 'Aktif' : 'Nonaktif'} /></td>
                      {canWrite && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => {
                                setEditStaff(st);
                                setSForm({ nama: st.nama, jabatan: st.jabatan, gajiPokok: String(st.gajiPokok), tunjanganDefault: String(st.tunjanganDefault), whatsapp: st.whatsapp, aktif: st.aktif });
                                setStaffModal(true);
                              }}
                              className="p-1.5 text-slate-500 hover:text-[#10243A] hover:bg-slate-100 rounded-md cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {isAdmin && (
                              <button onClick={() => setDelStaff(st)} className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <Modal open={teacherModal} onClose={() => setTeacherModal(false)} title={editTeacher ? 'Edit Pengajar' : 'Tambah Pengajar'} maxWidth="max-w-lg">
        <form onSubmit={submitTeacher} className="space-y-4">
          <div><label className={labelCls}>Nama Pengajar</label><input required value={tForm.nama} onChange={(e) => setTForm({ ...tForm, nama: e.target.value })} className={inputCls} /></div>
          <div><label className={labelCls}>Mata Pelajaran / Kompetensi</label><input required value={tForm.mataPelajaran} onChange={(e) => setTForm({ ...tForm, mataPelajaran: e.target.value })} className={inputCls} /></div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className={labelCls}>Tarif per Jam (IDR)</label><input type="number" min={0} required value={tForm.tarifPerJam} onChange={(e) => setTForm({ ...tForm, tarifPerJam: e.target.value })} className={`${inputCls} font-mono`} /></div>
            <div><label className={labelCls}>Nomor WhatsApp</label><input value={tForm.whatsapp} onChange={(e) => setTForm({ ...tForm, whatsapp: e.target.value })} className={inputCls} /></div>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-[#10243A]"><input type="checkbox" checked={tForm.aktif} onChange={(e) => setTForm({ ...tForm, aktif: e.target.checked })} />Status Aktif</label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setTeacherModal(false)} className={btnSecondary}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimary}>{saving ? 'Menyimpan...' : 'Simpan'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={staffModal} onClose={() => setStaffModal(false)} title={editStaff ? 'Edit Staf' : 'Tambah Staf'} maxWidth="max-w-lg">
        <form onSubmit={submitStaff} className="space-y-4">
          <div><label className={labelCls}>Nama Staf</label><input required value={sForm.nama} onChange={(e) => setSForm({ ...sForm, nama: e.target.value })} className={inputCls} /></div>
          <div><label className={labelCls}>Jabatan</label><input required value={sForm.jabatan} onChange={(e) => setSForm({ ...sForm, jabatan: e.target.value })} className={inputCls} /></div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className={labelCls}>Gaji Pokok (IDR)</label><input type="number" min={0} required value={sForm.gajiPokok} onChange={(e) => setSForm({ ...sForm, gajiPokok: e.target.value })} className={`${inputCls} font-mono`} /></div>
            <div><label className={labelCls}>Tunjangan Default (IDR)</label><input type="number" min={0} value={sForm.tunjanganDefault} onChange={(e) => setSForm({ ...sForm, tunjanganDefault: e.target.value })} className={`${inputCls} font-mono`} /></div>
          </div>
          <div><label className={labelCls}>Nomor WhatsApp</label><input value={sForm.whatsapp} onChange={(e) => setSForm({ ...sForm, whatsapp: e.target.value })} className={inputCls} /></div>
          <label className="flex items-center gap-2 text-xs font-medium text-[#10243A]"><input type="checkbox" checked={sForm.aktif} onChange={(e) => setSForm({ ...sForm, aktif: e.target.checked })} />Status Aktif</label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setStaffModal(false)} className={btnSecondary}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimary}>{saving ? 'Menyimpan...' : 'Simpan'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={honorModal} onClose={() => setHonorModal(false)} title="Input Honor Pengajar" subtitle="Total honor dihitung otomatis: Jumlah Jam × Tarif per Jam.">
        <form onSubmit={submitHonor} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelCls}>Pilih Pengajar</label>
              <select
                required
                value={hForm.teacherId}
                onChange={(e) => {
                  const t = data.teachers.find((x) => x.id === e.target.value);
                  setHForm({ ...hForm, teacherId: e.target.value, tarifPerJam: String(t?.tarifPerJam || 0) });
                }}
                className={inputCls}
              >
                <option value="">-- Pilih Pengajar --</option>
                {data.teachers.map((t) => <option key={t.id} value={t.id}>{t.nama} – {t.mataPelajaran}</option>)}
              </select>
            </div>
            <div><label className={labelCls}>Periode (YYYY-MM)</label><input type="month" required value={hForm.periode} onChange={(e) => setHForm({ ...hForm, periode: e.target.value })} className={inputCls} /></div>
            <div><label className={labelCls}>Jumlah Jam Mengajar</label><input type="number" step="0.5" min={0.5} required value={hForm.jumlahJam} onChange={(e) => setHForm({ ...hForm, jumlahJam: e.target.value })} className={`${inputCls} font-mono`} /></div>
            <div><label className={labelCls}>Tarif per Jam (IDR)</label><input type="number" min={1} required value={hForm.tarifPerJam} onChange={(e) => setHForm({ ...hForm, tarifPerJam: e.target.value })} className={`${inputCls} font-mono`} /></div>
            <div className="flex flex-col justify-end">
              <div className="p-2.5 bg-[#F4F6F9] rounded-lg text-xs">
                Total Honor: <span className="font-mono font-bold text-[#10243A] ml-1">{formatRupiah(totalHonorPreview)}</span>
              </div>
            </div>
            <div><label className={labelCls}>Status Pembayaran</label><select value={hForm.status} onChange={(e) => setHForm({ ...hForm, status: e.target.value as 'belum_dibayar' | 'dibayar' })} className={inputCls}><option value="dibayar">Dibayar (Otomatis ke Pengeluaran)</option><option value="belum_dibayar">Belum Dibayar</option></select></div>
            <div><label className={labelCls}>Tanggal Bayar</label><input type="date" value={hForm.tanggalBayar} onChange={(e) => setHForm({ ...hForm, tanggalBayar: e.target.value })} className={inputCls} /></div>
            {hForm.status === 'dibayar' && (
              <>
                <div><label className={labelCls}>Akun Sumber Dana</label><select required value={hForm.akunId} onChange={(e) => setHForm({ ...hForm, akunId: e.target.value })} className={inputCls}><option value="">-- Pilih Akun --</option>{activeAccounts.map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}</select></div>
                <div><label className={labelCls}>Metode</label><select value={hForm.metodePembayaran} onChange={(e) => setHForm({ ...hForm, metodePembayaran: e.target.value })} className={inputCls}>{PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}</select></div>
              </>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setHonorModal(false)} className={btnSecondary}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimary}>{saving ? 'Menyimpan...' : 'Simpan Honor'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={salaryModal} onClose={() => setSalaryModal(false)} title="Input Gaji Staf" subtitle="Total bayar = Gaji Pokok + Tunjangan - Potongan.">
        <form onSubmit={submitSalary} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelCls}>Pilih Staf</label>
              <select
                required
                value={salForm.staffId}
                onChange={(e) => {
                  const s = data.staff.find((x) => x.id === e.target.value);
                  setSalForm({ ...salForm, staffId: e.target.value, gajiPokok: String(s?.gajiPokok || 0), tunjangan: String(s?.tunjanganDefault || 0) });
                }}
                className={inputCls}
              >
                <option value="">-- Pilih Staf --</option>
                {data.staff.map((s) => <option key={s.id} value={s.id}>{s.nama} – {s.jabatan}</option>)}
              </select>
            </div>
            <div><label className={labelCls}>Periode</label><input type="month" required value={salForm.periode} onChange={(e) => setSalForm({ ...salForm, periode: e.target.value })} className={inputCls} /></div>
            <div><label className={labelCls}>Gaji Pokok (IDR)</label><input type="number" min={0} required value={salForm.gajiPokok} onChange={(e) => setSalForm({ ...salForm, gajiPokok: e.target.value })} className={`${inputCls} font-mono`} /></div>
            <div><label className={labelCls}>Tunjangan (IDR)</label><input type="number" min={0} value={salForm.tunjangan} onChange={(e) => setSalForm({ ...salForm, tunjangan: e.target.value })} className={`${inputCls} font-mono`} /></div>
            <div><label className={labelCls}>Potongan (IDR)</label><input type="number" min={0} value={salForm.potongan} onChange={(e) => setSalForm({ ...salForm, potongan: e.target.value })} className={`${inputCls} font-mono`} /></div>
            <div className="sm:col-span-2 p-3 bg-[#F4F6F9] rounded-lg text-xs">
              Total Pembayaran Bersih: <span className="font-mono font-bold text-[#10243A] ml-1">{formatRupiah(totalSalaryPreview)}</span>
            </div>
            <div><label className={labelCls}>Status</label><select value={salForm.status} onChange={(e) => setSalForm({ ...salForm, status: e.target.value as 'belum_dibayar' | 'dibayar' })} className={inputCls}><option value="dibayar">Dibayar (Otomatis ke Pengeluaran)</option><option value="belum_dibayar">Belum Dibayar</option></select></div>
            <div><label className={labelCls}>Tanggal Bayar</label><input type="date" value={salForm.tanggalBayar} onChange={(e) => setSalForm({ ...salForm, tanggalBayar: e.target.value })} className={inputCls} /></div>
            {salForm.status === 'dibayar' && (
              <>
                <div><label className={labelCls}>Akun Sumber Dana</label><select required value={salForm.akunId} onChange={(e) => setSalForm({ ...salForm, akunId: e.target.value })} className={inputCls}><option value="">-- Pilih Akun --</option>{activeAccounts.map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}</select></div>
                <div><label className={labelCls}>Metode</label><select value={salForm.metodePembayaran} onChange={(e) => setSalForm({ ...salForm, metodePembayaran: e.target.value })} className={inputCls}>{PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}</select></div>
              </>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setSalaryModal(false)} className={btnSecondary}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimary}>{saving ? 'Menyimpan...' : 'Simpan Gaji'}</button>
          </div>
        </form>
      </Modal>

      {/* Pay Pending Modal */}
      <Modal
        open={Boolean(payHonorTarget || paySalaryTarget)}
        onClose={() => { setPayHonorTarget(null); setPaySalaryTarget(null); }}
        title="Konfirmasi Pembayaran"
        maxWidth="max-w-md"
      >
        <form onSubmit={confirmPayPending} className="space-y-4">
          <p className="text-sm text-slate-700">
            Membayar <strong>{payHonorTarget ? `Honor ${payHonorTarget.teacherNama}` : `Gaji ${paySalaryTarget?.staffNama}`}</strong> sebesar{' '}
            <strong className="font-mono">{formatRupiah(payHonorTarget?.totalHonor || paySalaryTarget?.totalBayar || 0)}</strong>.
          </p>
          <div><label className={labelCls}>Tanggal Bayar</label><input type="date" required value={payTanggal} onChange={(e) => setPayTanggal(e.target.value)} className={inputCls} /></div>
          <div><label className={labelCls}>Akun Sumber Dana</label><select required value={payAkunId} onChange={(e) => setPayAkunId(e.target.value)} className={inputCls}>{activeAccounts.map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}</select></div>
          <div><label className={labelCls}>Metode</label><select value={payMetode} onChange={(e) => setPayMetode(e.target.value)} className={inputCls}>{PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}</select></div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => { setPayHonorTarget(null); setPaySalaryTarget(null); }} className={btnSecondary}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimary}>{saving ? 'Memproses...' : 'Bayar & Jurnal'}</button>
          </div>
        </form>
      </Modal>

      <VoidModal
        open={Boolean(voidHonorTarget)}
        onClose={() => setVoidHonorTarget(null)}
        onConfirm={async (reason) => {
          if (!voidHonorTarget) return;
          setSaving(true);
          try {
            await voidTeacherHonor(voidHonorTarget, reason, data.cashMutations, data.journals, actor);
            notify('success', 'Honor dibatalkan dan jurnal koreksi tercatat.');
            setVoidHonorTarget(null);
          } catch (err) {
            notify('error', err instanceof Error ? err.message : 'Gagal membatalkan honor.');
          } finally { setSaving(false); }
        }}
        txLabel={voidHonorTarget?.nomorTransaksi || ''}
        loading={saving}
      />

      <VoidModal
        open={Boolean(voidSalaryTarget)}
        onClose={() => setVoidSalaryTarget(null)}
        onConfirm={async (reason) => {
          if (!voidSalaryTarget) return;
          setSaving(true);
          try {
            await voidStaffSalary(voidSalaryTarget, reason, data.cashMutations, data.journals, actor);
            notify('success', 'Gaji dibatalkan dan jurnal koreksi tercatat.');
            setVoidSalaryTarget(null);
          } catch (err) {
            notify('error', err instanceof Error ? err.message : 'Gagal membatalkan gaji.');
          } finally { setSaving(false); }
        }}
        txLabel={voidSalaryTarget?.nomorTransaksi || ''}
        loading={saving}
      />

      <ConfirmDialog
        open={Boolean(delTeacher)}
        onClose={() => setDelTeacher(null)}
        onConfirm={async () => {
          if (!delTeacher) return;
          setSaving(true);
          try {
            await deleteTeacher(delTeacher, actor);
            notify('success', 'Pengajar dihapus.');
            setDelTeacher(null);
          } catch (err) { notify('error', err instanceof Error ? err.message : 'Gagal menghapus.'); } finally { setSaving(false); }
        }}
        title="Hapus Data Pengajar"
        description={`Hapus pengajar "${delTeacher?.nama}" dari daftar master?`}
        loading={saving}
      />

      <ConfirmDialog
        open={Boolean(delStaff)}
        onClose={() => setDelStaff(null)}
        onConfirm={async () => {
          if (!delStaff) return;
          setSaving(true);
          try {
            await deleteStaff(delStaff, actor);
            notify('success', 'Staf dihapus.');
            setDelStaff(null);
          } catch (err) { notify('error', err instanceof Error ? err.message : 'Gagal menghapus.'); } finally { setSaving(false); }
        }}
        title="Hapus Data Staf"
        description={`Hapus staf "${delStaff?.nama}" dari daftar master?`}
        loading={saving}
      />
    </div>
  );
}
