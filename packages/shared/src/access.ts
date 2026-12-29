/**
 * Staff access: the portal menu as a tree, what each built-in role can do, and what a "custom" role may be given.
 * The API enforces custom permissions with this file (apps/api/src/security/custom-access.ts); the portal uses it for
 * the Roles & Access page, the side menu and the page guards. Add new portal pages here, or custom accounts never see them.
 */

export const ACCESS_ACTIONS = ['C', 'R', 'U', 'D'] as const
export type AccessAction = (typeof ACCESS_ACTIONS)[number]

/** Module id to the letters granted, e.g. { bookings: 'RU' }. */
export type Permissions = Record<string, string>

/** Why a box can never be ticked for a custom role. */
export type AccessLock = 'owner' | 'handler' | 'admin' | 'superadmin'

export interface AccessModule {
  id: string
  /** Translation key of the side menu, so the page uses exactly the menu's names. */
  labelKey: string
  label: string
  path?: string
  /** The actions that exist on this page. */
  actions: string
  locked?: Partial<Record<AccessAction, AccessLock>>
  /** Everyone has these; they cannot be unticked. */
  always?: string
  /** Opens by itself when one of these modules can be read. */
  derivedFrom?: string[]
  /** What the built-in roles do today. A lowercase letter means "own records only". */
  admin: string
  psychologist: string
  note?: { id: string; en: string }
}

export interface AccessGroup {
  id: string
  labelKey: string
  label: string
  children: AccessNode[]
}

export type AccessNode = AccessModule | AccessGroup

export const isAccessGroup = (node: AccessNode): node is AccessGroup => 'children' in node

const nav = (key: string) => `dashboard.${key}`

export const ACCESS_TREE: AccessNode[] = [
  { id: 'overview', labelKey: nav('navOverview'), label: 'Overview', path: '/dashboard', actions: 'R', always: 'R', admin: 'R', psychologist: 'R' },
  {
    id: 'g-forms', labelKey: nav('groupForms'), label: 'Formulir', children: [
      { id: 'forms-hub', labelKey: nav('navFormsAll'), label: 'Semua Aktivitas Formulir', path: '/dashboard/forms', actions: 'R', derivedFrom: ['mhcu', 'gsc'], admin: 'R', psychologist: 'r' },
      {
        id: 'g-mhcu', labelKey: nav('navFormMhcu'), label: 'MHCU', children: [
          { id: 'mhcu', labelKey: nav('navMhcuDashboard'), label: 'Dasbor MHCU', path: '/dashboard/assessments/mhcu', actions: 'RUD', locked: { D: 'owner' }, admin: 'RU', psychologist: 'ru', note: { id: 'Lihat berarti semua klien.', en: 'Read means every client.' } },
          { id: 'mhcu-invites', labelKey: nav('navMhcuInvites'), label: 'Undangan MHCU', path: '/dashboard/assessments/mhcu/invites', actions: 'CRD', admin: 'CRD', psychologist: '' },
          { id: 'mhcu-laporan', labelKey: nav('navMhcuReport'), label: 'Laporan MHCU', path: '/dashboard/mhcu-laporan', actions: 'R', always: 'R', admin: 'R', psychologist: 'R', note: { id: 'Dibuka dengan tautan dari Sheet.', en: 'Opened with the link from the Sheet.' } },
          { id: 'mhcu-settings', labelKey: nav('navMhcuSettings'), label: 'Pengaturan MHCU', path: '/dashboard/assessments/mhcu/settings', actions: 'RU', admin: 'RU', psychologist: '' },
        ],
      },
      {
        id: 'g-gsc', labelKey: nav('navFormGsc'), label: 'Goal System Compass', children: [
          { id: 'gsc', labelKey: nav('navGscResults'), label: 'Hasil GSC', path: '/dashboard/assessments/gsc', actions: 'RUD', locked: { D: 'owner' }, admin: 'RU', psychologist: 'RU' },
        ],
      },
      {
        id: 'g-free', labelKey: nav('navFormFree'), label: 'Sesi Gratis', children: [
          { id: 'free-session', labelKey: nav('navFreeSessionLeads'), label: 'Pendaftar Sesi Gratis', path: '/dashboard/free-session', actions: 'RUD', locked: { R: 'owner', U: 'owner', D: 'owner' }, admin: 'RU', psychologist: '' },
        ],
      },
    ],
  },
  {
    id: 'g-email', labelKey: nav('groupEmail'), label: 'Email', children: [
      { id: 'email-chats', labelKey: nav('navEmailChats'), label: 'Percakapan', path: '/dashboard/email/chats', actions: 'CR', admin: 'CR', psychologist: '', note: { id: 'Tambah berarti membalas lewat email.', en: 'Create means replying by e-mail.' } },
      { id: 'email-contacts', labelKey: nav('navEmailContacts'), label: 'Kontak', path: '/dashboard/email/contacts', actions: 'CRUD', admin: 'CRUD', psychologist: '' },
      { id: 'email-send', labelKey: nav('navEmailSend'), label: 'Kirim massal', path: '/dashboard/email/send', actions: 'CRUD', admin: 'CRUD', psychologist: '', note: { id: 'Ubah termasuk mengirim.', en: 'Update includes sending.' } },
    ],
  },
  {
    id: 'g-content', labelKey: nav('groupContent'), label: 'Konten Website', children: [
      { id: 'landing', labelKey: nav('navLanding'), label: 'Landing Content', path: '/dashboard/landing', actions: 'RU', admin: 'RU', psychologist: '' },
      { id: 'testimonials', labelKey: nav('navTestimonials'), label: 'Testimoni Klien', path: '/dashboard/testimonials', actions: 'RU', admin: 'RU', psychologist: '' },
      { id: 'featured', labelKey: nav('navFeaturedProducts'), label: 'Produk Featured', path: '/dashboard/featured-products', actions: 'CRUD', admin: 'CRUD', psychologist: '' },
      { id: 'share-previews', labelKey: nav('navSharePreviews'), label: 'Thumbnail Link', path: '/dashboard/share-previews', actions: 'RUD', admin: 'RUD', psychologist: '' },
      { id: 'site-settings', labelKey: nav('navSiteSettings'), label: 'Pengaturan Situs', path: '/dashboard/site-settings', actions: 'RU', admin: 'RU', psychologist: '' },
    ],
  },
  {
    id: 'g-team', labelKey: nav('groupTeam'), label: 'Tim & Psikolog', children: [
      { id: 'psychologists', labelKey: nav('navPsychologists'), label: 'Psychologists', path: '/dashboard/psychologists', actions: 'CRU', admin: 'CRU', psychologist: '' },
      { id: 'team', labelKey: nav('navTeam'), label: 'Tim di Website', path: '/dashboard/team', actions: 'CRUD', admin: 'CRUD', psychologist: '' },
      { id: 'profile', labelKey: nav('navProfile'), label: 'Profil Saya', path: '/dashboard/profile', actions: 'RU', admin: 'ru', psychologist: 'ru', note: { id: 'Hanya profil sendiri.', en: 'Own profile only.' } },
    ],
  },
  {
    id: 'g-research', labelKey: nav('groupResearch'), label: 'Riset & Publikasi', children: [
      { id: 'articles', labelKey: nav('navArticles'), label: 'Articles Management', path: '/dashboard/articles', actions: 'CRUD', admin: 'CRUD', psychologist: 'cru' },
      { id: 'sci-brief', labelKey: nav('navSciBrief'), label: 'Sci-Brief', path: '/dashboard/sci-brief', actions: 'CRUD', admin: 'CRUD', psychologist: '' },
      { id: 'measures', labelKey: nav('navMeasures'), label: 'Permintaan Alat Ukur', path: '/dashboard/measures', actions: 'RUD', admin: 'RUD', psychologist: '', note: { id: 'Ubah termasuk menyetujui dan mengunggah berkas.', en: 'Update includes approving and uploading the file.' } },
      { id: 'publications', labelKey: nav('navPublications'), label: 'Publikasi Ilmiah', path: '/dashboard/publications', actions: 'CRU', admin: 'CRU', psychologist: '' },
      { id: 'laboratory', labelKey: nav('navLab'), label: 'Laboratorium', path: '/dashboard/laboratory', actions: 'CRUD', admin: 'CRUD', psychologist: '' },
    ],
  },
  {
    id: 'g-operations', labelKey: nav('groupOperations'), label: 'Operasional', children: [
      { id: 'bookings', labelKey: nav('navBookings'), label: 'Reservasi & Booking', path: '/dashboard/bookings', actions: 'RUD', locked: { D: 'owner' }, admin: 'RU', psychologist: '' },
      { id: 'prayers', labelKey: nav('navPrayers'), label: 'Doa Pengunjung', path: '/dashboard/prayers', actions: 'RUD', admin: 'RUD', psychologist: '' },
      { id: 'ad-tracker', labelKey: nav('navTestTracking'), label: 'Pelacak Iklan', path: '/dashboard/test-tracking', actions: 'RU', admin: 'RU', psychologist: '', note: { id: 'Tab Koneksi hanya pemilik.', en: 'The Connections tab is owner only.' } },
      { id: 'traffic', labelKey: nav('navTraffic'), label: 'Traffic Monitor', path: '/dashboard/traffic', actions: 'R', admin: 'R', psychologist: '' },
    ],
  },
  {
    id: 'g-tools', labelKey: nav('groupTools'), label: 'Alat Bantu', children: [
      { id: 'qr', labelKey: nav('navQrGenerator'), label: 'QR Generator', path: '/dashboard/qr-generator', actions: 'CRUD', admin: 'CRUD', psychologist: 'CRUD' },
    ],
  },
  {
    id: 'g-wiki', labelKey: nav('groupWiki'), label: 'Wiki & Panduan', children: [
      { id: 'wiki-mhcu', labelKey: nav('navWikiMhcu'), label: 'Wiki MHCU', path: '/dashboard/wiki/mhcu', actions: 'R', admin: 'R', psychologist: 'R' },
    ],
  },
  {
    id: 'g-settings', labelKey: nav('groupSettings'), label: 'Pengaturan', children: [
      { id: 'account', labelKey: nav('navAccount'), label: 'Pengaturan Akun', path: '/dashboard/account', actions: 'RU', always: 'RU', admin: 'ru', psychologist: 'ru' },
      { id: 'reports', labelKey: nav('navReports'), label: 'Laporan Bug & Saran', path: '/dashboard/reports', actions: 'RUD', locked: { U: 'handler', D: 'owner' }, admin: 'R', psychologist: '' },
      { id: 'updates', labelKey: nav('navUpdates'), label: 'Riwayat Update', path: '/dashboard/updates', actions: 'CRUD', locked: { C: 'handler', U: 'handler', D: 'handler' }, admin: 'R', psychologist: '' },
      { id: 'users', labelKey: nav('navUsers'), label: 'Manajemen Staff', path: '/dashboard/users', actions: 'CRU', locked: { C: 'admin', U: 'admin' }, admin: 'CRU', psychologist: '' },
      { id: 'roles', labelKey: nav('navRoles'), label: 'Peran & Akses', path: '/dashboard/roles', actions: 'RU', locked: { R: 'superadmin', U: 'superadmin' }, admin: '', psychologist: '' },
    ],
  },
  {
    id: 'g-experimental', labelKey: nav('navExperimental'), label: 'Experimental', children: [
      { id: 'experimental-forms', labelKey: nav('navForms'), label: 'Forms', path: '/dashboard/experimental/forms', actions: 'R', locked: { R: 'owner' }, admin: '', psychologist: '' },
      { id: 'system-map', labelKey: nav('navSystemMap'), label: 'System Map', path: '/dashboard/experimental/system-map', actions: 'R', locked: { R: 'owner' }, admin: '', psychologist: '' },
    ],
  },
]

const flatten = (nodes: AccessNode[]): AccessModule[] => nodes.flatMap((node) => (isAccessGroup(node) ? flatten(node.children) : [node]))

export const ACCESS_MODULES: AccessModule[] = flatten(ACCESS_TREE)

const byId = new Map(ACCESS_MODULES.map((module) => [module.id, module]))

/** May this box be ticked (or unticked) for a custom role? */
export const isGrantable = (module: AccessModule, action: AccessAction): boolean =>
  module.actions.includes(action) && !module.locked?.[action] && !module.derivedFrom && !module.always?.includes(action)

/** May a custom role with these permissions do this? */
export const hasAccess = (permissions: Permissions | null | undefined, moduleId: string, action: AccessAction): boolean => {
  const module = byId.get(moduleId)
  if (!module) return false
  if (module.always?.includes(action)) return true
  if (module.derivedFrom) return action === 'R' && module.derivedFrom.some((id) => hasAccess(permissions, id, 'R'))
  // Checked again here, so a stored value can never open a locked box.
  return isGrantable(module, action) && Boolean(permissions?.[moduleId]?.includes(action))
}

/** Ticks or unticks one box. Adding anything also adds "read"; removing "read" removes the rest. */
export const setPermission = (permissions: Permissions, moduleId: string, action: AccessAction, on: boolean): Permissions => {
  const module = byId.get(moduleId)
  if (!module || !isGrantable(module, action)) return permissions
  const letters = new Set((permissions[moduleId] ?? '').split(''))
  if (on) {
    letters.add(action)
    if (isGrantable(module, 'R')) letters.add('R')
  } else if (action === 'R') letters.clear()
  else letters.delete(action)
  const next = { ...permissions }
  const value = ACCESS_ACTIONS.filter((letter) => letters.has(letter)).join('')
  if (value) next[moduleId] = value
  else delete next[moduleId]
  return next
}

/** Keeps only real, grantable boxes. Anything else sent by a browser is dropped. */
export const sanitizePermissions = (input: unknown): Permissions => {
  if (!input || typeof input !== 'object') return {}
  let result: Permissions = {}
  for (const module of ACCESS_MODULES) {
    const value = Object.prototype.hasOwnProperty.call(input, module.id) ? (input as Record<string, unknown>)[module.id] : undefined
    if (typeof value !== 'string') continue
    for (const action of ACCESS_ACTIONS) if (value.includes(action)) result = setPermission(result, module.id, action, true)
  }
  return result
}

/** The module a portal address belongs to (the longest matching path). */
export const moduleForPath = (pathname: string): AccessModule | null => {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/dashboard') return byId.get('overview')!
  // The old combined results page follows the two form modules.
  if (path === '/dashboard/assessments') return byId.get('forms-hub')!
  let best: AccessModule | null = null
  for (const module of ACCESS_MODULES) {
    if (!module.path || module.path === '/dashboard') continue
    if ((path === module.path || path.startsWith(`${module.path}/`)) && module.path.length > (best?.path?.length ?? 0)) best = module
  }
  return best
}

/** May a custom role open this portal address? Unknown addresses are refused. */
export const canOpenPath = (permissions: Permissions | null | undefined, pathname: string): boolean => {
  const module = moduleForPath(pathname)
  return Boolean(module) && hasAccess(permissions, module!.id, 'R')
}
