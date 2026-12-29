import { describe, expect, it } from 'bun:test'
import { BOOKING_URL, GOOGLE_TAG_ID, moveBookingLinks } from './booking-link'

describe('the move from booking.attentiveid.com', () => {
  it('changes every stored old link, keeping ad labels and leaving the rest alone', () => {
    expect(moveBookingLinks({ a: ['https://booking.attentiveid.com/', 'https://booking.attentiveid.com/enterprise?utm_source=x'], b: { url: 'http://booking.attentiveid.com' }, c: 'https://big10.attentiveid.com/', n: 3, d: null }))
      .toEqual({ a: [BOOKING_URL, `${BOOKING_URL}?utm_source=x`], b: { url: BOOKING_URL }, c: 'https://big10.attentiveid.com/', n: 3, d: null })
  })
  it('accepts only real Google tag IDs', () => {
    expect(GOOGLE_TAG_ID.test('AW-123456789')).toBe(true)
    expect(GOOGLE_TAG_ID.test('AW-1" onload="x')).toBe(false)
  })
})
