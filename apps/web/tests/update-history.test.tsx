import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { UpdateLogPage } from '../src/pages/dashboard/UpdateLogPage'

const entry = { id: 'abc1234', at: '2026-11-30T12:00:00Z', author: 'A', title: 'A release', detail: '', source: 'release' }
const serve = (canEdit: boolean) => {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    new Response(JSON.stringify(init?.method ? { status: 'success' } : { status: 'success', data: [entry], removed: [], canEdit })))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('update history page', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('shows no editing controls to people who may not edit', async () => {
    serve(false)
    render(<UpdateLogPage />)
    await screen.findByText('A release')
    expect(screen.queryByRole('button', { name: 'Add entry' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^(Edit|Delete):/ })).toBeNull()
  })

  it('adds an entry, and deletes one only after a second press', async () => {
    const fetchMock = serve(true)
    render(<UpdateLogPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add entry' }))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Typed by hand' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => url === '/api/admin/update-log' && init?.method === 'POST' && String(init.body).includes('Typed by hand'))).toBe(true))

    const deletes = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE')
    fireEvent.click(await screen.findByRole('button', { name: 'Delete: A release' }))
    expect(deletes()).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }))
    await waitFor(() => expect(deletes()[0]?.[0]).toBe('/api/admin/update-log/abc1234'))
  })
})
