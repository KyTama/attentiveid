/** Where people book. The old address booking.attentiveid.com is no longer used. */
export const BOOKING_URL = 'https://attentiveid.com/booking'

/** Where a visitor lands after sending a booking. Google Ads counts a booking by this address. */
export const BOOKING_DONE_PATH = '/booking/thank-you'

const OLD = /https?:\/\/booking\.attentiveid\.com(?:\/[^\s"'<>?#]*)?/gi

/**
 * Content typed into the portal before the move may still hold the old address. This changes every such link on its way to
 * visitors, keeping anything after "?" (ad labels), without touching what is stored.
 */
export function moveBookingLinks<T>(value: T): T {
  if (typeof value === 'string') return value.replace(OLD, BOOKING_URL) as T
  if (Array.isArray(value)) return value.map((item) => moveBookingLinks(item)) as T
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, moveBookingLinks(item)])) as T
  }
  return value
}

/** Google's tag IDs (Ads "AW-…", Analytics "G-…", Google tag "GT-…"); empty = no Google tag at all. */
export const GOOGLE_TAG_ID = /^(?:AW|G|GT)-[A-Z0-9]{4,20}$/
export const GOOGLE_CONVERSION_LABEL = /^[A-Za-z0-9_-]{4,60}$/
