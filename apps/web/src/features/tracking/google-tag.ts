/**
 * The Google tag, only when the owner has entered an ID in the portal. It is loaded where ads need it: on a visit that came
 * from a Google ad, on the booking page and on the booking thank-you page. Never in the portal or on the assessment forms.
 */
import { GOOGLE_CONVERSION_LABEL, GOOGLE_TAG_ID } from '@attentiveid/shared'
import { reportBookingFunnelStep } from './booking-funnel'

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

interface TagSettings {
  id: string
  label: string
  whatsappLabel: string
}

let loading: Promise<TagSettings | null> | null = null

export const loadGoogleTag = (): Promise<TagSettings | null> => {
  loading ??= (async () => {
    const response = await fetch('/api/content/google-tag')
    const json = (await response.json()) as Partial<Record<keyof TagSettings, unknown>>
    const id = typeof json.id === 'string' && GOOGLE_TAG_ID.test(json.id) ? json.id : ''
    if (!id) return null
    window.dataLayer = window.dataLayer ?? []
    // Google's tag reads the arguments object itself, not a copy in an array.
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments)
    }
    // This is a mental-health service: no personalised ads and no remarketing lists. Ad storage stays on so a visit that came from a
    // Google ad click is still recognised and conversions still count. Must run before 'config'.
    window.gtag('consent', 'default', { ad_storage: 'granted', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' })
    window.gtag('js', new Date())
    window.gtag('config', id)
    const script = document.createElement('script')
    script.async = true
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`
    document.head.appendChild(script)
    const pick = (v: unknown) => (typeof v === 'string' && GOOGLE_CONVERSION_LABEL.test(v) ? v : '')
    return { id, label: pick(json.label), whatsappLabel: pick(json.whatsappLabel) }
  })().catch(() => null)
  return loading
}

/** True for a visit that arrived from a Google ad. */
export const fromGoogleAd = (search: string): boolean => {
  const query = new URLSearchParams(search)
  return ['gclid', 'gbraid', 'wbraid'].some((name) => query.get(name))
}

/** One booking, once: the booking code lets Google drop a repeat (a refresh of the thank-you page). */
export const reportBookingToGoogle = async (bookingCode: string): Promise<void> => {
  const tag = await loadGoogleTag()
  if (tag?.label) window.gtag?.('event', 'conversion', { send_to: `${tag.id}/${tag.label}`, transaction_id: bookingCode })
}

const sentSteps = new Set<number>()

/**
 * The "Step N reached" conversions in the Google Ads account below: Secondary, so they are reported but never steer bidding.
 * Labels only mean something inside that account, so nothing is sent if the portal holds another tag ID.
 */
const STEP_ACCOUNT = 'AW-18617562831'
const STEP_LABELS: Partial<Record<number, string>> = {
  2: '9KnfCMDOtMwdEM_txa1F',
  3: 'QMx5CMPOtMwdEM_txa1F',
  4: 'uKrRCMbOtMwdEM_txa1F',
  5: 'Qy2XCMnOtMwdEM_txa1F',
  6: 'qioyCMzOtMwdEM_txa1F',
}

/** A visitor reached a booking step (1 to 6), counted once per visit. Needs no consent data: only the step number is sent. */
export const trackBookingStep = (step: number): void => {
  if (!Number.isInteger(step) || step < 1 || step > 6 || sentSteps.has(step)) return
  sentSteps.add(step)
  reportBookingFunnelStep(step)
  void loadGoogleTag().then((tag) => {
    if (!tag) return
    window.gtag?.('event', 'booking_step', { step_number: step, event_label: `step${step}` })
    const label = tag.id === STEP_ACCOUNT ? STEP_LABELS[step] : undefined
    if (label) window.gtag?.('event', 'conversion', { send_to: `${tag.id}/${label}` })
  })
  window.fbq?.('trackCustom', 'BookingStep', { step_number: step })
}

/** A visitor clicked the WhatsApp button on the thank-you screen. */
export const trackWhatsAppClick = (bookingCode: string): void => {
  void loadGoogleTag().then((tag) => {
    if (!tag) return
    window.gtag?.('event', 'booking_whatsapp_click', { booking_code: bookingCode })
    if (tag.whatsappLabel) window.gtag?.('event', 'conversion', { send_to: `${tag.id}/${tag.whatsappLabel}` })
  })
  window.fbq?.('trackCustom', 'BookingWhatsAppClick')
}
