import { describe, expect, it } from 'bun:test'
import { buildBookingFunnel, readBookingFunnelEvent } from './booking-funnel'

const NOW = new Date('2026-12-15T20:00:00Z') // 03:00 next day in Jakarta

describe('booking funnel', () => {
  it('reads a valid event and uses our own Jakarta day', () => {
    expect(readBookingFunnelEvent({ site: 'zite', ref: 'abcd1234', step: 3, day: '1999-01-01' }, NOW)).toEqual({ site: 'zite', ref: 'abcd1234', step: 3, day: '2026-12-16' })
  })
  it('rejects bad input, long text and non-objects', () => {
    expect(readBookingFunnelEvent(null, NOW)).toBeNull()
    expect(readBookingFunnelEvent('x'.repeat(401), NOW)).toBeNull()
    expect(readBookingFunnelEvent('{"site":"zite","ref":"a@b.co.id","step":1}', NOW)).toBeNull()
    expect(readBookingFunnelEvent({ site: 'zite', ref: 'abcd1234', step: 7.1 }, NOW)).toBeNull()
  })
  it('counts different visits per step, per site, and the drop-off', () => {
    const e = (site: 'attentiveid' | 'zite', ref: string, step: number, day = '2026-12-15') => ({ site, ref, step, day })
    const report = buildBookingFunnel([
      e('attentiveid', 'a', 1), e('attentiveid', 'a', 2), e('attentiveid', 'a', 3),
      e('attentiveid', 'b', 1), e('attentiveid', 'b', 2),
      e('attentiveid', 'c', 1),
      e('attentiveid', 'old', 1, '2026-11-01'),
      e('zite', 'z', 1)
    ], '2026-12-01', '2026-12-31')
    const a = report.find((r) => r.site === 'attentiveid')!
    expect(a.visits).toBe(3)
    expect(a.rows.map((r) => r.visits)).toEqual([3, 2, 1, 0, 0, 0, 0])
    expect(a.rows[1]!.share).toBeCloseTo(2 / 3)
    expect(a.rows[1]!.dropped).toBeCloseTo(1 / 3)
    expect(report.find((r) => r.site === 'zite')!.visits).toBe(1)
  })
  it('gives zeros, not NaN, with no visits', () => {
    const r = buildBookingFunnel([], '2026-12-01', '2026-12-31')[0]!
    expect(r.rows.every((row) => row.visits === 0 && row.share === 0 && row.dropped === 0)).toBe(true)
  })
})
