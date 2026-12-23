import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from '../src/App'
import { AuthProvider } from '../src/features/auth/auth-context'

const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body })

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  )

const stub = (answers: (url: string) => unknown) => {
  const calls: { url: string; body?: string }[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, body: typeof init?.body === 'string' ? init.body : undefined })
    return answers(url) ?? json({}, 404)
  }))
  return calls
}

describe('scale request and download pages', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    window.location.hash = ''
  })

  it('shows no form before the file is uploaded', async () => {
    stub((url) => (url.endsWith('/api/content/measures/kontrol-diri') ? json({ available: false }) : undefined))
    open('/alat-ukur/kontrol-diri')
    expect(await screen.findByText(/belum tersedia|cannot be requested yet/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Kirim permintaan|Send request/ })).toBeNull()
  })

  it('sends a complete request', async () => {
    const calls = stub((url) => {
      if (url.endsWith('/api/content/measures/kontrol-diri')) return json({ available: true })
      if (url.endsWith('/requests')) return json({ status: 'success' }, 201)
    })
    open('/alat-ukur/kontrol-diri')
    fireEvent.change(await screen.findByLabelText(/Nama lengkap|Full name/), { target: { value: 'Siti Rahma' } })
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'siti@example.test' } })
    fireEvent.change(screen.getByLabelText(/Institusi|Institution/), { target: { value: 'Universitas Contoh' } })
    fireEvent.change(screen.getByLabelText(/Tujuan penelitian|Research purpose/), { target: { value: 'Skripsi tentang kontrol diri mahasiswa.' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: /Kirim permintaan|Send request/ }))
    expect(await screen.findByText(/Permintaan terkirim|Request sent/)).toBeTruthy()
    expect(JSON.parse(calls.find((c) => c.url.endsWith('/requests'))!.body!).agreed).toBe(true)
  })

  it('downloads only when the button is pressed, with the token in the body', async () => {
    window.location.hash = 'the-token'
    const calls = stub((url) => (url.endsWith('/download/check') ? json({ link: 'ready' }) : url.endsWith('/download') ? json({}, 410) : undefined))
    open('/alat-ukur/unduh')
    const button = await screen.findByRole('button', { name: /Unduh sekarang|Download now/ })
    expect(calls.some((c) => c.url.endsWith('/download'))).toBe(false)
    fireEvent.click(button)
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/sudah dipakai|has been used/))
    expect(JSON.parse(calls.find((c) => c.url.endsWith('/download'))!.body!)).toEqual({ token: 'the-token' })
    expect(calls.every((c) => !c.url.includes('the-token'))).toBe(true)
  })
})
