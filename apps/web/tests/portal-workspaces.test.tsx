import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ACCESS_MODULES, type UserDto } from '@attentiveid/shared'
import { DashboardLayout } from '../src/components/dashboard/DashboardLayout'
import i18n from '../src/i18n'
import { AuthProvider } from '../src/features/auth/auth-context'
import {
  buildPortalSearchItems,
  canSeePortalTab,
  matchPortalRoute,
  PORTAL_WORKSPACES,
  resolveHub,
  resolveWorkspaces,
  SYSTEM_HUB,
  USER_MENU_TABS,
} from '../src/features/dashboard/portal-workspaces'

const makeUser = (role: UserDto['role'], extra: Partial<UserDto> = {}): UserDto => ({
  id: `user-${role}`,
  email: `${role}@attentive.id`,
  name: `${role} user`,
  role,
  status: 'active',
  psychologistId: null,
  lastLoginAt: null,
  createdAt: '2026-09-01T00:00:00Z',
  updatedAt: '2026-09-01T00:00:00Z',
  ...extra,
})

function renderPortalAt(path: string, user: UserDto) {
  const fetchMock = vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ status: 'success', accessToken: 'valid.token', user }),
  }) as Response)
  vi.stubGlobal('fetch', fetchMock)
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route path="/dashboard" element={<DashboardLayout />}>
            <Route index element={<div>Overview Stub</div>} />
            <Route path="*" element={<div>Page Stub</div>} />
          </Route>
          <Route path="/portal-gate" element={<div>Login Gate</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('portal-workspaces registry & route matching', () => {
  it('accounts for every single ACCESS_MODULES portal path with zero orphaned pages', () => {
    const allPortalPaths = new Set<string>()
    for (const ws of PORTAL_WORKSPACES) {
      for (const hub of ws.hubs) {
        for (const tab of hub.tabs) allPortalPaths.add(tab.to)
      }
    }
    for (const tab of SYSTEM_HUB.tabs) allPortalPaths.add(tab.to)
    for (const tab of USER_MENU_TABS) allPortalPaths.add(tab.to)

    const missing = ACCESS_MODULES.map((m) => m.path).filter((path): path is string => Boolean(path) && !allPortalPaths.has(path))
    expect(missing).toEqual([])
  })

  it('keeps every workspace flat with at most 5 primary sidebar hubs', () => {
    for (const ws of PORTAL_WORKSPACES) {
      expect(ws.hubs.length).toBeLessThanOrEqual(5)
    }
  })

  it('resolves deep MHCU links, sibling MHCU tabs, Email routes, System routes, and User Menu routes accurately', () => {
    const superadmin = makeUser('superadmin', { email: 'kytama@attentiveid.com' })
    const workspaces = resolveWorkspaces(superadmin)
    const systemHub = resolveHub(superadmin, SYSTEM_HUB)
    const userTabs = USER_MENU_TABS.filter((tab) => canSeePortalTab(superadmin, tab))

    const mhcuDetail = matchPortalRoute('/dashboard/assessments/mhcu/abc-123', workspaces, systemHub, userTabs)
    expect(mhcuDetail.workspaceId).toBe('clinical')
    expect(mhcuDetail.hub?.id).toBe('mhcu')
    expect(mhcuDetail.activeTab?.id).toBe('mhcu-dashboard')

    const mhcuInvites = matchPortalRoute('/dashboard/assessments/mhcu/invites', workspaces, systemHub, userTabs)
    expect(mhcuInvites.workspaceId).toBe('clinical')
    expect(mhcuInvites.hub?.id).toBe('mhcu')
    expect(mhcuInvites.activeTab?.id).toBe('mhcu-invites')

    const emailSend = matchPortalRoute('/dashboard/email/send', workspaces, systemHub, userTabs)
    expect(emailSend.workspaceId).toBe('growth')
    expect(emailSend.hub?.id).toBe('email')
    expect(emailSend.activeTab?.id).toBe('email-send')

    const roles = matchPortalRoute('/dashboard/roles', workspaces, systemHub, userTabs)
    expect(roles.isSystemRoute).toBe(true)
    expect(roles.hub?.id).toBe('system')
    expect(roles.activeTab?.id).toBe('roles')

    const profile = matchPortalRoute('/dashboard/profile', workspaces, systemHub, userTabs)
    expect(profile.isUserMenuRoute).toBe(true)
    expect(profile.activeTab?.id).toBe('profile')
  })

  it('hides Growth workspace and System hub from psychologist accounts', () => {
    const psychologist = makeUser('psychologist')
    const workspaces = resolveWorkspaces(psychologist)
    const systemHub = resolveHub(psychologist, SYSTEM_HUB)

    expect(workspaces.map((w) => w.id)).toEqual(['clinical', 'studio'])
    expect(systemHub).toBeNull()
    const mhcuHub = workspaces[0].hubs.find((h) => h.id === 'mhcu')
    expect(mhcuHub?.tabs.map((t) => t.id)).toEqual(['mhcu-dashboard', 'mhcu-report', 'mhcu-wiki'])
  })

  it('builds cross-workspace search items with workspace and hub breadcrumbs', () => {
    const admin = makeUser('admin')
    const workspaces = resolveWorkspaces(admin)
    const systemHub = resolveHub(admin, SYSTEM_HUB)
    const userTabs = USER_MENU_TABS.filter((tab) => canSeePortalTab(admin, tab))
    const items = buildPortalSearchItems(workspaces, systemHub, userTabs, (_key, fallback) => fallback)

    const emailSend = items.find((i) => i.to === '/dashboard/email/send')
    expect(emailSend?.trail).toEqual(['Growth & Funnel', 'Email & Outreach'])

    const bookings = items.find((i) => i.to === '/dashboard/bookings')
    expect(bookings?.trail).toEqual(['Klinis & Klien'])
  })
})

describe('DashboardLayout Option C workspace UX', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders WorkspaceSwitcher, switches workspaces cleanly, and displays in-page hub tabs for MHCU', async () => {
    const user = userEvent.setup()
    renderPortalAt('/dashboard/assessments/mhcu', makeUser('superadmin'))

    // MHCU hub tab bar is visible with all 5 tabs for superadmin
    const tabNav = await screen.findByRole('navigation', { name: 'MHCU' })
    expect(within(tabNav).getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBe('page')
    expect(within(tabNav).getByRole('link', { name: 'Invitations' })).toBeTruthy()
    expect(within(tabNav).getByRole('link', { name: 'Report' })).toBeTruthy()
    expect(within(tabNav).getByRole('link', { name: 'Settings' })).toBeTruthy()
    expect(within(tabNav).getByRole('link', { name: 'Wiki' })).toBeTruthy()

    // Switch to Growth & Funnel workspace
    const switcher = screen.getByRole('button', { name: /switch workspace/i })
    await user.click(switcher)
    await user.click(screen.getByRole('menuitemradio', { name: /growth & funnel/i }))

    const sidebarNav = screen.getByRole('navigation', { name: 'Growth & Funnel' })
    expect(within(sidebarNav).getByRole('link', { name: 'Funnel & Ad Tracker' })).toBeTruthy()
    expect(within(sidebarNav).getByRole('link', { name: 'Traffic Monitor' })).toBeTruthy()
    expect(within(sidebarNav).getByRole('link', { name: 'Email & Outreach' })).toBeTruthy()
    expect(within(sidebarNav).queryByRole('link', { name: 'MHCU' })).toBeNull()
  }, 30000)

  it('keeps desktop sidebar visible when opening /dashboard/landing and lets user collapse manually', async () => {
    const user = userEvent.setup()
    renderPortalAt('/dashboard/landing', makeUser('admin'))

    const toggle = await screen.findByRole('button', { name: /hide side menu/i })
    expect(toggle.getAttribute('aria-pressed')).toBe('false')

    await user.click(toggle)
    expect(screen.getByRole('button', { name: /show side menu/i }).getAttribute('aria-pressed')).toBe('true')
  }, 30000)

  it('moves My Profile, Account Settings, and Sign Out into the top-right user menu', async () => {
    const user = userEvent.setup()
    renderPortalAt('/dashboard', makeUser('admin'))

    const accountButton = await screen.findByRole('button', { name: /account menu/i })
    await user.click(accountButton)

    expect(screen.getByRole('menuitem', { name: 'My Profile' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Account Settings' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Sign Out' })).toBeTruthy()
  }, 30000)
})
