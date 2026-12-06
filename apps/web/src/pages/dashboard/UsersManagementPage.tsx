import React, { useEffect, useState, useMemo, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../../features/auth/auth-context'
import { listAdminPsychologists } from '../../features/psychologists/psychologist-cms'

const springConfig = { type: 'spring', stiffness: 400, damping: 30 } as const

interface UserAccount {
  id: string
  email: string
  name: string
  role: 'superadmin' | 'admin' | 'psychologist' | 'custom'
  status: 'active' | 'suspended'
  psychologistId: string | null
  psychologistName: string | null
  lastLoginAt: string | null
  createdAt: string
}

export function UsersManagementPage() {
  const { accessToken, user: currentUser } = useAuth()

  const [users, setUsers] = useState<UserAccount[]>([])
  const [psychologists, setPsychologists] = useState<Array<{ id: string; name: string }>>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  // Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | 'superadmin' | 'admin' | 'psychologist' | 'custom'>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all')

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [isResetModalOpen, setIsResetModalOpen] = useState(false)
  const [selectedUser, setSelectedUser] = useState<UserAccount | null>(null)

  // Add User Form State
  const [newName, setNewName] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newRole, setNewRole] = useState<'superadmin' | 'admin' | 'psychologist'>('psychologist')
  const [newPsychologistId, setNewPsychologistId] = useState<string>('')
  const [isSubmittingAdd, setIsSubmittingAdd] = useState(false)

  // Reset Password State
  const [resetPasswordVal, setResetPasswordVal] = useState('')
  const [isSubmittingReset, setIsSubmittingReset] = useState(false)

  const fetchUsers = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const baseUrl = import.meta.env.VITE_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')
      const res = await fetch(`${baseUrl}/api/admin/users`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      })
      const json = await res.json()
      if (res.ok && json.status === 'success') {
        setUsers(json.data)
      } else {
        setError(json.message || 'Gagal memuat daftar staff.')
      }
    } catch {
      setError('Terjadi kendala jaringan saat memuat data staff.')
    } finally {
      setIsLoading(false)
    }
  }, [accessToken])

  const fetchPsychologistsList = useCallback(async () => {
    try {
      const data = await listAdminPsychologists({
        limit: 100,
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      })
      if (data && data.psychologists) {
        setPsychologists(data.psychologists)
      }
    } catch (err) {
      console.warn('Could not fetch psychologists list for selector', err)
    }
  }, [accessToken])

  useEffect(() => {
    fetchUsers()
    fetchPsychologistsList()
  }, [fetchUsers, fetchPsychologistsList])

  const handleToggleStatus = async (targetUser: UserAccount) => {
    if (targetUser.id === currentUser?.id) {
      alert('Anda tidak dapat menonaktifkan akun yang sedang digunakan saat ini.')
      return
    }

    const nextStatus = targetUser.status === 'active' ? 'suspended' : 'active'
    const confirmText =
      nextStatus === 'suspended'
        ? `Apakah Anda yakin ingin menonaktifkan akses akun ${targetUser.name} (${targetUser.email})?`
        : `Aktifkan kembali akses akun ${targetUser.name}?`

    if (!confirm(confirmText)) return

    try {
      const baseUrl = import.meta.env.VITE_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')
      const res = await fetch(`${baseUrl}/api/admin/users/${targetUser.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      })
      const json = await res.json()
      if (res.ok && json.status === 'success') {
        setFeedback({
          type: 'success',
          message: json.message || `Status berhasil diubah menjadi ${nextStatus}!`,
        })
        setUsers((prev) =>
          prev.map((u) => (u.id === targetUser.id ? { ...u, status: nextStatus } : u))
        )
      } else {
        setFeedback({ type: 'error', message: json.message || 'Gagal mengubah status akun.' })
      }
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Kesalahan jaringan.' })
    }
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmittingAdd(true)
    setFeedback(null)

    try {
      const baseUrl = import.meta.env.VITE_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')
      const res = await fetch(`${baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          password: newPassword,
          role: newRole,
          psychologistId: newRole === 'psychologist' && newPsychologistId ? newPsychologistId : null,
        }),
      })
      const json = await res.json()
      if (res.ok && json.status === 'success') {
        setFeedback({ type: 'success', message: newRole === 'psychologist' ? 'Psikolog baru ditambahkan dengan akses Laporan MHCU saja.' : 'Staff baru berhasil ditambahkan!' })
        setIsAddModalOpen(false)
        // Reset form
        setNewName('')
        setNewEmail('')
        setNewPassword('')
        setNewRole('psychologist')
        setNewPsychologistId('')
        fetchUsers()
      } else {
        setFeedback({ type: 'error', message: json.message || 'Gagal menambahkan staff.' })
      }
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Terjadi kesalahan jaringan.' })
    } finally {
      setIsSubmittingAdd(false)
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedUser) return
    setIsSubmittingReset(true)
    setFeedback(null)

    try {
      const baseUrl = import.meta.env.VITE_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')
      const res = await fetch(`${baseUrl}/api/admin/users/${selectedUser.id}/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ password: resetPasswordVal }),
      })
      const json = await res.json()
      if (res.ok && json.status === 'success') {
        setFeedback({
          type: 'success',
          message: `Password untuk akun ${selectedUser.email} berhasil direset!`,
        })
        setIsResetModalOpen(false)
        setSelectedUser(null)
        setResetPasswordVal('')
      } else {
        setFeedback({ type: 'error', message: json.message || 'Gagal mereset password.' })
      }
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Terjadi kesalahan jaringan.' })
    } finally {
      setIsSubmittingReset(false)
    }
  }

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchesSearch =
        u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (u.psychologistName && u.psychologistName.toLowerCase().includes(searchQuery.toLowerCase()))

      const matchesRole = roleFilter === 'all' || u.role === roleFilter
      const matchesStatus = statusFilter === 'all' || u.status === statusFilter

      return matchesSearch && matchesRole && matchesStatus
    })
  }, [users, searchQuery, roleFilter, statusFilter])

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full bg-gold-50 text-navy-800 border border-gold-200/60 mb-1">
            Access Control
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            Manajemen Staff & Akun Pengguna
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Kelola hak akses portal, akun administrator, kredensial psikolog, dan status keamanan akun.
          </p>
        </div>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setIsAddModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-navy-700 hover:bg-navy-700 text-white text-xs font-semibold rounded-xl transition-colors shadow-xs self-start sm:self-auto"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          <span>Tambah Staff Baru</span>
        </motion.button>
      </div>

      {/* Feedback Alerts */}
      <AnimatePresence>
        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={springConfig}
            className={`p-4 rounded-xl text-sm font-medium flex items-center justify-between ${
              feedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}
          >
            <span>{feedback.message}</span>
            <button
              onClick={() => setFeedback(null)}
              className="text-xs underline hover:no-underline ml-4"
            >
              Tutup
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="w-full sm:w-72 relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, email, atau psikolog..."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
          />
          <svg className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | 'superadmin' | 'admin' | 'psychologist' | 'custom')}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-gold-500/20"
          >
            <option value="all">Semua Role</option>
            <option value="superadmin">Superadmin</option>
            <option value="admin">Administrator</option>
            <option value="psychologist">Psikolog</option>
            <option value="custom">Custom</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'suspended')}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-gold-500/20"
          >
            <option value="all">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-slate-500 flex items-center justify-center gap-3">
            <div className="w-5 h-5 border-2 border-navy-700 border-t-transparent rounded-full animate-spin" />
            <span>Memuat data akun pengguna...</span>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 text-sm">
            {error}
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-sm">
            Tidak ada data akun yang sesuai dengan filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                  <th className="py-3 px-4">Nama & Email</th>
                  <th className="py-3 px-4">Role Portal</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Profil Terhubung</th>
                  <th className="py-3 px-4">Terakhir Login</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => (
                  <tr
                    key={u.id}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{u.name}</div>
                      <div className="text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                          u.role === 'superadmin'
                            ? 'bg-amber-50 text-amber-900 border border-amber-300/60'
                            : u.role === 'admin'
                            ? 'bg-gold-50 text-navy-800 border border-gold-200/60'
                            : 'bg-navy-50 text-navy-900 border border-navy-200/60'
                        }`}
                      >
                        {u.role.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                          u.status === 'active'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/60'
                            : 'bg-rose-50 text-rose-800 border border-rose-200/60'
                        }`}
                      >
                        {u.status === 'active' ? 'Aktif' : 'Suspended'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {u.psychologistName ? (
                        <div className="text-slate-800 font-medium">
                          {u.psychologistName}
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">-</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('id-ID') : 'Belum pernah login'}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          disabled={u.role === 'superadmin' && currentUser?.role !== 'superadmin'}
                          onClick={() => {
                            setSelectedUser(u)
                            setResetPasswordVal('')
                            setIsResetModalOpen(true)
                          }}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                          title="Reset Password"
                        >
                          Reset Pass
                        </button>
                        {u.id !== currentUser?.id && (u.role !== 'superadmin' || currentUser?.role === 'superadmin') && (
                          <button
                            onClick={() => handleToggleStatus(u)}
                            className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors ${
                              u.status === 'active'
                                ? 'text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/60'
                                : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/60'
                            }`}
                          >
                            {u.status === 'active' ? 'Suspend' : 'Aktifkan'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah Staff Baru */}
      <AnimatePresence>
        {isAddModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={springConfig}
              className="bg-white rounded-2xl border border-slate-200 p-6 max-w-md w-full shadow-xl space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="font-bold text-slate-900 text-base">
                  Tambah Akun Staff Baru
                </h3>
                <button
                  onClick={() => setIsAddModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 text-sm"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateUser} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Lengkap *
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Anggun Pratiwi, M.Psi."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Kerja *
                  </label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="e.g. staff@attentive.id"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password Awal * (Min 12 karakter)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={12}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 12 karakter..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Role Hak Akses *
                    </label>
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as 'superadmin' | 'admin' | 'psychologist')}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                    >
                      <option value="psychologist">Psikolog</option>
                      <option value="admin">Administrator</option>
                      {/* only a superadmin can create another superadmin (the server enforces this too) */}
                      {currentUser?.role === 'superadmin' && <option value="superadmin">Superadmin</option>}
                    </select>
                    {newRole === 'psychologist' && (
                      <p className="mt-1 text-[11px] text-slate-500">
                        Akun psikolog baru hanya mendapat Overview, Laporan MHCU, dan Pengaturan Akun. Super admin bisa menambah akses di Peran &amp; Akses.
                      </p>
                    )}
                  </div>

                  {newRole === 'psychologist' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Profil Direktori Terkait
                      </label>
                      <select
                        value={newPsychologistId}
                        onChange={(e) => setNewPsychologistId(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                      >
                        <option value="">Pilih profil direktori...</option>
                        {psychologists.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-xl transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingAdd}
                    className="px-4 py-2 bg-navy-700 hover:bg-navy-700 text-white text-xs font-semibold rounded-xl transition-colors shadow-xs disabled:opacity-50"
                  >
                    {isSubmittingAdd ? 'Menyimpan...' : 'Buat Akun'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Reset Password */}
      <AnimatePresence>
        {isResetModalOpen && selectedUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={springConfig}
              className="bg-white rounded-2xl border border-slate-200 p-6 max-w-sm w-full shadow-xl space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="font-bold text-slate-900 text-base">
                  Reset Password Staff
                </h3>
                <button
                  onClick={() => setIsResetModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 text-sm"
                >
                  ✕
                </button>
              </div>

              <p className="text-xs text-slate-600">
                Setel ulang kata sandi untuk akun <strong className="text-slate-900">{selectedUser.name}</strong> ({selectedUser.email}).
              </p>

              <form onSubmit={handleResetPassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password Baru * (Min 12 karakter)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={12}
                    value={resetPasswordVal}
                    onChange={(e) => setResetPasswordVal(e.target.value)}
                    placeholder="Masukkan password baru..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                  />
                </div>

                <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsResetModalOpen(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-xl transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingReset}
                    className="px-4 py-2 bg-navy-700 hover:bg-navy-700 text-white text-xs font-semibold rounded-xl transition-colors shadow-xs disabled:opacity-50"
                  >
                    {isSubmittingReset ? 'Mereset...' : 'Simpan Password'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
