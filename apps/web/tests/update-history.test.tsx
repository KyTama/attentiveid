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
  it('attaches a picked file to the new entry, and lists the files of an entry', async () => {
    const withFile = { ...entry, files: [{ id: 'f1', name: 'notes.pdf', mimeType: 'application/pdf', size: 2048, inDrive: true }] }
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) =>
      new Response(JSON.stringify(init?.method === 'POST' && url === '/api/admin/update-log' ? { status: 'success', id: 'new-1' } : init?.method ? { status: 'success' } : { status: 'success', data: [withFile], removed: [], canEdit: true })))
    vi.stubGlobal('fetch', fetchMock)
    render(<UpdateLogPage />)
    expect((await screen.findByRole('button', { name: 'notes.pdf' })).textContent).toBe('notes.pdf')
    expect(screen.getByText(/2 KB · saved in Drive/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Add entry' }))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'With a picture' } })
    const picture = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'shot.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText(/Images or files/), { target: { files: [picture] } })
    expect(screen.getByText(/Will be attached: shot.png/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => url === '/api/admin/update-log/new-1/files' && init?.method === 'POST' && init.body instanceof FormData)).toBe(true))
  })

  it('refuses a file type that is not allowed before anything is sent', async () => {
    serve(true)
    render(<UpdateLogPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add entry' }))
    fireEvent.change(screen.getByLabelText(/Images or files/), { target: { files: [new File(['x'], 'run.exe')] } })
    expect((await screen.findByRole('alert')).textContent).toMatch(/not supported/)
  })
})
