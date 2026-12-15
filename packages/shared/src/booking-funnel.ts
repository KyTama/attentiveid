/**
 * Our own count of how far people get in the booking form (steps 1 to 6, then "sent"), for both booking links.
 * Anonymous: a random id made for one visit, a step number and a site name. No name, phone, e-mail, answer, IP or user agent.
 */
import { jakartaDay } from './traffic'

export const BOOKING_FUNNEL_SITES = ['attentiveid', 'zite'] as const
export type BookingFunnelSite = (typeof BOOKING_FUNNEL_SITES)[number]

/** Steps 1 to 6 are the form pages; 7 is "booking sent". */
export const BOOKING_FUNNEL_STEPS = [1, 2, 3, 4, 5, 6, 7] as const

export interface BookingFunnelEvent {
  site: BookingFunnelSite
  ref: string
  step: number
  day: string
}

export interface BookingFunnelRow {
  step: number
  /** Visits that reached this step. */
  visits: number
  /** Share of the visits that reached step 1. */
  share: number
  /** Share lost since the step before. */
  dropped: number
}

export interface BookingFunnelSiteReport {
  site: BookingFunnelSite
  visits: number
  rows: BookingFunnelRow[]
}

const REF = /^[A-Za-z0-9_-]{8,64}$/

/** Checks what a browser sent. The day is always ours, never the browser's. */
export const readBookingFunnelEvent = (body: unknown, now: Date): BookingFunnelEvent | null => {
  let value: unknown = body
  // A cross-site form post from the Zite app is plain text.
  if (typeof value === 'string') {
    if (value.length > 400) return null
    try {
      value = JSON.parse(value)
    } catch {
      return null
    }
  }
  if (!value || typeof value !== 'object') return null
  const { site, ref, step } = value as Record<string, unknown>
  if (!BOOKING_FUNNEL_SITES.includes(site as BookingFunnelSite)) return null
  if (typeof ref !== 'string' || !REF.test(ref)) return null
  if (typeof step !== 'number' || !Number.isInteger(step) || step < 1 || step > 7) return null
  return { site: site as BookingFunnelSite, ref, step, day: jakartaDay(now) }
}

/** Per site and step: how many different visits reached it, and where people stop. */
export const buildBookingFunnel = (events: BookingFunnelEvent[], from: string, to: string): BookingFunnelSiteReport[] =>
  BOOKING_FUNNEL_SITES.map((site) => {
    const reached = new Map<number, Set<string>>()
    for (const event of events) {
      if (event.site !== site || event.day < from || event.day > to) continue
      if (!reached.has(event.step)) reached.set(event.step, new Set())
      reached.get(event.step)!.add(event.ref)
    }
    const first = reached.get(1)?.size ?? 0
    let before = first
    const rows = BOOKING_FUNNEL_STEPS.map((step) => {
      const visits = reached.get(step)?.size ?? 0
      const row = { step, visits, share: first ? visits / first : 0, dropped: before ? Math.max(0, before - visits) / before : 0 }
      before = visits
      return row
    })
    return { site, visits: first, rows }
  })
