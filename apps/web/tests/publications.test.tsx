import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_PUBLICATION_SETTINGS, type AdminArticle } from '@attentiveid/shared'
import { PublicationList } from '../src/features/publications/PublicationList'
import { ArticleForm } from '../src/features/publications/admin-forms'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const items = Array.from({ length: 12 }, (_, n) => ({ slug: `s${n}`, title: `Studi ${n}`, authors: 'HH Arifin', year: 2020 + (n % 2), researcherIds: ['h'] }))

describe('publication list', () => {
  it('shows ten first, and searching finds the rest by researcher name', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ...DEFAULT_PUBLICATION_SETTINGS, researchers: [{ id: 'h', name: 'Haykal' }], items }))))
    render(<MemoryRouter><PublicationList locale="id" /></MemoryRouter>)
    await screen.findByText('12 publikasi')
    expect(screen.getAllByRole('link')).toHaveLength(10)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'haykal 11' } })
    await waitFor(() => expect(screen.getAllByRole('link')).toHaveLength(1))
    expect(screen.getByRole('link')).toHaveAttribute('href', '/laboratory/publications/s11')
  })
})

const record: AdminArticle = {
  id: 'a1', slug: 'x', openalexId: '', researcherIds: ['h'], related: [], archived: false, pending: false, doiOk: true, syncedAt: null,
  synced: { title: 'Judul sinkron', authors: '', year: 2020, venue: '', abstract: '', doi: '', citations: 1, scholarUrl: '' }, edits: {}, source: 'sync',
}

describe('article edit window', () => {
  it('selects Dashboard when something is typed, and shows synced values again when switched back', async () => {
    const send = vi.fn(async () => ({}))
    render(<ArticleForm onClose={() => {}} onDone={() => {}} others={[]} record={record} researcherId="" send={send} />)
    const synced = screen.getByRole('radio', { name: /Synced data|Data sinkron/ })
    expect(synced).toBeChecked()
    const title = screen.getByRole('textbox', { name: /^(Title|Judul)$/ })
    fireEvent.change(title, { target: { value: 'Judul admin' } })
    expect(screen.getByRole('radio', { name: /^Dashboard/ })).toBeChecked()
    fireEvent.click(synced)
    expect(title).toHaveValue('Judul sinkron')
    fireEvent.click(screen.getByRole('radio', { name: /^Dashboard/ }))
    expect(title).toHaveValue('Judul admin')
    fireEvent.click(screen.getByRole('button', { name: /^(Save|Simpan)$/ }))
    await waitFor(() => expect(send).toHaveBeenCalledWith('/articles/a1', 'PUT', expect.objectContaining({ source: 'edit', fields: expect.objectContaining({ title: 'Judul admin' }) })))
  })
})
