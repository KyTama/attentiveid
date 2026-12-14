/**
 * Our own count of how far visitors get in the booking form. Sends only the site name, a random id made for this visit (kept in
 * this tab only) and a step number. Never a name, phone, e-mail, answer or booking code. Failures are ignored.
 */
const KEY = 'attentive_funnel_ref'

const visitId = (): string => {
  try {
    const saved = sessionStorage.getItem(KEY)
    if (saved && /^[A-Za-z0-9_-]{8,64}$/.test(saved)) return saved
    const made = crypto.randomUUID()
    sessionStorage.setItem(KEY, made)
    return made
  } catch {
    // Storage blocked: an id for this page load only.
    return crypto.randomUUID()
  }
}

export const reportBookingFunnelStep = (step: number): void => {
  if (!Number.isInteger(step) || step < 1 || step > 7) return
  try {
    void fetch('/api/booking-funnel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ site: 'attentiveid', ref: visitId(), step }),
      keepalive: true,
      credentials: 'omit',
    }).catch(() => undefined)
  } catch {
    // Counting must never get in the way of booking.
  }
}
