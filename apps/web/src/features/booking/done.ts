/** Hands a sent booking over to the thank-you page, which opens as a page of its own so ads can count it. */
import { BOOKING_DONE_PATH } from '@attentiveid/shared'

const KEY = 'attentive_booking_done'

export interface BookingDone {
  bookingCode: string
  waUrl: string
}

export const rememberBooking = (done: BookingDone) => {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(done))
  } catch {
    // Storage blocked: the thank-you page then sends the visitor back to the booking page.
  }
}

export const readBooking = (): BookingDone | null => {
  try {
    const done = JSON.parse(window.sessionStorage.getItem(KEY) ?? 'null') as BookingDone | null
    return done && typeof done.bookingCode === 'string' && typeof done.waUrl === 'string' && done.waUrl.startsWith('https://wa.me/') ? done : null
  } catch {
    return null
  }
}

/** A short pause so the booking events already on their way (Meta) are not cut off by leaving the page. */
export const openThankYou = () => {
  window.setTimeout(() => window.location.assign(BOOKING_DONE_PATH), 400)
}
