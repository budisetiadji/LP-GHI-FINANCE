import React, { useState } from 'react';
import { Database, Download, Pencil, Plus, Power, ShieldCheck, Trash2 } from 'lucide-react';
import {
  AppDataState,
  InstitutionSettings,
  PRIMARY_SUPER_ADMIN_EMAIL,
  SUPER_ADMIN_EMAILS,
  UserProfile,
  UserRole,
  isSuperAdminEmail,
  roleLabel,
  todayISO,
} from '../types';
import {
  Actor,
  deleteRoleAssignment,
  saveRoleAssignment,
  saveSettings,
  updateUserProfileRole,
} from '../services/financeService';
import { downloadJsonFile } from '../utils/exportUtils';
import {
  ConfirmDialog,
  EmptyState,
  Modal,
  PageHeader,
  StatusText,
  btnGold,
  btnPrimary,
  btnSecondary,
  inputCls,
  labelCls,
} from '../components/UiPrimitives';

export function SettingsPage({
  data,
  userProfile,
  actor,
  notify,
  onInitMaster,
  initializing,
}: {
  data: AppDataState;
  userProfile: UserProfile;
  actor: Actor;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
  onInitMaster: () => void;
  initializing: boolean;
}) {
  const isAdmin = userProfile.role === 'admin';
  const [tab, setTab] = useState<'institution' | 'users' | 'audit' | 'backup'>(isAdmin ? 'institution' : 'audit');
  const [form, setForm] = useState<InstitutionSettings>(data.settings);
  const [saving, setSaving] = useState(false);

  const [roleModal, setRoleModal] = useState(false);
  const [editingRoleEmail, setEditingRoleEmail] = useState<string | null>(null);
  const [rForm, setRForm] = useState({ email: '', displayName: '', role: 'bendahara' as UserRole, active: true });
  const [delEmail, setDelEmail] = useState<string | null>(null);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSettings(form, actor);
      notify('success', 'Pengaturan lembaga berhasil disimpan.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveRoleAssignment(rForm, actor);
      notify(
        'success',
        editingRoleEmail
          ? `Data pengguna ${rForm.email} berhasil diperbarui.`
          : `Otorisasi role ${roleLabel(rForm.role)} untuk ${rForm.email} berhasil disimpan.`
      );
      setRoleModal(false);
      setEditingRoleEmail(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan pengguna.');
    } finally {
      setSaving(false);
    }
  };

  const openAddRoleModal = () => {
    setEditingRoleEmail(null);
    setRForm({ email: '', displayName: '', role: 'bendahara', active: true });
    setRoleModal(true);
  };

  const openEditRoleModal = (r: { email: string; displayName: string; role: UserRole; active: boolean }) => {
    setEditingRoleEmail(r.email);
    setRForm({ email: r.email, displayName: r.displayName, role: r.role, active: r.active });
    setRoleModal(true);
  };

  const handleToggleRoleActive = async (r: { email: string; displayName: string; role: UserRole; active: boolean }) => {
    try {
      await saveRoleAssignment({ ...r, active: !r.active }, actor);
      notify('success', `Akun ${r.email} ${!r.active ? 'diaktifkan' : 'dinonaktifkan'}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengubah status akun.');
    }
  };

  const handleToggleUserActive = async (u: UserProfile) => {
    try {
      await updateUserProfileRole(u, u.role, !u.active, actor);
      notify('success', `Status akun ${u.email} diubah menjadi ${!u.active ? 'Aktif' : 'Nonaktif'}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengubah status akun.');
    }
  };

  const handleBackup = () => {
    downloadJsonFile(`Backup_LP-GHI_Finance_${todayISO()}.json`, {
      exportedAt: new Date().toISOString(),
      app: 'LP-GHI FINANCE',
      data,
    });
    notify('success', 'Backup database JSON berhasil diunduh.');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pengaturan & Jejak Audit"
        subtitle="Kelola identitas lembaga, hak akses pengguna (Admin / Bendahara / Pimpinan), audit log, dan cadangan data."
      />

      <div className="inline-flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg">
        {isAdmin && (
          <>
            <button onClick={() => setTab('institution')} className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${tab === 'institution' ? 'bg-white text-[#10243A] shadow-sm' : 'text-slate-600'}`}>Identitas Lembaga</button>
            <button onClick={() => setTab('users')} className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${tab === 'users' ? 'bg-white text-[#10243A] shadow-sm' : 'text-slate-600'}`}>Manajemen Pengguna</button>
          </>
        )}
        <button onClick={() => setTab('audit')} className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${tab === 'audit' ? 'bg-white text-[#10243A] shadow-sm' : 'text-slate-600'}`}>Audit Log</button>
        {isAdmin && (
          <button onClick={() => setTab('backup')} className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${tab === 'backup' ? 'bg-white text-[#10243A] shadow-sm' : 'text-slate-600'}`}>Backup & Database</button>
        )}
      </div>

      {/* Institution Settings */}
      {tab === 'institution' && isAdmin && (
        <form onSubmit={handleSaveSettings} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className={labelCls}>Nama Aplikasi</label><input required value={form.namaAplikasi} onChange={(e) => setForm({ ...form, namaAplikasi: e.target.value })} className={inputCls} /></div>
            <div><label className={labelCls}>Nama Lembaga</label><input required value={form.namaLembaga} onChange={(e) => setForm({ ...form, namaLembaga: e.target.value })} className={inputCls} /></div>
            <div className="sm:col-span-2"><label className={labelCls}>Subjudul Aplikasi</label><input value={form.subjudul} onChange={(e) => setForm({ ...form, subjudul: e.target.value })} className={inputCls} /></div>
            <div className="sm:col-span-2"><label className={labelCls}>Alamat Lembaga</label><textarea rows={2} value={form.alamat} onChange={(e) => setForm({ ...form, alamat: e.target.value })} className={inputCls} /></div>
            <div><label className={labelCls}>Telepon / WhatsApp</label><input value={form.telepon} onChange={(e) => setForm({ ...form, telepon: e.target.value })} className={inputCls} /></div>
            <div><label className={labelCls}>Email Lembaga</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputCls} /></div>
            <div><label className={labelCls}>Website</label><input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} className={inputCls} /></div>
            <div><label className={labelCls}>URL Logo Lembaga</label><input value={form.logoUrl} onChange={(e) => setForm({ ...form, logoUrl: e.target.value })} className={inputCls} /></div>
            <div><label className={labelCls}>Bank Utama</label><input value={form.bankUtama} onChange={(e) => setForm({ ...form, bankUtama: e.target.value })} className={inputCls} /></div>
            <div><label className={labelCls}>Nomor Rekening Bank</label><input value={form.nomorRekening} onChange={(e) => setForm({ ...form, nomorRekening: e.target.value })} className={`${inputCls} font-mono`} /></div>
            <div><label className={labelCls}>Atas Nama Rekening</label><input value={form.atasNamaRekening} onChange={(e) => setForm({ ...form, atasNamaRekening: e.target.value })} className={inputCls} /></div>
            <div><label className={labelCls}>Tahun Buku Aktif</label><input type="number" min={2000} max={2100} value={form.tahunBuku} onChange={(e) => setForm({ ...form, tahunBuku: Number(e.target.value) })} className={`${inputCls} font-mono`} /></div>
            <div><label className={labelCls}>Nama Pimpinan</label><input value={form.namaPimpinan} onChange={(e) => setForm({ ...form, namaPimpinan: e.target.value })} className={inputCls} /></div>
            <div><label className={labelCls}>Nama Bendahara</label><input value={form.namaBendahara} onChange={(e) => setForm({ ...form, namaBendahara: e.target.value })} className={inputCls} /></div>
          </div>
          <div className="flex justify-end pt-3 border-t border-slate-100">
            <button type="submit" disabled={saving} className={btnPrimary}>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</button>
          </div>
        </form>
      )}

      {/* User Management */}
      {tab === 'users' && isAdmin && (
        <div className="space-y-6">
          <div className="bg-[#10243A] text-white rounded-xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[#D4AF37]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span className="text-xs font-bold uppercase tracking-wider">Konfigurasi Super Admin Utama</span>
              </div>
              <p className="text-xs text-slate-200 max-w-2xl leading-relaxed">
                Akses Administrator utama diverifikasi oleh backend menggunakan email Google yang terverifikasi.
                Pengguna biasa tidak dapat mengangkat dirinya sendiri menjadi Admin.
              </p>
              <div className="pt-1 flex flex-wrap gap-x-5 gap-y-1 text-xs">
                <span className="text-slate-300">
                  Admin Utama: <strong className="font-mono text-white">{PRIMARY_SUPER_ADMIN_EMAIL}</strong>
                </span>
                <span className="text-slate-300">
                  Daftar Super Admin Terdaftar: <strong className="font-mono text-[#D4AF37]">{SUPER_ADMIN_EMAILS.join(', ')}</strong>
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
              <div>
                <h2 className="text-sm font-bold text-[#10243A]">Daftar Otorisasi Email &amp; Role</h2>
                <p className="text-xs text-slate-500">Tambahkan, ubah hak akses, atau nonaktifkan akun pengguna sebelum maupun sesudah login Google.</p>
              </div>
              <button onClick={openAddRoleModal} className={btnPrimary}>
                <Plus className="w-4 h-4" />
                Tambah Pengguna
              </button>
            </div>
            {data.roleAssignments.length === 0 ? (
              <EmptyState title="Belum ada pengguna tambahan" description="Tambahkan email Bendahara atau Pimpinan agar mereka dapat mengakses sistem sesuai hak akses." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[#10243A] text-white text-xs">
                    <tr>
                      <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Nama</th>
                      <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Email</th>
                      <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Role</th>
                      <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Status</th>
                      <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.roleAssignments.map((r) => {
                      const protectedAdmin = isSuperAdminEmail(r.email);
                      return (
                        <tr key={r.email} className="hover:bg-slate-50">
                          <td className="px-4 py-3 text-xs font-semibold text-[#10243A] whitespace-nowrap">
                            {r.displayName}
                            {protectedAdmin && (
                              <span className="ml-2 text-[10px] font-bold uppercase tracking-wider text-[#B08E22]">Super Admin</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs font-mono text-slate-600 whitespace-nowrap">{r.email}</td>
                          <td className="px-4 py-3 text-xs font-medium text-[#10243A] whitespace-nowrap">{roleLabel(r.role)}</td>
                          <td className="px-4 py-3 whitespace-nowrap"><StatusText status={r.active ? 'Aktif' : 'Nonaktif'} /></td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => openEditRoleModal(r)}
                                title="Edit pengguna"
                                className="p-1.5 text-slate-500 hover:text-[#10243A] hover:bg-slate-100 rounded-md cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleToggleRoleActive(r)}
                                disabled={protectedAdmin}
                                title={r.active ? 'Nonaktifkan akun' : 'Aktifkan akun'}
                                className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-md cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setDelEmail(r.email)}
                                disabled={protectedAdmin}
                                title="Hapus otorisasi"
                                className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-[#10243A]">Akun Aktif yang Pernah Login</h2>
              <p className="text-xs text-slate-500">Perubahan role atau status akan langsung menyinkronkan izin akses akun terkait.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F4F6F9] text-xs text-slate-600">
                  <tr>
                    <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Nama</th>
                    <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Email</th>
                    <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Role</th>
                    <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Status</th>
                    <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.users.map((u) => {
                    const isSelf = u.uid === userProfile.uid;
                    const protectedAdmin = isSuperAdminEmail(u.email);
                    const locked = isSelf || protectedAdmin;
                    return (
                      <tr key={u.uid}>
                        <td className="px-4 py-3 text-xs font-semibold text-[#10243A] whitespace-nowrap">
                          {u.displayName}
                          {protectedAdmin && (
                            <span className="ml-2 text-[10px] font-bold uppercase tracking-wider text-[#B08E22]">Super Admin</span>
                          )}
                          {isSelf && !protectedAdmin && (
                            <span className="ml-2 text-[10px] font-medium text-slate-400">(Anda)</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs font-mono text-slate-600 whitespace-nowrap">{u.email}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <select
                            value={u.role}
                            disabled={locked}
                            onChange={async (e) => {
                              try {
                                await updateUserProfileRole(u, e.target.value as UserRole, u.active, actor);
                                notify('success', `Role ${u.email} diperbarui.`);
                              } catch (err) {
                                notify('error', err instanceof Error ? err.message : 'Gagal mengubah role.');
                              }
                            }}
                            className="text-xs px-2 py-1 border border-slate-300 rounded bg-white disabled:bg-slate-100 disabled:text-slate-500"
                          >
                            <option value="admin">Administrator</option>
                            <option value="bendahara">Bendahara</option>
                            <option value="pimpinan">Pimpinan</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap"><StatusText status={u.active ? 'Aktif' : 'Nonaktif'} /></td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            onClick={() => handleToggleUserActive(u)}
                            disabled={locked}
                            className={`text-xs font-semibold px-2.5 py-1 rounded-md border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                              u.active
                                ? 'border-amber-300 text-amber-800 hover:bg-amber-50'
                                : 'border-emerald-300 text-emerald-800 hover:bg-emerald-50'
                            }`}
                          >
                            {u.active ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Audit Log */}
      {tab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {data.auditLogs.length === 0 ? (
            <EmptyState
              title="Belum ada log audit tersedia"
              description={userProfile.role === 'bendahara' ? 'Jejak audit lengkap hanya dapat dibaca oleh Admin dan Pimpinan.' : 'Seluruh aktivitas penting akan tercatat secara otomatis dan permanen.'}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#10243A] text-white text-xs">
                  <tr>
                    <th className="text-left font-semibold px-4 py-3">Waktu</th>
                    <th className="text-left font-semibold px-4 py-3">Pengguna</th>
                    <th className="text-left font-semibold px-4 py-3">Aksi & Modul</th>
                    <th className="text-left font-semibold px-4 py-3">Ringkasan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...data.auditLogs].sort((a, b) => b.waktu.localeCompare(a.waktu)).map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 text-[11px] font-mono text-slate-600 whitespace-nowrap">
                        {new Date(log.waktu).toLocaleString('id-ID')}
                      </td>
                      <td className="px-4 py-2.5 text-xs">
                        <div className="font-semibold text-[#10243A]">{log.userName || log.userEmail}</div>
                        <div className="text-[11px] text-slate-400">{log.userRole}</div>
                      </td>
                      <td className="px-4 py-2.5 text-xs whitespace-nowrap">
                        <span className="font-semibold text-[#10243A]">{log.aksi}</span>
                        <span className="text-slate-400"> · {log.modul}</span>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-700">{log.ringkasan}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Backup & Init */}
      {tab === 'backup' && isAdmin && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="text-base font-bold text-[#10243A]">Backup Database JSON</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Unduh salinan lengkap seluruh koleksi data (siswa, pembayaran, pemasukan, pengeluaran,
              honor, gaji, akun kas, jurnal, COA, pengaturan, dan audit log) dalam format JSON untuk arsip lokal.
            </p>
            <button onClick={handleBackup} className={btnGold}>
              <Download className="w-4 h-4" />
              Unduh Backup JSON
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="text-base font-bold text-[#10243A]">Inisialisasi Master Data</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Buat ulang atau lengkapi Chart of Accounts standar, akun Kas Tunai & Rekening Bank default,
              serta pengaturan identitas awal Grand Hospitality Institute tanpa menghapus transaksi yang ada.
            </p>
            <button onClick={onInitMaster} disabled={initializing} className={btnPrimary}>
              <Database className="w-4 h-4" />
              {initializing ? 'Memproses...' : 'Inisialisasi Data Master'}
            </button>
          </div>
        </div>
      )}

      <Modal
        open={roleModal}
        onClose={() => { setRoleModal(false); setEditingRoleEmail(null); }}
        title={editingRoleEmail ? 'Edit Otorisasi Pengguna' : 'Tambah Otorisasi Pengguna'}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveRole} className="space-y-4">
          <div>
            <label className={labelCls}>Nama Lengkap</label>
            <input required value={rForm.displayName} onChange={(e) => setRForm({ ...rForm, displayName: e.target.value })} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Alamat Email Google</label>
            <input
              type="email"
              required
              disabled={Boolean(editingRoleEmail)}
              value={rForm.email}
              onChange={(e) => setRForm({ ...rForm, email: e.target.value })}
              placeholder="bendahara@ghi.ac.id"
              className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-500`}
            />
          </div>
          <div>
            <label className={labelCls}>Hak Akses (Role)</label>
            <select
              value={rForm.role}
              disabled={Boolean(editingRoleEmail && isSuperAdminEmail(editingRoleEmail))}
              onChange={(e) => setRForm({ ...rForm, role: e.target.value as UserRole })}
              className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-500`}
            >
              <option value="bendahara">Bendahara (Input transaksi, kas, pembayaran, honor, laporan)</option>
              <option value="pimpinan">Pimpinan (Dashboard &amp; laporan baca-saja)</option>
              <option value="admin">Administrator (Akses penuh)</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              disabled={Boolean(editingRoleEmail && isSuperAdminEmail(editingRoleEmail))}
              checked={rForm.active}
              onChange={(e) => setRForm({ ...rForm, active: e.target.checked })}
            />
            Akun Aktif
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => { setRoleModal(false); setEditingRoleEmail(null); }} className={btnSecondary}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimary}>{saving ? 'Menyimpan...' : 'Simpan'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(delEmail)}
        onClose={() => setDelEmail(null)}
        onConfirm={async () => {
          if (!delEmail) return;
          setSaving(true);
          try {
            await deleteRoleAssignment(delEmail, actor);
            notify('success', `Otorisasi ${delEmail} dihapus.`);
            setDelEmail(null);
          } catch (err) {
            notify('error', err instanceof Error ? err.message : 'Gagal menghapus.');
          } finally { setSaving(false); }
        }}
        title="Hapus Otorisasi Pengguna"
        description={`Cabut otorisasi akses untuk ${delEmail}?`}
        loading={saving}
      />
    </div>
  );
}
