import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { UserDto } from '@attentiveid/shared'
import { AppRoutes } from '../src/App'
import i18n from '../src/i18n'
import { AuthProvider } from '../src/features/auth/auth-context'

const admin: UserDto = {
  id: 'user-admin',
  email: 'admin@attentive.id',
  name: 'Admin User',
  role: 'admin',
  status: 'active',
  psychologistId: null,
  lastLoginAt: null,
  createdAt: '2026-09-01T00:00:00Z',
  updatedAt: '2026-09-01T00:00:00Z',
}

function renderDashboard() {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: true, json: async () => ({ status: 'success', accessToken: 'valid.token', user: admin }) }),
  )
  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('dashboard sidebar', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('id')
    vi.stubGlobal('fetch', vi.fn())
  })
  afterEach(async () => {
    vi.restoreAllMocks()
    await i18n.changeLanguage('en')
  })

  it('separates menus into focused workspaces instead of listing all 35 pages at once', async () => {
    const user = userEvent.setup()
    renderDashboard()
    await screen.findByText(/selamat datang, admin user/i)

    // Starts in Klinis & Klien workspace: Website pages like Thumbnail Link are hidden to prevent clutter.
    expect(screen.queryAllByRole('link', { name: /thumbnail link/i })).toHaveLength(0)

    const switcher = screen.getByRole('button', { name: /ganti workspace/i })
    await user.click(switcher)
    expect(screen.getByRole('menuitemradio', { name: /klinis & klien/i })).toBeInTheDocument()
    expect(screen.getByRole('menuitemradio', { name: /growth & funnel/i })).toBeInTheDocument()
    await user.click(screen.getByRole('menuitemradio', { name: /manajemen konten web/i }))

    expect(screen.getByRole('link', { name: /pengaturan situs/i })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: /pengaturan situs/i }))
    expect(await screen.findByRole('link', { name: /thumbnail link/i })).toBeInTheDocument()
  })

  it('searches the menus across workspaces and opens the chosen page', async () => {
    const user = userEvent.setup()
    renderDashboard()
    await screen.findByText(/selamat datang, admin user/i)

    const search = screen.getAllByRole('combobox', { name: /cari menu portal/i })[0]
    await user.type(search, 'whatsapp')
    const option = await screen.findByRole('option', { name: /thumbnail link/i })
    expect(option).toHaveTextContent('Manajemen Konten Web')
    await user.click(option)
    await waitFor(() => expect(screen.getByRole('heading', { name: /thumbnail link/i })).toBeInTheDocument())
  })

  it('says so when nothing matches', async () => {
    const user = userEvent.setup()
    renderDashboard()
    await screen.findByText(/selamat datang, admin user/i)
    await user.type(screen.getAllByRole('combobox', { name: /cari menu portal/i })[0], 'zzzz')
    expect(await screen.findByText(/tidak ada menu untuk/i)).toBeInTheDocument()
  })

  it('follows the language toggle: switching to English translates the workspaces, menus, and overview', async () => {
    renderDashboard()
    await screen.findByText(/selamat datang, admin user/i)
    expect(screen.getByRole('button', { name: /ganti workspace/i })).toHaveTextContent(/klinis & klien/i)

    await act(async () => {
      await i18n.changeLanguage('en')
    })
    expect(await screen.findByText(/welcome, admin user/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /switch workspace/i })).toHaveTextContent(/clinical & clients/i)
    expect(screen.queryByText(/klinis & klien/i)).not.toBeInTheDocument()
    expect(screen.getByText(/system operations summary/i)).toBeInTheDocument()
  })
})
