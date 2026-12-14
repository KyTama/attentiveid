import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { AdTrackerView } from '@attentiveid/shared'
import { AdTrackerPage } from '../src/pages/dashboard/AdTrackerPage'
import { adsCsv } from '../src/features/ad-tracker/views'

const zero = { spend: 0, clicks: 0, visits: 0, starts: 0, done: 0 }
const view = (isOwner: boolean): AdTrackerView => ({
  from: '2026-12-01',
  to: '2026-12-02',
  report: {
    totals: { spend: 100000, clicks: 50, visits: 40, starts: 20, done: 5 },
    ads: [{ adId: '120001', adName: '=Video', campaign: 'Tes Minat', spend: 100000, clicks: 50, visits: 40, starts: 20, done: 5 }],
    daily: [{ day: '2026-12-01', ...zero }],
    unlabeled: 0,
    people: null,
    campaigns: ['Tes Minat'],
    adIds: ['120001'],
  },
  pages: [{ key: 'acm', label: 'Attentive Career Map' }, { key: 'mhcu', label: 'Cek Awal' }],
  previous: zero,
  targetCost: 25000,
  minSpendTimes: 3,
  health: { keySet: true, tokenSet: false, accountSet: false, lastRecordAt: null, lastSyncAt: null, syncError: '' },
  isOwner,
})
const settings = { careerMapUrl: '', scriptUrl: '', adAccountId: '', businessId: '', apiVersion: 'v25.0', syncHours: 6, targetCost: 25000, minSpendTimes: 3, reportRecipients: '', weeklyReport: 'off', pixelId: '', testEventCode: '' }

const serve = (isOwner: boolean) => {
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) =>
    new Response(JSON.stringify(url.includes('/settings') ? { settings, secrets: { metaToken: false, capiToken: false }, keySet: false, keyMadeAt: null } : view(isOwner))))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('ad tracker page', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('shows the decision per ad, and no settings to people who are not the owner', async () => {
    serve(false)
    render(<AdTrackerPage />)
    expect((await screen.findByTestId('headline')).textContent).toBe('Rp100.000 brought 5 finished tests.')
    expect(screen.getByText('Keep')).toBeTruthy()
    expect(screen.queryByRole('tab', { name: 'Connections' })).toBeNull()
    fireEvent.change(screen.getByRole('slider'), { target: { value: '10000' } })
    expect(screen.getByText('Stop')).toBeTruthy()
  })

  it('lets the owner type the settings, sending a token only when one was typed', async () => {
    const fetchMock = serve(true)
    render(<AdTrackerPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Connections' }))
    fireEvent.change(await screen.findByLabelText('Ad account ID (digits)'), { target: { value: '983000111' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(true))
    const sent = JSON.parse(String(fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')![1]!.body))
    expect(sent.settings.adAccountId).toBe('983000111')
    expect(sent.secrets).toEqual({})
  })

  it('lets the owner add another page, and filters the report by page', async () => {
    const fetchMock = serve(true)
    render(<AdTrackerPage />)
    fireEvent.change(await screen.findByLabelText('Page'), { target: { value: 'mhcu' } })
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('page=mhcu'))).toBe(true))
    fireEvent.click(await screen.findByRole('tab', { name: 'Connections' }))
    expect(await screen.findByText(/B\. Google Ads for booking/)).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: 'Add page' }))
    fireEvent.change(screen.getByLabelText('Page code'), { target: { value: 'MHCU' } })
    fireEvent.change(screen.getByLabelText('Page name'), { target: { value: 'Cek Awal' } })
    fireEvent.change(screen.getByLabelText('Page address'), { target: { value: 'https://attentiveid.com/mhcu' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(true))
    const sent = JSON.parse(String(fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')![1]!.body))
    expect(sent.settings.trackedPages).toEqual([{ key: 'mhcu', label: 'Cek Awal', url: 'https://attentiveid.com/mhcu' }])
  })

  it('keeps a spreadsheet from reading a label as a formula', () => {
    expect(adsCsv(view(false), 25000)).toContain(`"'=Video"`)
  })
})
