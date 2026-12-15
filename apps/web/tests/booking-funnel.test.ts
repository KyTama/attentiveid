import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reportBookingFunnelStep } from '@/features/tracking/booking-funnel'

describe('booking funnel report', () => {
  const calls: Array<{ url: string; body: Record<string, unknown>; credentials?: string }> = []
  beforeEach(() => {
    calls.length = 0
    sessionStorage.clear()
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)), credentials: init.credentials })
      return new Response(null, { status: 204 })
    }))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('sends only the site, one random visit id and the step, without cookies', () => {
    reportBookingFunnelStep(1)
    reportBookingFunnelStep(2)
    expect(calls).toHaveLength(2)
    expect(calls[0]!.url).toBe('/api/booking-funnel')
    expect(Object.keys(calls[0]!.body).sort()).toEqual(['ref', 'site', 'step'])
    expect(calls[0]!.body.site).toBe('attentiveid')
    expect(calls[0]!.body.ref).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
    expect(calls[1]!.body.ref).toBe(calls[0]!.body.ref)
    expect(calls[0]!.credentials).toBe('omit')
  })

  it('ignores steps outside 1 to 7 and never throws when the request fails', async () => {
    reportBookingFunnelStep(0)
    reportBookingFunnelStep(8)
    expect(calls).toHaveLength(0)
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    expect(() => reportBookingFunnelStep(3)).not.toThrow()
    await new Promise((r) => setTimeout(r, 0))
  })
})
