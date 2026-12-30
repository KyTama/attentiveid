import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ACCESS_MODULES, canOpenPath, type UserDto } from '@attentiveid/shared'
import { AppRoutes } from '../src/App'
import i18n from '../src/i18n'
import { AuthProvider } from '../src/features/auth/auth-context'
import { NAV_KEYWORDS } from '../src/features/dashboard/nav-search'
import en from '../src/i18n/locales/en.json'
import id from '../src/i18n/locales/id.json'

const account = (role: UserDto['role'], extra: Partial<UserDto> = {}): UserDto => ({
  id: `user-${role}`,
  email: `${role}@attentive.id`,
  name: `${role} person`,
  role,
  status: 'active',
  psychologistId: null,
  lastLoginAt: null,
  createdAt: '2026-09-01T00:00:00Z',
  updatedAt: '2026-09-01T00:00:00Z',
  ...extra,
})

const boss = account('superadmin')
const accounts = [
  { ...boss, isOwner: false },
  { ...account('psychologist'), id: 'p1', name: 'Dina Psikolog', isOwner: false },
]

function open(path: string, user: UserDto) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const body = url.includes('/api/auth/')
      ? { status: 'success', accessToken: 'valid.token', user }
      : url.includes('/api/admin/users')
        ? { status: 'success', data: init?.method && init.method !== 'GET' ? {} : accounts }
        : { status: 'success', data: [], psychologists: [] }
    return { ok: true, status: 200, json: async () => body } as Response
  })
  vi.stubGlobal('fetch', fetchMock)
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  )
  return fetchMock
}

const box = (name: string) => screen.getByRole('checkbox', { name }) as HTMLInputElement

describe('Roles & Access page', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('lets a super admin give a custom role and sends only the ticked boxes', async () => {
    const user = userEvent.setup()
    const fetchMock = open('/dashboard/roles', boss)
    await user.click(await screen.findByRole('button', { name: 'Edit access: Dina Psikolog' }, { timeout: 15000 }))
    await user.click(screen.getByRole('button', { name: 'Custom role' }))

    await user.click(box('Visitor Prayers: Delete'))
    expect(box('Visitor Prayers: Read').checked).toBe(true)
    expect(box('Select all: Delete').indeterminate).toBe(true)
    // no box where the action does not exist, and no box for owner-only actions
    expect(screen.queryByRole('checkbox', { name: 'Traffic Monitor: Delete' })).toBeNull()
    expect(screen.getAllByRole('img', { name: /Delete: Owner account only/ }).length).toBeGreaterThan(0)

    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/api/admin/users/p1/access'))).toBe(true))
    const [, init] = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/api/admin/users/p1/access'))!
    expect(init?.method).toBe('PUT')
    expect(JSON.parse(String(init?.body))).toEqual({ role: 'custom', permissions: { prayers: 'RD' }, psychologistId: null })
  }, 30000)

  it('starts a new account report-only, and offers the full Psychologist role only after it exists', async () => {
    const user = userEvent.setup()
    const fetchMock = open('/dashboard/roles', boss)
    await user.click(await screen.findByRole('button', { name: 'Add user' }, { timeout: 15000 }))
    expect(screen.getByRole('button', { name: 'Custom role' }).getAttribute('aria-pressed')).toBe('true')
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Rina')
    await user.type(screen.getByRole('textbox', { name: /Email/ }), 'rina@attentive.id')
    await user.type(screen.getByLabelText(/First password/), 'a-long-first-password')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST' && String(init.body).includes('rina@'))).toBe(true))
    const [, init] = fetchMock.mock.calls.find(([, call]) => call?.method === 'POST' && String(call.body).includes('rina@'))!
    expect(JSON.parse(String(init?.body))).toMatchObject({ role: 'custom', permissions: {} })

    await user.click(await screen.findByRole('button', { name: 'Add user' }))
    await user.click(screen.getByRole('button', { name: 'Default role' }))
    const options = within(screen.getByRole('combobox', { name: 'Role' })).getAllByRole('option').map((option) => option.textContent)
    expect(options).toEqual(['Super admin', 'Administrator'])
  }, 60000)

  it('does not let you change your own role', async () => {
    const user = userEvent.setup()
    open('/dashboard/roles', boss)
    await user.click(await screen.findByRole('button', { name: 'Edit access: superadmin person' }, { timeout: 15000 }))
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Custom role' }) as HTMLButtonElement).disabled).toBe(true)
  }, 30000)

  it('is closed to administrators', async () => {
    open('/dashboard/roles', account('admin'))
    expect(await screen.findByText(/403/)).toBeTruthy()
  }, 30000)

  it('shows a custom account only its ticked pages in the menu, and refuses the rest', async () => {
    const user = userEvent.setup()
    open('/dashboard/bookings', account('custom', { permissions: { prayers: 'R' } }))
    expect(await screen.findByText(/403/)).toBeTruthy()
    const menu = screen.getAllByRole('navigation')[0]
    expect(within(menu).queryByRole('link', { name: /reservations & booking/i })).toBeNull()
    expect(within(menu).queryByRole('link', { name: /email/i })).toBeNull()
    expect(within(menu).queryByRole('link', { name: /landing content/i })).toBeNull()

    // Workspace switcher only exposes workspaces containing permitted pages (no Growth & Funnel)
    const switcher = screen.getAllByRole('button', { name: /switch workspace/i })[0]
    await user.click(switcher)
    expect(screen.queryByRole('menuitemradio', { name: /growth & funnel/i })).toBeNull()
    const studioOption = screen.getByRole('menuitemradio', { name: /web content management/i })
    await user.click(studioOption)
    const studioMenu = screen.getAllByRole('navigation')[0]
    const siteLink = within(studioMenu).getByRole('link', { name: /site settings/i })
    expect(siteLink.getAttribute('href')).toBe('/dashboard/prayers')
    expect(within(studioMenu).queryByRole('link', { name: /landing content/i })).toBeNull()
  }, 30000)
})

describe('the access tree', () => {
  it('names every page the way the menu does, and the search finds the new one', () => {
    const missing = ACCESS_MODULES.map((module) => module.labelKey.replace('dashboard.', '')).filter((key) => !(key in en.dashboard) || !(key in id.dashboard))
    expect(missing).toEqual([])
    expect(NAV_KEYWORDS['/dashboard/roles']).toMatch(/akses/)
  })

  it('judges addresses by the longest matching page', () => {
    const permissions = { mhcu: 'R' }
    expect(canOpenPath(permissions, '/dashboard/assessments/mhcu/123')).toBe(true)
    expect(canOpenPath(permissions, '/dashboard/assessments/mhcu/settings')).toBe(false)
    expect(canOpenPath(permissions, '/dashboard/forms')).toBe(true)
    expect(canOpenPath(permissions, '/dashboard')).toBe(true)
    expect(canOpenPath({}, '/dashboard/something-new')).toBe(false)
    expect(canOpenPath({ roles: 'R' }, '/dashboard/roles')).toBe(false)
  })
})
