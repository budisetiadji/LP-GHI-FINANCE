import React, { useMemo, useRef, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import {
  Student,
  StudentGender,
  StudentStatus,
  UserProfile,
  formatRupiah,
  formatTanggal,
  todayISO,
} from '../types';
import { TRAINING_PROGRAMS } from '../data/defaults';
import { Actor, deleteStudent, importStudentsBulk, saveStudent } from '../services/financeService';
import { exportToExcel, parseStudentsExcel } from '../utils/exportUtils';
import {
  ConfirmDialog,
  EmptyState,
  Modal,
  PageHeader,
  StatusText,
  btnPrimary,
  btnSecondary,
  inputCls,
  labelCls,
} from '../components/UiPrimitives';

export function StudentsPage({
  students,
  userProfile,
  actor,
  notify,
}: {
  students: Student[];
  userProfile: UserProfile;
  actor: Actor;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const canWrite = userProfile.role === 'admin' || userProfile.role === 'bendahara';
  const isAdmin = userProfile.role === 'admin';
  const fileRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState('');
  const [filterProgram, setFilterProgram] = useState('');
  const [filterAngkatan, setFilterAngkatan] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [deleting, setDeleting] = useState<Student | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    nis: '',
    nama: '',
    jenisKelamin: 'Laki-laki' as StudentGender,
    alamat: '',
    whatsapp: '',
    program: TRAINING_PROGRAMS[0],
    angkatan: String(new Date().getFullYear()),
    tanggalMasuk: todayISO(),
    totalBiaya: '0',
    status: 'Aktif' as StudentStatus,
  });

  const programs = useMemo(() => {
    const s = new Set<string>(TRAINING_PROGRAMS);
    students.forEach((st) => st.program && s.add(st.program));
    return Array.from(s).sort();
  }, [students]);

  const angkatans = useMemo(() => {
    const s = new Set<string>();
    students.forEach((st) => st.angkatan && s.add(st.angkatan));
    return Array.from(s).sort().reverse();
  }, [students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((st) => {
      if (filterProgram && st.program !== filterProgram) return false;
      if (filterAngkatan && st.angkatan !== filterAngkatan) return false;
      if (!q) return true;
      return (
        st.nama.toLowerCase().includes(q) ||
        st.nis.toLowerCase().includes(q) ||
        st.whatsapp.toLowerCase().includes(q) ||
        st.program.toLowerCase().includes(q)
      );
    });
  }, [students, search, filterProgram, filterAngkatan]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      nis: `GHI-${new Date().getFullYear()}-${String(students.length + 1).padStart(3, '0')}`,
      nama: '',
      jenisKelamin: 'Laki-laki',
      alamat: '',
      whatsapp: '',
      program: TRAINING_PROGRAMS[0],
      angkatan: String(new Date().getFullYear()),
      tanggalMasuk: todayISO(),
      totalBiaya: '15000000',
      status: 'Aktif',
    });
    setModalOpen(true);
  };

  const openEdit = (st: Student) => {
    setEditing(st);
    setForm({
      nis: st.nis,
      nama: st.nama,
      jenisKelamin: st.jenisKelamin,
      alamat: st.alamat,
      whatsapp: st.whatsapp,
      program: st.program,
      angkatan: st.angkatan,
      tanggalMasuk: st.tanggalMasuk,
      totalBiaya: String(st.totalBiaya),
      status: st.status,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveStudent(
        {
          ...form,
          totalBiaya: Number(form.totalBiaya) || 0,
        },
        actor,
        editing?.id
      );
      notify('success', editing ? 'Data siswa berhasil diperbarui.' : 'Data siswa baru berhasil ditambahkan.');
      setModalOpen(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan data siswa.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setSaving(true);
    try {
      await deleteStudent(deleting, actor);
      notify('success', `Data siswa ${deleting.nama} berhasil dihapus.`);
      setDeleting(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menghapus siswa.');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    exportToExcel(
      `Data_Siswa_GHI_${todayISO()}.xlsx`,
      'Data_Siswa',
      ['Nomor Induk', 'Nama Lengkap', 'Jenis Kelamin', 'Alamat', 'Nomor WhatsApp', 'Program Pelatihan', 'Angkatan', 'Tanggal Masuk', 'Total Biaya Pendidikan', 'Status'],
      filtered.map((s) => [s.nis, s.nama, s.jenisKelamin, s.alamat, s.whatsapp, s.program, s.angkatan, s.tanggalMasuk, s.totalBiaya, s.status])
    );
    notify('success', 'Data siswa berhasil diekspor ke Excel.');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaving(true);
    try {
      const parsed = await parseStudentsExcel(file);
      if (parsed.length === 0) {
        notify('error', 'File tidak berisi baris valid (pastikan ada kolom NIS / Nomor Induk dan Nama).');
      } else {
        const count = await importStudentsBulk(parsed, actor);
        notify('success', `${count} data siswa berhasil diimpor dari Excel.`);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengimpor file Excel.');
    } finally {
      setSaving(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Data Siswa"
        subtitle={`Total ${students.length} siswa terdaftar · ${students.filter((s) => s.status === 'Aktif').length} siswa aktif`}
        actions={
          <>
            <button onClick={handleExport} className={btnSecondary}>
              <Download className="w-4 h-4" />
              Export Excel
            </button>
            {canWrite && (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={handleImport}
                />
                <button onClick={() => fileRef.current?.click()} disabled={saving} className={btnSecondary}>
                  <Upload className="w-4 h-4" />
                  Import Excel
                </button>
                <button onClick={openAdd} className={btnPrimary}>
                  <Plus className="w-4 h-4" />
                  Tambah Siswa
                </button>
              </>
            )}
          </>
        }
      />

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari NIS, nama lengkap, WhatsApp, atau program..."
            className={`${inputCls} pl-9`}
          />
        </div>
        <select value={filterProgram} onChange={(e) => setFilterProgram(e.target.value)} className={inputCls}>
          <option value="">Semua Program</option>
          {programs.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
        <select value={filterAngkatan} onChange={(e) => setFilterAngkatan(e.target.value)} className={inputCls}>
          <option value="">Semua Angkatan</option>
          {angkatans.map((a) => (
            <option key={a} value={a}>Angkatan {a}</option>
          ))}
        </select>
      </div>

      {/* Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            title="Belum ada data siswa"
            description="Tambahkan siswa baru secara manual atau impor daftar siswa sekaligus menggunakan file Excel (.xlsx / .csv)."
            action={
              canWrite ? (
                <button onClick={openAdd} className={btnPrimary}>
                  <Plus className="w-4 h-4" />
                  Tambah Siswa Pertama
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#10243A] text-white text-xs">
                <tr>
                  <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Nomor Induk</th>
                  <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Nama Lengkap</th>
                  <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Program & Angkatan</th>
                  <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">WhatsApp</th>
                  <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Tgl Masuk</th>
                  <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">Total Biaya</th>
                  <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Status</th>
                  {canWrite && <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">{st.nis}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#10243A] text-xs">{st.nama}</div>
                      <div className="text-[11px] text-slate-500">{st.jenisKelamin} · {st.alamat || '-'}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <div>{st.program}</div>
                      <div className="text-[11px] text-slate-400">Angkatan {st.angkatan}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">{st.whatsapp || '-'}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{formatTanggal(st.tanggalMasuk)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-xs font-semibold text-[#10243A] whitespace-nowrap">
                      {formatRupiah(st.totalBiaya)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={st.status} />
                    </td>
                    {canWrite && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => openEdit(st)}
                            className="p-1.5 text-slate-500 hover:text-[#10243A] hover:bg-slate-100 rounded-md cursor-pointer"
                            title="Edit siswa"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {isAdmin && (
                            <button
                              onClick={() => setDeleting(st)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                              title="Hapus siswa"
                            >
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

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
        subtitle="Pastikan total biaya pendidikan sesuai kontrak belajar siswa."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Nomor Induk (NIS)</label>
              <input
                type="text"
                required
                value={form.nis}
                onChange={(e) => setForm({ ...form, nis: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Nama Lengkap</label>
              <input
                type="text"
                required
                value={form.nama}
                onChange={(e) => setForm({ ...form, nama: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Jenis Kelamin</label>
              <select
                value={form.jenisKelamin}
                onChange={(e) => setForm({ ...form, jenisKelamin: e.target.value as StudentGender })}
                className={inputCls}
              >
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Nomor WhatsApp</label>
              <input
                type="text"
                value={form.whatsapp}
                onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                placeholder="08xxxxxxxxxx"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Program Pelatihan</label>
              <select
                value={form.program}
                onChange={(e) => setForm({ ...form, program: e.target.value })}
                className={inputCls}
              >
                {TRAINING_PROGRAMS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Angkatan</label>
              <input
                type="text"
                required
                value={form.angkatan}
                onChange={(e) => setForm({ ...form, angkatan: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Tanggal Masuk</label>
              <input
                type="date"
                required
                value={form.tanggalMasuk}
                onChange={(e) => setForm({ ...form, tanggalMasuk: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Total Biaya Pendidikan (IDR)</label>
              <input
                type="number"
                min={0}
                required
                value={form.totalBiaya}
                onChange={(e) => setForm({ ...form, totalBiaya: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className={labelCls}>Status Siswa</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as StudentStatus })}
                className={inputCls}
              >
                <option value="Aktif">Aktif</option>
                <option value="Lulus">Lulus</option>
                <option value="Cuti">Cuti</option>
                <option value="Nonaktif">Nonaktif</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Alamat Lengkap</label>
              <textarea
                rows={2}
                value={form.alamat}
                onChange={(e) => setForm({ ...form, alamat: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving ? 'Menyimpan...' : 'Simpan Data Siswa'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        title="Hapus Data Siswa"
        description={`Yakin ingin menghapus data siswa "${deleting?.nama}" (${deleting?.nis})? Tindakan ini tidak membatalkan histori kuitansi yang sudah tercatat.`}
        loading={saving}
      />
    </div>
  );
}
