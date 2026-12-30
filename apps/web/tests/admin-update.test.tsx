import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { UserDto } from '@attentiveid/shared'
import { AppRoutes } from '../src/App'
import i18n from '../src/i18n'
import { AuthProvider } from '../src/features/auth/auth-context'
import { MHCU_WIKI } from '../src/features/wiki/mhcu-wiki'

const makeUser = (role: UserDto['role']): UserDto => ({
  id: `user-${role}`,
  email: `${role}@attentive.id`,
  name: 'Staff User',
  role,
  status: 'active',
  psychologistId: role === 'psychologist' ? 'psy-1' : null,
  lastLoginAt: null,
  createdAt: '2026-09-01T00:00:00Z',
  updatedAt: '2026-09-01T00:00:00Z',
})

const calls: string[] = []

function signInAs(user: UserDto) {
  calls.length = 0
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(async (url: string) => {
      calls.push(String(url))
      return { ok: true, status: 200, json: async () => ({ status: 'success', accessToken: 'valid.token', user, data: [] }) }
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

describe('admin dashboard update', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('id')
    localStorage.clear()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    document.documentElement.classList.remove('admin-dark', 'dark')
    await i18n.changeLanguage('en')
  })

  it('organizes clinical forms cleanly inside the Klinis & Klien workspace without nested accordions', async () => {
    signInAs(makeUser('admin'))
    renderAt('/dashboard/account')

    const nav = await screen.findByRole('navigation', { name: 'Klinis & Klien' })
    expect(within(nav).getByRole('link', { name: 'Semua Aktivitas Formulir' })).toHaveAttribute('href', '/dashboard/forms')
    expect(within(nav).getByRole('link', { name: 'MHCU' })).toHaveAttribute('href', '/dashboard/assessments/mhcu')
    expect(within(nav).getByRole('link', { name: 'Goal System Compass' })).toHaveAttribute('href', '/dashboard/assessments/gsc')
  })

  it('shows the MHCU in-page hub tabs automatically on a MHCU page', async () => {
    signInAs(makeUser('admin'))
    renderAt('/dashboard/assessments/mhcu/invites')

    const mhcuTabs = await screen.findByRole('navigation', { name: 'MHCU' })
    expect(within(mhcuTabs).getByRole('link', { name: 'Undangan' })).toHaveAttribute('href', '/dashboard/assessments/mhcu/invites')
    expect(within(mhcuTabs).getByRole('link', { name: 'Undangan' })).toHaveAttribute('aria-current', 'page')
    expect(within(mhcuTabs).getByRole('link', { name: 'Pengaturan' })).toHaveAttribute('href', '/dashboard/assessments/mhcu/settings')
  })

  it('shows a psychologist the forms they can use but not the admin pages', async () => {
    signInAs(makeUser('psychologist'))
    renderAt('/dashboard/wiki/mhcu')

    const mhcuTabs = await screen.findByRole('navigation', { name: 'MHCU' })
    expect(within(mhcuTabs).getByRole('link', { name: 'Dasbor' })).toBeInTheDocument()
    expect(within(mhcuTabs).getByRole('link', { name: 'Laporan' })).toBeInTheDocument()
    expect(within(mhcuTabs).getByRole('link', { name: 'Wiki' })).toBeInTheDocument()
    expect(within(mhcuTabs).queryByRole('link', { name: 'Undangan' })).not.toBeInTheDocument()
    expect(within(mhcuTabs).queryByRole('link', { name: 'Pengaturan' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Landing Content' })).not.toBeInTheDocument()
  })

  it('opens the MHCU wiki with a contents list that matches the sections', async () => {
    signInAs(makeUser('psychologist'))
    renderAt('/dashboard/wiki/mhcu')

    expect(await screen.findByRole('heading', { name: /wiki mhcu/i, level: 1 })).toBeInTheDocument()
    const contents = screen.getByRole('navigation', { name: 'Daftar isi' })
    expect(within(contents).getAllByRole('link')).toHaveLength(MHCU_WIKI.length)
    expect(within(screen.getByRole('main')).getAllByRole('heading', { level: 2 })).toHaveLength(MHCU_WIKI.length)
  })

  it('has a Bahasa and an English text for every wiki line', () => {
    const empty: string[] = []
    const check = (pair: readonly [string, string]) => {
      if (!pair[0].trim() || !pair[1].trim()) empty.push(pair.join(' | '))
    }
    for (const section of MHCU_WIKI) {
      check(section.title)
      for (const block of section.blocks) {
        if (block.kind === 'p' || block.kind === 'note' || block.kind === 'link') check(block.text)
        if (block.kind === 'steps' || block.kind === 'bullets') block.items.forEach(check)
        if (block.kind === 'table') {
          block.head.forEach(check)
          block.rows.forEach((row) => row.forEach(check))
        }
      }
    }
    expect(empty).toEqual([])
  })

  it('toggles the dark theme for the portal only and remembers it', async () => {
    signInAs(makeUser('admin'))
    const user = userEvent.setup()
    const view = renderAt('/dashboard/account')

    const toggle = await screen.findByRole('button', { name: 'Ganti ke tema gelap' })
    expect(document.documentElement).not.toHaveClass('admin-dark')
    await user.click(toggle)
    expect(document.documentElement).toHaveClass('admin-dark')
    expect(localStorage.getItem('attentive-admin-theme')).toBe('dark')
    expect(screen.getByRole('button', { name: 'Ganti ke tema terang' })).toHaveAttribute('aria-pressed', 'true')

    // leaving the portal removes the dark class, so the public site is never dark
    view.unmount()
    expect(document.documentElement).not.toHaveClass('admin-dark')
  })

  it('checks the new password on the page before asking the server', async () => {
    signInAs(makeUser('psychologist'))
    const user = userEvent.setup()
    renderAt('/dashboard/account')

    await screen.findByRole('heading', { name: 'Pengaturan Akun' })
    await user.type(screen.getByLabelText('Password saat ini'), 'old-password-123')
    await user.type(screen.getByLabelText('Password baru'), 'a-new-password-1')
    await user.type(screen.getByLabelText('Ulangi password baru'), 'a-different-one-2')
    await user.click(screen.getByRole('button', { name: 'Ganti password' }))

    expect(await screen.findByText('Pengulangan password tidak sama.')).toBeInTheDocument()
    expect(calls.some((url) => url.includes('/api/auth/me/password'))).toBe(false)
  })

  it('shows the role access table on the System Map for the allowlisted account', async () => {
    signInAs({ ...makeUser('admin'), email: 'nico.alex.ha@gmail.com' })
    renderAt('/dashboard/experimental/system-map')

    expect(await screen.findByRole('heading', { name: 'Akses per peran' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Halaman portal' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Tindakan penting' })).toBeInTheDocument()
  })
})
