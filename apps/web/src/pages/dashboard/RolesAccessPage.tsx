import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, Plus } from 'lucide-react'
import type { Permissions, UserRole } from '@attentiveid/shared'
import { useAuth } from '../../features/auth/auth-context'
import { useTx } from '../../features/i18n/use-tx'
import { listAdminPsychologists } from '../../features/psychologists/psychologist-cms'
import { AccessTable, RoleOverviewTable } from '../../features/staff-access/AccessTable'
import { ROLE_NAME, serverMessage, type BuiltInRole, type StaffAccount } from '../../features/staff-access/model'

interface Draft {
  id: string | null
  name: string
  email: string
  password: string
  role: UserRole
  /** Remembered while switching between "default" and "custom", so nothing ticked is lost. */
  builtIn: BuiltInRole
  permissions: Permissions
  psychologistId: string
  isSelf: boolean
  isOwner: boolean
}

// A new account starts report-only (custom, nothing ticked): that is how a new psychologist begins.
const newDraft = (): Draft => ({ id: null, name: '', email: '', password: '', role: 'custom', builtIn: 'admin', permissions: {}, psychologistId: '', isSelf: false, isOwner: false })

const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-navy-700 focus:ring-2 focus:ring-navy-700/20 focus:outline-none disabled:bg-slate-100 disabled:text-slate-600'
const primary = 'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-navy-700 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50'
const secondary = 'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100'

const api = async (token: string | null, path: string, method = 'GET', body?: unknown) => {
  const base = import.meta.env.VITE_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const json = await response.json().catch(() => null)
  return { ok: response.ok && json?.status === 'success', json }
}

/** Super admin only: who may open what, and the role of every account. */
export function RolesAccessPage() {
  const { accessToken, user } = useAuth()
  const { tx, isEn } = useTx()
  const [tab, setTab] = useState<'users' | 'roles'>('users')
  const [accounts, setAccounts] = useState<StaffAccount[] | null>(null)
  const [psychologists, setPsychologists] = useState<Array<{ id: string; name: string }>>([])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const roleName = (role: UserRole) => ROLE_NAME[role][isEn ? 1 : 0]

  const load = useCallback(async () => {
    try {
      const { ok, json } = await api(accessToken, '/api/admin/users')
      if (!ok || !Array.isArray(json.data)) throw new Error()
      setAccounts(json.data)
    } catch {
      setError(isEn ? 'The accounts could not be loaded.' : 'Daftar akun belum bisa dimuat.')
      setAccounts((current) => current ?? [])
    }
  }, [accessToken, isEn])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    listAdminPsychologists({ limit: 100, headers: { Authorization: `Bearer ${accessToken}` } })
      .then((data) => setPsychologists(data?.psychologists ?? []))
      .catch(() => setPsychologists([]))
  }, [accessToken])

  const open = (next: Draft) => {
    setError(null)
    setSaved(null)
    setDraft(next)
    window.scrollTo?.({ top: 0 })
  }
  const edit = (account: StaffAccount) =>
    open({
      id: account.id,
      name: account.name,
      email: account.email,
      password: '',
      role: account.role,
      builtIn: account.role === 'custom' ? 'psychologist' : account.role,
      permissions: account.permissions ?? {},
      psychologistId: account.psychologistId ?? '',
      isSelf: account.id === user?.id,
      isOwner: Boolean(account.isOwner),
    })
  const close = () => {
    setDraft(null)
    setError(null)
  }
  const change = (patch: Partial<Draft>) => setDraft((current) => (current ? { ...current, ...patch } : current))

  const locked = Boolean(draft?.isSelf || draft?.isOwner)
  const custom = draft?.role === 'custom'
  const linksProfile = draft?.role === 'psychologist' || custom

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!draft || locked) return
    setSaving(true)
    setError(null)
    const access = {
      role: draft.role,
      ...(draft.role === 'custom' ? { permissions: draft.permissions } : {}),
      ...(linksProfile ? { psychologistId: draft.psychologistId || null } : {}),
    }
    try {
      const result = draft.id
        ? await api(accessToken, `/api/admin/users/${draft.id}/access`, 'PUT', access)
        : await api(accessToken, '/api/admin/users', 'POST', { name: draft.name, email: draft.email, password: draft.password, ...access })
      if (!result.ok) {
        setError(serverMessage(result.json?.message, isEn) ?? tx('Perubahan belum tersimpan.', 'The change was not saved.'))
        return
      }
      setDraft(null)
      setSaved(tx(`Akses ${draft.name} disimpan.`, `Access for ${draft.name} saved.`))
      await load()
    } catch {
      setError(tx('Perubahan belum tersimpan. Periksa koneksi.', 'The change was not saved. Check the connection.'))
    } finally {
      setSaving(false)
    }
  }

  const breadcrumb = <p className="text-xs text-slate-500">{tx('Pengaturan', 'Settings')} / {tx('Peran & Akses', 'Roles & Access')}</p>
  const alert = error ? <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">{error}</p> : null

  if (draft) {
    const segment = (on: boolean) => `cursor-pointer rounded-md px-3 py-1.5 text-sm font-semibold disabled:cursor-not-allowed ${on ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'}`
    return (
      <form className="mx-auto max-w-5xl rounded-2xl border border-slate-200 bg-white shadow-xs" onSubmit={save}>
        <div className="border-b border-slate-200 px-4 py-4 sm:px-6">
          {breadcrumb}
          <h1 className="text-xl font-bold text-slate-900" data-route-heading tabIndex={-1}>{draft.id ? tx('Atur akses', 'Edit access') : tx('Tambah pengguna', 'Add user')}</h1>
        </div>
        <div className="space-y-6 px-4 py-5 sm:px-6">
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900">{tx('Informasi umum', 'General info')}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm font-medium text-slate-700">
                <span>{tx('Nama lengkap', 'Full name')} <span className="text-rose-600">*</span></span>
                <input className={field} disabled={Boolean(draft.id)} maxLength={120} onChange={(e) => change({ name: e.target.value })} required value={draft.name} />
              </label>
              <label className="space-y-1 text-sm font-medium text-slate-700">
                <span>Email <span className="text-rose-600">*</span></span>
                <input className={field} disabled={Boolean(draft.id)} onChange={(e) => change({ email: e.target.value })} required type="email" value={draft.email} />
              </label>
              {draft.id ? null : (
                <label className="space-y-1 text-sm font-medium text-slate-700">
                  <span>{tx('Password awal (min. 12 karakter)', 'First password (min. 12 characters)')} <span className="text-rose-600">*</span></span>
                  <input autoComplete="new-password" className={field} maxLength={128} minLength={12} onChange={(e) => change({ password: e.target.value })} required type="password" value={draft.password} />
                </label>
              )}
            </div>
          </section>

          <section className="space-y-3 border-t border-slate-200 pt-5">
            <h2 className="text-base font-semibold text-slate-900">{tx('Peran & akses', 'Role & access')}</h2>
            {locked ? (
              <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
                {draft.isSelf ? tx('Ini akunmu sendiri: perannya tidak bisa diubah, agar kamu tidak terkunci.', 'This is your own account: its role cannot be changed, so you cannot lock yourself out.') : tx('Akun pemilik: perannya tidak bisa diubah.', 'Owner account: its role cannot be changed.')}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-3">
              <div aria-label={tx('Jenis peran', 'Role type')} className="inline-flex rounded-lg bg-slate-100 p-1" role="group">
                <button aria-pressed={!custom} className={segment(!custom)} disabled={locked} onClick={() => change({ role: draft.builtIn })} type="button">{tx('Peran bawaan', 'Default role')}</button>
                <button aria-pressed={custom} className={segment(custom)} disabled={locked} onClick={() => change({ role: 'custom' })} type="button">{tx('Peran custom', 'Custom role')}</button>
              </div>
              {custom ? null : (
                <select aria-label={tx('Peran', 'Role')} className={`${field} sm:w-56`} disabled={locked} onChange={(e) => change({ role: e.target.value as BuiltInRole, builtIn: e.target.value as BuiltInRole })} value={draft.role}>
                  {(draft.id ? (['superadmin', 'admin', 'psychologist'] as const) : (['superadmin', 'admin'] as const)).map((role) => <option key={role} value={role}>{roleName(role)}</option>)}
                </select>
              )}
              {linksProfile ? (
                <select aria-label={tx('Profil psikolog terkait', 'Linked psychologist profile')} className={`${field} sm:w-72`} disabled={locked} onChange={(e) => change({ psychologistId: e.target.value })} value={draft.psychologistId}>
                  <option value="">{tx('Tanpa profil psikolog', 'No psychologist profile')}</option>
                  {psychologists.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              ) : null}
            </div>
            {custom ? <p className="text-xs text-slate-500">{tx('Tanpa centang, akun hanya mendapat halaman yang selalu aktif: Overview, Laporan MHCU, dan Pengaturan Akun.', 'With nothing ticked, the account only gets the always-on pages: Overview, MHCU Report and Account Settings.')}</p> : null}
            {draft.id ? null : <p className="text-xs text-slate-500">{tx('Psikolog baru: biarkan Peran custom tanpa centang dan pilih profilnya. Akses Psikolog penuh bisa diberikan setelah akun dibuat, lewat Atur akses.', 'New psychologist: leave Custom role with nothing ticked and pick the profile. Full Psychologist access can be given after the account exists, through Edit access.')}</p>}
            <AccessTable builtIn={draft.role === 'custom' ? null : draft.role} onChange={(permissions) => change({ permissions })} permissions={draft.permissions} />
          </section>
        </div>
        <div className="sticky bottom-0 space-y-2 rounded-b-2xl border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
          {alert}
          <div className="flex items-center justify-between gap-2">
            <button className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-sm font-semibold text-slate-700" onClick={close} type="button">
              <ArrowLeft aria-hidden="true" className="size-4" />
              {tx('Kembali', 'Back')}
            </button>
            <div className="flex gap-2">
              <button className={secondary} onClick={close} type="button">{tx('Batal', 'Cancel')}</button>
              <button className={primary} disabled={saving || locked} type="submit">{saving ? tx('Menyimpan…', 'Saving…') : tx('Simpan', 'Save')}</button>
            </div>
          </div>
        </div>
      </form>
    )
  }

  const term = search.trim().toLowerCase()
  const shown = (accounts ?? []).filter((account) => !term || `${account.name} ${account.email}`.toLowerCase().includes(term))

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {breadcrumb}
          <h1 className="text-2xl font-bold tracking-tight text-slate-900" data-route-heading tabIndex={-1}>{tx('Peran & Akses Staff', 'Staff Role & Access')}</h1>
        </div>
        <button className={primary} onClick={() => open(newDraft())} type="button">
          <Plus aria-hidden="true" className="size-4" />
          {tx('Tambah pengguna', 'Add user')}
        </button>
      </div>

      {saved ? <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">{saved}</p> : null}
      {alert}

      <div aria-label={tx('Bagian', 'Sections')} className="flex gap-5 border-b border-slate-200" role="tablist">
        {([['users', 'Pengguna', 'Users'], ['roles', 'Akses per peran', 'Access by role']] as const).map(([key, id, en]) => (
          <button aria-selected={tab === key} className={`cursor-pointer border-b-2 py-2 text-sm font-semibold ${tab === key ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500'}`} key={key} onClick={() => setTab(key)} role="tab" type="button">{tx(id, en)}</button>
        ))}
      </div>

      {tab === 'roles' ? (
        <RoleOverviewTable />
      ) : accounts === null ? (
        <p className="text-sm text-slate-500" role="status">{tx('Memuat…', 'Loading…')}</p>
      ) : (
        <div className="space-y-3">
          <input aria-label={tx('Cari pengguna', 'Search users')} className={`${field} sm:w-72`} onChange={(e) => setSearch(e.target.value)} placeholder={tx('Cari nama atau email…', 'Search name or e-mail…')} type="search" value={search} />
          <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {shown.length === 0 ? <li className="px-4 py-6 text-center text-sm text-slate-500">{tx('Tidak ada pengguna.', 'No users.')}</li> : null}
            {shown.map((account) => (
              <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4" key={account.id}>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold break-words text-slate-900">
                    {account.name}
                    {account.id === user?.id ? <span className="ml-2 text-xs font-medium text-slate-500">({tx('kamu', 'you')})</span> : null}
                    {account.status === 'active' ? null : <span className="ml-2 text-xs font-medium text-rose-700">({tx('nonaktif', 'suspended')})</span>}
                  </p>
                  <p className="text-xs break-all text-slate-500">{account.email}</p>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700">{roleName(account.role)}</span>
                  <button aria-label={`${tx('Atur akses', 'Edit access')}: ${account.name}`} className={secondary} onClick={() => edit(account)} type="button">{tx('Atur akses', 'Edit access')}</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
