import { beforeEach, describe, expect, it, vi } from 'vitest'

const load = async () => {
  vi.resetModules()
  return import('@/features/tracking/google-tag')
}

describe('booking funnel tracking', () => {
  beforeEach(() => {
    delete window.gtag
    window.dataLayer = undefined
    vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => ({ id: 'AW-123456789', label: 'AbC-D_efGh12', whatsappLabel: 'Wa1-D_efGh12' }) })))
  })

  it('sends each step once and ignores steps outside 1-6', async () => {
    const { trackBookingStep, loadGoogleTag } = await load()
    await loadGoogleTag()
    const spy = vi.spyOn(window, 'gtag')
    trackBookingStep(2)
    trackBookingStep(2)
    trackBookingStep(7)
    trackBookingStep(0)
    await new Promise((r) => setTimeout(r, 0))
    const events = spy.mock.calls.filter((c) => c[1] === 'booking_step')
    expect(events).toHaveLength(1)
    expect(events[0][2]).toMatchObject({ step_number: 2 })
  })

  it('sends the step conversion for steps 2 to 6, once each, in the account the labels belong to', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => ({ id: 'AW-18617562831', label: '', whatsappLabel: '' }) })))
    const { trackBookingStep, loadGoogleTag } = await load()
    await loadGoogleTag()
    const spy = vi.spyOn(window, 'gtag')
    for (const step of [1, 2, 3, 4, 5, 6, 2]) trackBookingStep(step)
    await new Promise((r) => setTimeout(r, 0))
    const sent = spy.mock.calls.filter((c) => c[1] === 'conversion').map((c) => (c[2] as { send_to: string }).send_to)
    expect(sent).toEqual(
      ['9KnfCMDOtMwdEM_txa1F', 'QMx5CMPOtMwdEM_txa1F', 'uKrRCMbOtMwdEM_txa1F', 'Qy2XCMnOtMwdEM_txa1F', 'qioyCMzOtMwdEM_txa1F'].map((l) => `AW-18617562831/${l}`),
    )
  })

  it('sends no step conversion for another Google Ads account', async () => {
    const { trackBookingStep, loadGoogleTag } = await load()
    await loadGoogleTag()
    const spy = vi.spyOn(window, 'gtag')
    trackBookingStep(3)
    await new Promise((r) => setTimeout(r, 0))
    expect(spy.mock.calls.filter((c) => c[1] === 'conversion')).toHaveLength(0)
  })

  it('reports the WhatsApp click with its own conversion label', async () => {
    const { trackWhatsAppClick, loadGoogleTag } = await load()
    await loadGoogleTag()
    const spy = vi.spyOn(window, 'gtag')
    trackWhatsAppClick('BK-1')
    await new Promise((r) => setTimeout(r, 0))
    expect(spy.mock.calls.some((c) => c[1] === 'conversion' && (c[2] as { send_to: string }).send_to === 'AW-123456789/Wa1-D_efGh12')).toBe(true)
  })

  it('turns off ad personalisation before the tag is configured', async () => {
    const { loadGoogleTag } = await load()
    await loadGoogleTag()
    const calls = (window.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>))
    const consent = calls.findIndex((call) => call[0] === 'consent' && call[1] === 'default')
    const config = calls.findIndex((call) => call[0] === 'config')
    expect(consent).toBeGreaterThanOrEqual(0)
    expect(consent).toBeLessThan(config)
    expect(calls[consent]![2]).toMatchObject({ ad_personalization: 'denied', ad_user_data: 'denied', ad_storage: 'granted' })
  })

  it('does nothing when no Google tag ID is saved', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => ({ id: '', label: '' }) })))
    const { trackBookingStep } = await load()
    trackBookingStep(1)
    await new Promise((r) => setTimeout(r, 0))
    expect(window.gtag).toBeUndefined()
  })
})
