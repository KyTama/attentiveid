import { canOpenPath, type UserDto } from '@attentiveid/shared'
import { canAccessExperimental } from '../experimental/access'
import { NAV_KEYWORDS, type NavSearchItem } from './nav-search'

export type PortalWorkspaceId = 'clinical' | 'growth' | 'studio'

export type PortalIconKey =
  | 'clinical'
  | 'growth'
  | 'studio'
  | 'overview'
  | 'bookings'
  | 'mhcu'
  | 'gsc'
  | 'forms'
  | 'funnel'
  | 'traffic'
  | 'email'
  | 'free-session'
  | 'landing'
  | 'team'
  | 'research'
  | 'testimonials'
  | 'site-settings'
  | 'system'
  | 'profile'
  | 'account'

export type BuiltInVisibility = 'all' | 'admin' | 'superadmin' | 'owner'

export interface PortalTabDef {
  id: string
  to: string
  labelKey: string
  defaultLabel: string
  visibility: BuiltInVisibility
  /** Exact route match (e.g. /dashboard/assessments/mhcu should not stay active on /invites or /settings). */
  exact?: boolean
  /** Additional path prefixes that activate this tab (e.g. /dashboard/assessments/mhcu/:id). */
  matchPrefixes?: readonly string[]
}

export interface PortalHubDef {
  id: string
  labelKey: string
  defaultLabel: string
  icon: PortalIconKey
  /** Single-page hub (no tab bar) OR multi-tab hub (in-page tab bar). */
  tabs: readonly PortalTabDef[]
}

export interface PortalWorkspaceDef {
  id: PortalWorkspaceId
  labelKey: string
  defaultLabel: string
  descriptionKey: string
  defaultDescription: string
  icon: PortalIconKey
  hubs: readonly PortalHubDef[]
}

export interface ResolvedPortalHub {
  id: string
  labelKey: string
  defaultLabel: string
  icon: PortalIconKey
  /** Destination path when clicking this sidebar item (first visible tab). */
  to: string
  tabs: PortalTabDef[]
}

export interface ResolvedPortalWorkspace {
  id: PortalWorkspaceId
  labelKey: string
  defaultLabel: string
  descriptionKey: string
  defaultDescription: string
  icon: PortalIconKey
  hubs: ResolvedPortalHub[]
}

export const PORTAL_WORKSPACES: readonly PortalWorkspaceDef[] = [
  {
    id: 'clinical',
    labelKey: 'dashboard.workspaceClinical',
    defaultLabel: 'Klinis & Klien',
    descriptionKey: 'dashboard.workspaceClinicalDesc',
    defaultDescription: 'Booking, MHCU, GSC & formulir klien',
    icon: 'clinical',
    hubs: [
      {
        id: 'overview',
        labelKey: 'dashboard.navOverview',
        defaultLabel: 'Overview',
        icon: 'overview',
        tabs: [
          {
            id: 'overview',
            to: '/dashboard',
            labelKey: 'dashboard.navOverview',
            defaultLabel: 'Overview',
            visibility: 'all',
            exact: true,
          },
        ],
      },
      {
        id: 'bookings',
        labelKey: 'dashboard.navBookings',
        defaultLabel: 'Reservasi & Booking',
        icon: 'bookings',
        tabs: [
          {
            id: 'bookings',
            to: '/dashboard/bookings',
            labelKey: 'dashboard.navBookings',
            defaultLabel: 'Reservasi & Booking',
            visibility: 'admin',
          },
        ],
      },
      {
        id: 'mhcu',
        labelKey: 'dashboard.navFormMhcu',
        defaultLabel: 'MHCU',
        icon: 'mhcu',
        tabs: [
          {
            id: 'mhcu-dashboard',
            to: '/dashboard/assessments/mhcu',
            labelKey: 'dashboard.tabMhcuDashboard',
            defaultLabel: 'Dasbor',
            visibility: 'all',
            exact: true,
            matchPrefixes: ['/dashboard/assessments/mhcu/'],
          },
          {
            id: 'mhcu-invites',
            to: '/dashboard/assessments/mhcu/invites',
            labelKey: 'dashboard.tabMhcuInvites',
            defaultLabel: 'Undangan',
            visibility: 'admin',
          },
          {
            id: 'mhcu-report',
            to: '/dashboard/mhcu-laporan',
            labelKey: 'dashboard.tabMhcuReport',
            defaultLabel: 'Laporan',
            visibility: 'all',
          },
          {
            id: 'mhcu-settings',
            to: '/dashboard/assessments/mhcu/settings',
            labelKey: 'dashboard.tabMhcuSettings',
            defaultLabel: 'Pengaturan',
            visibility: 'admin',
          },
          {
            id: 'mhcu-wiki',
            to: '/dashboard/wiki/mhcu',
            labelKey: 'dashboard.tabMhcuWiki',
            defaultLabel: 'Wiki',
            visibility: 'all',
          },
        ],
      },
      {
        id: 'gsc',
        labelKey: 'dashboard.navFormGsc',
        defaultLabel: 'Goal System Compass',
        icon: 'gsc',
        tabs: [
          {
            id: 'gsc-results',
            to: '/dashboard/assessments/gsc',
            labelKey: 'dashboard.navGscResults',
            defaultLabel: 'Hasil GSC',
            visibility: 'all',
          },
        ],
      },
      {
        id: 'forms-all',
        labelKey: 'dashboard.navFormsAll',
        defaultLabel: 'Semua Formulir',
        icon: 'forms',
        tabs: [
          {
            id: 'forms-hub',
            to: '/dashboard/forms',
            labelKey: 'dashboard.navFormsAll',
            defaultLabel: 'Semua Aktivitas Formulir',
            visibility: 'all',
            exact: true,
            matchPrefixes: ['/dashboard/assessments'],
          },
        ],
      },
    ],
  },
  {
    id: 'growth',
    labelKey: 'dashboard.workspaceGrowth',
    defaultLabel: 'Growth & Funnel',
    descriptionKey: 'dashboard.workspaceGrowthDesc',
    defaultDescription: 'Funnel konversi, traffic & outreach email',
    icon: 'growth',
    hubs: [
      {
        id: 'funnel',
        labelKey: 'dashboard.hubFunnelAds',
        defaultLabel: 'Funnel & Pelacak Iklan',
        icon: 'funnel',
        tabs: [
          {
            id: 'ad-tracker',
            to: '/dashboard/test-tracking',
            labelKey: 'dashboard.navTestTracking',
            defaultLabel: 'Pelacak Iklan',
            visibility: 'admin',
          },
        ],
      },
      {
        id: 'traffic',
        labelKey: 'dashboard.navTraffic',
        defaultLabel: 'Traffic Monitor',
        icon: 'traffic',
        tabs: [
          {
            id: 'traffic',
            to: '/dashboard/traffic',
            labelKey: 'dashboard.navTraffic',
            defaultLabel: 'Traffic Monitor',
            visibility: 'admin',
          },
        ],
      },
      {
        id: 'email',
        labelKey: 'dashboard.hubEmailOutreach',
        defaultLabel: 'Email & Outreach',
        icon: 'email',
        tabs: [
          {
            id: 'email-chats',
            to: '/dashboard/email/chats',
            labelKey: 'dashboard.navEmailChats',
            defaultLabel: 'Percakapan',
            visibility: 'admin',
          },
          {
            id: 'email-contacts',
            to: '/dashboard/email/contacts',
            labelKey: 'dashboard.navEmailContacts',
            defaultLabel: 'Kontak',
            visibility: 'admin',
          },
          {
            id: 'email-send',
            to: '/dashboard/email/send',
            labelKey: 'dashboard.navEmailSend',
            defaultLabel: 'Kirim massal',
            visibility: 'admin',
          },
        ],
      },
      {
        id: 'free-session',
        labelKey: 'dashboard.navFreeSessionLeads',
        defaultLabel: 'Pendaftar Sesi Gratis',
        icon: 'free-session',
        tabs: [
          {
            id: 'free-session',
            to: '/dashboard/free-session',
            labelKey: 'dashboard.navFreeSessionLeads',
            defaultLabel: 'Pendaftar Sesi Gratis',
            visibility: 'owner',
          },
        ],
      },
    ],
  },
  {
    id: 'studio',
    labelKey: 'dashboard.workspaceStudio',
    defaultLabel: 'Website & Riset',
    descriptionKey: 'dashboard.workspaceStudioDesc',
    defaultDescription: 'Beranda, psikolog, publikasi & pengaturan situs',
    icon: 'studio',
    hubs: [
      {
        id: 'landing',
        labelKey: 'dashboard.navLanding',
        defaultLabel: 'Landing Content',
        icon: 'landing',
        tabs: [
          {
            id: 'landing',
            to: '/dashboard/landing',
            labelKey: 'dashboard.navLanding',
            defaultLabel: 'Landing Content',
            visibility: 'admin',
          },
        ],
      },
      {
        id: 'team-directory',
        labelKey: 'dashboard.groupTeam',
        defaultLabel: 'Tim & Psikolog',
        icon: 'team',
        tabs: [
          {
            id: 'psychologists',
            to: '/dashboard/psychologists',
            labelKey: 'dashboard.navPsychologists',
            defaultLabel: 'Psikolog',
            visibility: 'admin',
          },
          {
            id: 'team',
            to: '/dashboard/team',
            labelKey: 'dashboard.navTeam',
            defaultLabel: 'Tim di Website',
            visibility: 'admin',
          },
        ],
      },
      {
        id: 'research',
        labelKey: 'dashboard.groupResearch',
        defaultLabel: 'Riset & Publikasi',
        icon: 'research',
        tabs: [
          {
            id: 'articles',
            to: '/dashboard/articles',
            labelKey: 'dashboard.navArticles',
            defaultLabel: 'Artikel',
            visibility: 'all',
          },
          {
            id: 'sci-brief',
            to: '/dashboard/sci-brief',
            labelKey: 'dashboard.navSciBrief',
            defaultLabel: 'Sci-Brief',
            visibility: 'admin',
          },
          {
            id: 'measures',
            to: '/dashboard/measures',
            labelKey: 'dashboard.navMeasures',
            defaultLabel: 'Alat Ukur',
            visibility: 'admin',
          },
          {
            id: 'laboratory',
            to: '/dashboard/laboratory',
            labelKey: 'dashboard.navLab',
            defaultLabel: 'Laboratorium',
            visibility: 'admin',
          },
        ],
      },
      {
        id: 'testimonials-products',
        labelKey: 'dashboard.hubTestimonialsProducts',
        defaultLabel: 'Testimoni & Produk',
        icon: 'testimonials',
        tabs: [
          {
            id: 'testimonials',
            to: '/dashboard/testimonials',
            labelKey: 'dashboard.navTestimonials',
            defaultLabel: 'Testimoni Klien',
            visibility: 'admin',
          },
          {
            id: 'featured-products',
            to: '/dashboard/featured-products',
            labelKey: 'dashboard.navFeaturedProducts',
            defaultLabel: 'Produk Featured',
            visibility: 'admin',
          },
        ],
      },
      {
        id: 'site-config',
        labelKey: 'dashboard.navSiteSettings',
        defaultLabel: 'Pengaturan Situs',
        icon: 'site-settings',
        tabs: [
          {
            id: 'site-settings',
            to: '/dashboard/site-settings',
            labelKey: 'dashboard.tabSiteGeneral',
            defaultLabel: 'Situs',
            visibility: 'admin',
          },
          {
            id: 'share-previews',
            to: '/dashboard/share-previews',
            labelKey: 'dashboard.navSharePreviews',
            defaultLabel: 'Thumbnail Link',
            visibility: 'admin',
          },
          {
            id: 'prayers',
            to: '/dashboard/prayers',
            labelKey: 'dashboard.navPrayers',
            defaultLabel: 'Doa Pengunjung',
            visibility: 'admin',
          },
          {
            id: 'qr-generator',
            to: '/dashboard/qr-generator',
            labelKey: 'dashboard.navQrGenerator',
            defaultLabel: 'QR Generator',
            visibility: 'all',
          },
        ],
      },
    ],
  },
]

export const SYSTEM_HUB: PortalHubDef = {
  id: 'system',
  labelKey: 'dashboard.workspaceSystem',
  defaultLabel: 'Sistem & Akses',
  icon: 'system',
  tabs: [
    {
      id: 'users',
      to: '/dashboard/users',
      labelKey: 'dashboard.navUsers',
      defaultLabel: 'Manajemen Staff',
      visibility: 'admin',
    },
    {
      id: 'roles',
      to: '/dashboard/roles',
      labelKey: 'dashboard.navRoles',
      defaultLabel: 'Peran & Akses',
      visibility: 'superadmin',
    },
    {
      id: 'reports',
      to: '/dashboard/reports',
      labelKey: 'dashboard.navReports',
      defaultLabel: 'Laporan Bug & Saran',
      visibility: 'admin',
    },
    {
      id: 'updates',
      to: '/dashboard/updates',
      labelKey: 'dashboard.navUpdates',
      defaultLabel: 'Riwayat Update',
      visibility: 'admin',
    },
    {
      id: 'experimental-forms',
      to: '/dashboard/experimental/forms',
      labelKey: 'dashboard.navForms',
      defaultLabel: 'Forms',
      visibility: 'owner',
    },
    {
      id: 'system-map',
      to: '/dashboard/experimental/system-map',
      labelKey: 'dashboard.navSystemMap',
      defaultLabel: 'System Map',
      visibility: 'owner',
    },
  ],
}

export const USER_MENU_TABS: readonly PortalTabDef[] = [
  {
    id: 'profile',
    to: '/dashboard/profile',
    labelKey: 'dashboard.navProfile',
    defaultLabel: 'Profil Saya',
    visibility: 'all',
  },
  {
    id: 'account',
    to: '/dashboard/account',
    labelKey: 'dashboard.navAccount',
    defaultLabel: 'Pengaturan Akun',
    visibility: 'all',
  },
]

const normalizePath = (pathname: string) => pathname.replace(/\/+$/, '') || '/'

export function canSeePortalTab(user: UserDto | null | undefined, tab: PortalTabDef): boolean {
  if (!user) return false
  if (user.role === 'custom') return canOpenPath(user.permissions, tab.to)
  const isAdmin = user.role === 'admin' || user.role === 'superadmin'
  const isOwner = isAdmin && canAccessExperimental(user.email)
  switch (tab.visibility) {
    case 'all':
      return true
    case 'admin':
      return isAdmin
    case 'superadmin':
      return user.role === 'superadmin'
    case 'owner':
      return isOwner
  }
}

export function resolveHub(user: UserDto | null | undefined, hub: PortalHubDef): ResolvedPortalHub | null {
  const tabs = hub.tabs.filter((tab) => canSeePortalTab(user, tab))
  if (tabs.length === 0) return null
  return {
    id: hub.id,
    labelKey: hub.labelKey,
    defaultLabel: hub.defaultLabel,
    icon: hub.icon,
    to: tabs[0].to,
    tabs,
  }
}

export function resolveWorkspaces(user: UserDto | null | undefined): ResolvedPortalWorkspace[] {
  return PORTAL_WORKSPACES.map((workspace) => {
    const hubs = workspace.hubs
      .map((hub) => resolveHub(user, hub))
      .filter((hub): hub is ResolvedPortalHub => hub !== null)
    return {
      id: workspace.id,
      labelKey: workspace.labelKey,
      defaultLabel: workspace.defaultLabel,
      descriptionKey: workspace.descriptionKey,
      defaultDescription: workspace.defaultDescription,
      icon: workspace.icon,
      hubs,
    }
  }).filter((workspace) => workspace.hubs.length > 0)
}

/**
 * Matches a pathname against a tab definition.
 * Uses longest-prefix specificity across all tabs in a hub when deciding active tab.
 */
export function tabMatchScore(pathname: string, tab: PortalTabDef): number {
  const current = normalizePath(pathname)
  const target = normalizePath(tab.to)
  if (current === target) return target.length + 1000
  if (!tab.exact && current.startsWith(`${target}/`)) return target.length + 500
  if (tab.matchPrefixes) {
    let best = 0
    for (const prefix of tab.matchPrefixes) {
      const normalizedPrefix = normalizePath(prefix)
      if (current === normalizedPrefix || current.startsWith(`${normalizedPrefix}/`)) {
        best = Math.max(best, normalizedPrefix.length + 100)
      }
    }
    return best
  }
  return 0
}

export function findActiveTabInHub(pathname: string, hub: ResolvedPortalHub): PortalTabDef | null {
  let bestTab: PortalTabDef | null = null
  let bestScore = 0
  for (const tab of hub.tabs) {
    const score = tabMatchScore(pathname, tab)
    if (score > bestScore) {
      bestScore = score
      bestTab = tab
    }
  }
  return bestTab
}

export interface RouteMatchContext {
  workspaceId: PortalWorkspaceId | null
  hub: ResolvedPortalHub | null
  activeTab: PortalTabDef | null
  isSystemRoute: boolean
  isUserMenuRoute: boolean
}

export function matchPortalRoute(
  pathname: string,
  workspaces: readonly ResolvedPortalWorkspace[],
  systemHub: ResolvedPortalHub | null,
  userTabs: readonly PortalTabDef[],
): RouteMatchContext {
  let bestWorkspace: PortalWorkspaceId | null = null
  let bestHub: ResolvedPortalHub | null = null
  let bestTab: PortalTabDef | null = null
  let bestScore = 0

  for (const workspace of workspaces) {
    for (const hub of workspace.hubs) {
      for (const tab of hub.tabs) {
        const score = tabMatchScore(pathname, tab)
        if (score > bestScore) {
          bestScore = score
          bestWorkspace = workspace.id
          bestHub = hub
          bestTab = tab
        }
      }
    }
  }

  let isSystemRoute = false
  if (systemHub) {
    for (const tab of systemHub.tabs) {
      const score = tabMatchScore(pathname, tab)
      if (score > bestScore) {
        bestScore = score
        bestWorkspace = null
        bestHub = systemHub
        bestTab = tab
        isSystemRoute = true
      }
    }
  }

  let isUserMenuRoute = false
  for (const tab of userTabs) {
    const score = tabMatchScore(pathname, tab)
    if (score > bestScore) {
      bestScore = score
      bestWorkspace = null
      bestHub = null
      bestTab = tab
      isSystemRoute = false
      isUserMenuRoute = true
    }
  }

  return {
    workspaceId: bestWorkspace,
    hub: bestHub,
    activeTab: bestTab,
    isSystemRoute,
    isUserMenuRoute,
  }
}

export function buildPortalSearchItems(
  workspaces: readonly ResolvedPortalWorkspace[],
  systemHub: ResolvedPortalHub | null,
  userTabs: readonly PortalTabDef[],
  translate: (key: string, fallback: string) => string,
): NavSearchItem[] {
  const items: NavSearchItem[] = []
  const seen = new Set<string>()

  const pushTab = (tab: PortalTabDef, trail: string[]) => {
    if (seen.has(tab.to)) return
    seen.add(tab.to)
    items.push({
      to: tab.to,
      label: translate(tab.labelKey, tab.defaultLabel),
      trail,
      keywords: NAV_KEYWORDS[tab.to] ?? '',
    })
  }

  for (const workspace of workspaces) {
    const wsLabel = translate(workspace.labelKey, workspace.defaultLabel)
    for (const hub of workspace.hubs) {
      const hubLabel = translate(hub.labelKey, hub.defaultLabel)
      if (hub.tabs.length === 1) {
        pushTab(hub.tabs[0], [wsLabel])
      } else {
        for (const tab of hub.tabs) {
          pushTab(tab, [wsLabel, hubLabel])
        }
      }
    }
  }

  if (systemHub) {
    const sysLabel = translate(systemHub.labelKey, systemHub.defaultLabel)
    for (const tab of systemHub.tabs) {
      pushTab(tab, [sysLabel])
    }
  }

  for (const tab of userTabs) {
    pushTab(tab, [])
  }

  return items
}
