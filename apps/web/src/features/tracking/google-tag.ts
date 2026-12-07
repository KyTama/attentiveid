/**
 * The Google tag, only when the owner has entered an ID in the portal. It is loaded where ads need it: on a visit that came
 * from a Google ad, on the booking page and on the booking thank-you page. Never in the portal or on the assessment forms.
 */
import { GOOGLE_CONVERSION_LABEL, GOOGLE_TAG_ID } from '@attentiveid/shared'

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

interface TagSettings {
  id: string
  label: string
}

let loading: Promise<TagSettings | null> | null = null

export const loadGoogleTag = (): Promise<TagSettings | null> => {
  loading ??= (async () => {
    const response = await fetch('/api/content/google-tag')
    const json = (await response.json()) as Partial<TagSettings>
    const id = typeof json.id === 'string' && GOOGLE_TAG_ID.test(json.id) ? json.id : ''
    if (!id) return null
    window.dataLayer = window.dataLayer ?? []
    // Google's tag reads the arguments object itself, not a copy in an array.
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments)
    }
    window.gtag('js', new Date())
    window.gtag('config', id)
    const script = document.createElement('script')
    script.async = true
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`
    document.head.appendChild(script)
    return { id, label: typeof json.label === 'string' && GOOGLE_CONVERSION_LABEL.test(json.label) ? json.label : '' }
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
