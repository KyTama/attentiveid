import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FreeSessionRecord } from '@attentiveid/shared'
import i18n from '../src/i18n'

const authState = vi.hoisted(() => ({
  accessToken: 'test-token',
  user: {
    id: 'owner-1',
    email: 'nico.alex.ha@gmail.com',
    name: 'Nico Owner',
    role: 'superadmin' as 'superadmin' | 'admin',
  },
}))

vi.mock('../src/features/auth/auth-context', () => ({
  useAuth: () => authState,
}))

import { FreeSessionCmsPage } from '../src/pages/dashboard/FreeSessionCmsPage'

const sampleRecords: FreeSessionRecord[] = [
  {
    id: 'rec-lanjut',
    createdAt: '2026-12-09T10:00:00.000Z',
    name: 'Sari Dewi',
    age: 27,
    gender: 'perempuan',
    phone: '6281234567890',
    email: 'sari@example.com',
    keluhan: 'cemas',
    keluhanDetail: 'Sering panik menjelang rapat.',
    planIntent: 'lanjut',
    planGoal: 'Lebih tenang saat presentasi.',
    planSessions: 8,
    planFee: 300000,
    planFeeReason: 'Sesuai anggaran bulanan.',
    planCommittedAt: '2026-12-09T10:00:00.000Z',
    formLang: 'id',
  },
  {
    id: 'rec-satu',
    createdAt: '2026-12-09T09:00:00.000Z',
    name: 'Budi Santoso',
    age: 31,
    gender: 'laki-laki',
    phone: '6281999888777',
    email: null,
    keluhan: 'stres',
    keluhanDetail: null,
    planIntent: 'satu',
    planGoal: null,
    planSessions: null,
    planFee: null,
    planFeeReason: null,
    planCommittedAt: null,
    formLang: 'en',
  },
  {
    id: 'rec-legacy',
    createdAt: '2026-11-20T08:00:00.000Z',
    name: 'Legacy Lead',
    age: 24,
    gender: null,
    phone: '628111222333',
    email: null,
    keluhan: 'tidur',
    keluhanDetail: null,
    planIntent: null,
    planGoal: null,
    planSessions: null,
    planFee: null,
    planFeeReason: null,
    planCommittedAt: null,
    formLang: null,
  },
]

describe('FreeSessionCmsPage', () => {
  const fetchMock = vi.fn()

  beforeEach(async () => {
    await i18n.changeLanguage('id')
    authState.accessToken = 'test-token'
    authState.user = {
      id: 'owner-1',
      email: 'nico.alex.ha@gmail.com',
      name: 'Nico Owner',
      role: 'superadmin',
    }
    fetchMock.mockReset()
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/api/admin/free-session/submissions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              total: 4,
              unique: 3,
              duplicates: 1,
              records: sampleRecords,
            },
          }),
        }
      }
      if (url.includes('/api/admin/free-session/sheet-status')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: { configured: true, pending: 0, failed: 0, spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/test' },
          }),
        }
      }
      if (url.includes('/api/admin/free-session/export.xlsx')) {
        return {
          ok: true,
          status: 200,
          blob: async () => new Blob(['xlsx-bytes'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        }
      }
      return { ok: true, status: 200, json: async () => ({ data: {} }) }
    })
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('renders funnel summary metrics, plan columns, legacy fallback dashes, and triggers .xlsx export', async () => {
    const user = userEvent.setup()
    render(<FreeSessionCmsPage />)

    expect(await screen.findByText('Sari Dewi')).toBeInTheDocument()

    // Funnel summary stat cards
    const summaryList = document.querySelector('dl') as HTMLElement
    expect(within(summaryList).getByText('4')).toBeInTheDocument()
    expect(within(summaryList).getByText('3')).toBeInTheDocument()
    expect(within(summaryList).getByText(/1 duplikat disaring/i)).toBeInTheDocument()
    expect(within(summaryList).getByText('1')).toBeInTheDocument()
    expect(within(summaryList).getByText('1 (50%)')).toBeInTheDocument()

    // Plan columns & legacy row
    const table = screen.getByRole('table')
    const sariRow = within(table).getByText('Sari Dewi').closest('tr') as HTMLElement
    expect(within(sariRow).getByText('Akan melanjutkan')).toBeInTheDocument()
    expect(within(sariRow).getByText('Lebih tenang saat presentasi.')).toBeInTheDocument()
    expect(within(sariRow).getByText('8 sesi')).toBeInTheDocument()
    expect(within(sariRow).getByText('Rp300.000')).toBeInTheDocument()
    expect(within(sariRow).getByText('Sesuai anggaran bulanan.')).toBeInTheDocument()
    expect(within(sariRow).getByText('ID')).toBeInTheDocument()

    const budiRow = within(table).getByText('Budi Santoso').closest('tr') as HTMLElement
    expect(within(budiRow).getByText('Hanya satu sesi')).toBeInTheDocument()
    expect(within(budiRow).getByText('EN')).toBeInTheDocument()

    const legacyRow = within(table).getByText('Legacy Lead').closest('tr') as HTMLElement
    expect(within(legacyRow).getAllByText('–').length).toBeGreaterThanOrEqual(6)

    // Download .xlsx
    await user.click(screen.getByRole('button', { name: /download \.xlsx/i }))
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/api\/admin\/free-session\/export\.xlsx$/),
        expect.objectContaining({
          headers: { Authorization: 'Bearer test-token' },
        }),
      ),
    )

    // Owner delete button
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await user.click(screen.getByRole('button', { name: /hapus sari dewi/i }))
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/api\/admin\/free-session\/submissions\/rec-lanjut$/),
        expect.objectContaining({
          method: 'DELETE',
          headers: { Authorization: 'Bearer test-token' },
        }),
      ),
    )
  })

  it('hides the owner-only delete column for non-owner admins and uses matching empty-state colSpan', async () => {
    authState.user = {
      id: 'admin-1',
      email: 'admin@attentive.id',
      name: 'Regular Admin',
      role: 'admin',
    }
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/api/admin/free-session/submissions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: { total: 0, unique: 0, duplicates: 0, records: [] },
          }),
        }
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ data: { configured: false, pending: 0, failed: 0, spreadsheetUrl: null } }),
      }
    })

    render(<FreeSessionCmsPage />)

    const emptyCell = await screen.findByText('Belum ada pendaftar.')
    expect(emptyCell).toHaveAttribute('colspan', '11')
    expect(screen.queryByRole('columnheader', { name: /hapus/i })).not.toBeInTheDocument()
  })
})
