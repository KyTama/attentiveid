import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { canOpenPath, type UserDto } from '@attentiveid/shared'
import { AppRoutes } from '../src/App'
import i18n from '../src/i18n'
import { AuthProvider } from '../src/features/auth/auth-context'
import { readReportLink, reportAddress } from '../src/features/assessments/report-link'

describe('the report link', () => {
  it('keeps only the code and key, and always opens this site’s copy', () => {
    const link = readReportLink('https://elsewhere.example/?k=abc123&kode=AT-MHCU-2026-001&x=1#top')
    expect(link).toEqual({ kode: 'AT-MHCU-2026-001', key: 'abc123' })
    expect(reportAddress(link!, 'en')).toBe('/assessments-static/mhcu-laporan.html?kode=AT-MHCU-2026-001&k=abc123&lang=en')
    expect(readReportLink('https://elsewhere.example/?kode=AT-MHCU-2026-001')).toBeNull()
    expect(readReportLink('AT-MHCU-2026-001')).toBeNull()
  })
})

describe('MHCU report page in the portal', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('is open to every role, including a custom account with nothing ticked', async () => {
    expect(canOpenPath({}, '/dashboard/mhcu-laporan')).toBe(true)
    expect(canOpenPath({}, '/dashboard/assessments/mhcu')).toBe(false)
    const user: UserDto = { id: 'u1', email: 'p@attentive.id', name: 'Psy', role: 'custom', permissions: {}, status: 'active', psychologistId: null, lastLoginAt: null, createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z' }
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ status: 'success', accessToken: 't', user }) }) as Response))
    const actions = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/dashboard/mhcu-laporan']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    )
    const field = await screen.findByRole('textbox', { name: /buat laporan/i }, { timeout: 15000 })
    await actions.type(field, 'https://x.example/?k=abc&kode=AT-MHCU-2026-001')
    await actions.click(screen.getByRole('button', { name: 'Open report' }))
    expect(screen.getByTitle('MHCU Report').getAttribute('src')).toBe('/assessments-static/mhcu-laporan.html?kode=AT-MHCU-2026-001&k=abc&lang=en')
  }, 30000)

  it('opens a saved client from the code alone, and points to the Sheet link when the code is not here', async () => {
    const user: UserDto = { id: 'u1', email: 'a@attentive.id', name: 'Admin', role: 'admin', status: 'active', psychologistId: null, lastLoginAt: null, createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z' }
    const asked: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      asked.push(String(url))
      if (String(url).includes('/by-code/AT-MHCU-2026-115/generator')) return { ok: true, status: 200, json: async () => ({ status: 'success', data: { ok: true, kode: 'AT-MHCU-2026-115' }, defaultPsychologistId: 'p1' }) } as Response
      if (String(url).includes('/by-code/')) return { ok: false, status: 404, json: async () => ({ status: 'notFound' }) } as Response
      return { ok: true, status: 200, json: async () => ({ status: 'success', accessToken: 't', user }) } as Response
    }))
    const actions = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/dashboard/mhcu-laporan']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    )
    const field = await screen.findByRole('textbox', { name: /client code/i }, { timeout: 15000 })
    await actions.type(field, 'at-mhcu-2026-999')
    await actions.click(screen.getByRole('button', { name: 'Open report' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/Buat laporan/)
    expect(screen.queryByTitle('MHCU Report')).toBeNull()
    await actions.clear(field)
    await actions.type(field, 'AT-MHCU-2026-115')
    await actions.click(screen.getByRole('button', { name: 'Open report' }))
    expect((await screen.findByTitle('MHCU Report')).getAttribute('src')).toBe('/assessments-static/mhcu-laporan.html?portal=1&lang=en')
    expect(asked.some((url) => url.includes('/by-code/AT-MHCU-2026-115/generator'))).toBe(true)
  }, 30000)
})
