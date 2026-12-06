import { describe, expect, it } from 'vitest'
import { reportPsychologists, sippOf } from '../src/features/assessments/psychologist-options'

describe('psychologists for the report generator', () => {
  it('takes the SIPP number from the licence line, and nothing when it is still in process', () => {
    expect(sippOf('SIPP 20250389-2025-0371')).toBe('20250389-2025-0371')
    expect(sippOf('SIPPK 503/446/826/SIPPK/DPMPTSP/X/2025 (s.d. 2030)')).toBe('503/446/826/SIPPK/DPMPTSP/X/2025')
    expect(sippOf('STR 132482119-3084079 (SIPP Proses Perpanjangan)')).toBe('')
    expect(sippOf('Lulusan Baru Profesi UI (Proses SIPP/STR)')).toBe('')
    expect(sippOf('20190974-2021-02-1552')).toBe('20190974-2021-02-1552')
    expect(sippOf('Peneliti & Konsultan Psikologi Sosial (Non-Klinis)')).toBe('')
    expect(sippOf('STR 132482119-3084079')).toBe('')
    expect(sippOf(undefined)).toBe('')
  })

  it('prints the name with its titles, once, in name order', () => {
    const list = reportPsychologists([
      { id: 'b', name: 'Budi', credential: 'M.Psi., Psikolog', licenseNumber: 'SIPP 1-2' },
      { id: 'a', name: 'Ani, M.Psi.', credential: 'M.Psi.' },
    ])
    expect(list).toEqual([{ id: 'a', name: 'Ani, M.Psi.', sipp: '' }, { id: 'b', name: 'Budi, M.Psi., Psikolog', sipp: '1-2' }])
  })
})
