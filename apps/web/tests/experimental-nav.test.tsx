import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { UserDto } from '@attentiveid/shared'
import { AppRoutes } from '../src/App'
import i18n from '../src/i18n'
import { AuthProvider } from '../src/features/auth/auth-context'
import { canAccessExperimental } from '../src/features/experimental/access'

const makeAdmin = (email: string): UserDto => ({
  id: `user-${email}`,
  email,
  name: 'Admin User',
  role: 'admin',
  status: 'active',
  psychologistId: null,
  lastLoginAt: null,
  createdAt: '2026-09-01T00:00:00Z',
  updatedAt: '2026-09-01T00:00:00Z',
})

const experimentalAdmin = makeAdmin('nico.alex.ha@gmail.com')
const otherAdmin = makeAdmin('admin@attentive.id')

function signInAs(user: UserDto) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/api/auth/')) {
        return { ok: true, status: 200, json: async () => ({ status: 'success', accessToken: 'valid.token', user }) } as Response
      }
      if (url.includes('/api/admin/users')) {
        return { ok: true, status: 200, json: async () => ({ status: 'success', data: [] }) } as Response
      }
      return { ok: false, status: 404, json: async () => ({ status: 'error' }) } as Response
    }),
  )
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('dashboard Experimental section', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('id')
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await i18n.changeLanguage('en')
  })

  it('matches the allowlisted email case-insensitively and nothing else', () => {
    expect(canAccessExperimental('Nico.Alex.HA@gmail.com ')).toBe(true)
    expect(canAccessExperimental('admin@attentive.id')).toBe(false)
    expect(canAccessExperimental(null)).toBe(false)
  })

  it('shows Forms and System Map inside Sistem & Akses, and Sesi Gratis inside Growth & Funnel for owner accounts', async () => {
    signInAs(experimentalAdmin)
    const user = userEvent.setup()
    renderAt('/dashboard')

    // Sesi Gratis does not clutter the Clinical overview workspace.
    await screen.findByText(/selamat datang, admin user/i)
    expect(screen.queryByRole('link', { name: /sesi gratis/i })).not.toBeInTheDocument()

    // Experimental tabs live under Sistem & Akses footer link.
    await user.click(screen.getByRole('link', { name: /sistem & akses/i }))
    const systemTabs = await screen.findByRole('navigation', { name: /sistem & akses/i })
    expect(within(systemTabs).getByRole('link', { name: 'Forms' })).toHaveAttribute('href', '/dashboard/experimental/forms')
    expect(within(systemTabs).getByRole('link', { name: 'System Map' })).toHaveAttribute('href', '/dashboard/experimental/system-map')

    // Sesi Gratis lives in Growth & Funnel workspace.
    await user.click(screen.getByRole('button', { name: /ganti workspace/i }))
    await user.click(screen.getByRole('menuitemradio', { name: /growth & funnel/i }))
    expect(screen.getByRole('link', { name: 'Pendaftar Sesi Gratis' })).toHaveAttribute('href', '/dashboard/free-session')
  })

  it('activates the Growth & Funnel workspace automatically when Sesi Gratis is active', async () => {
    signInAs(experimentalAdmin)
    renderAt('/dashboard/free-session')

    const link = await screen.findByRole('link', { name: 'Pendaftar Sesi Gratis' })
    expect(link).toHaveAttribute('href', '/dashboard/free-session')
    expect(link).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: /ganti workspace/i })).toHaveTextContent(/growth & funnel/i)
  })

  it('hides Experimental from other admins', async () => {
    signInAs(otherAdmin)
    renderAt('/dashboard')

    await screen.findByText(/selamat datang, admin user/i)
    expect(screen.queryByRole('link', { name: /sesi gratis/i })).not.toBeInTheDocument()
  })

  it('hides Experimental from a superadmin with another email', async () => {
    signInAs({ ...otherAdmin, role: 'superadmin' })
    renderAt('/dashboard/users')

    const systemTabs = await screen.findByRole('navigation', { name: /sistem & akses/i })
    expect(within(systemTabs).queryByRole('link', { name: 'Forms' })).not.toBeInTheDocument()
    expect(within(systemTabs).queryByRole('link', { name: 'System Map' })).not.toBeInTheDocument()
  })

  it('blocks a superadmin with another email from the Experimental pages', async () => {
    signInAs({ ...otherAdmin, role: 'superadmin' })
    renderAt('/dashboard/experimental/forms')
    await waitFor(() => expect(screen.getByText(/403 -/i)).toBeInTheDocument())
  })

  it.each(['/dashboard/free-session', '/dashboard/experimental/forms'])(
    'blocks other admins from %s',
    async (path) => {
      signInAs(otherAdmin)
      renderAt(path)
      await waitFor(() => expect(screen.getByText(/403 -/i)).toBeInTheDocument())
    },
  )

  it('opens the Forms page empty for the allowlisted account', async () => {
    signInAs(experimentalAdmin)
    renderAt('/dashboard/experimental/forms')

    expect(await screen.findByRole('heading', { name: 'Forms' })).toBeInTheDocument()
    expect(screen.getByText(/belum ada form/i)).toBeInTheDocument()
    const systemTabs = screen.getByRole('navigation', { name: /sistem & akses/i })
    expect(within(systemTabs).getByRole('link', { name: 'Forms' })).toHaveAttribute('aria-current', 'page')
  })
})
