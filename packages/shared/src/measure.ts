/** Research scales that are sent out on request: staff approve each one, and the link downloads a watermarked PDF once. */

export const MEASURES = [
  {
    slug: 'kontrol-diri',
    titleId: 'Skala Kontrol Diri Ringkas versi Indonesia',
    titleEn: 'Brief Self-Control Scale, Indonesian version',
    citation:
      'Arifin, H. H., & Milla, M. N. (2020). Adaptasi dan properti psikometrik skala kontrol diri ringkas versi Indonesia. Jurnal Psikologi Sosial, 18(2), 179–195.',
  },
] as const

export type Measure = (typeof MEASURES)[number]
export const findMeasure = (slug: string): Measure | undefined => MEASURES.find((item) => item.slug === slug)

export const MEASURE_MAX_PDF_BYTES = 10 * 1024 * 1024
export const MEASURE_LINK_DAYS = 7

export type MeasureRequestStatus = 'pending' | 'approved' | 'rejected'
export type MeasureLinkState = 'ready' | 'used' | 'expired' | 'invalid'

export interface MeasureRequestInput {
  name: string
  email: string
  institution: string
  purpose: string
  agreed: boolean
  lang: 'id' | 'en'
}

export interface MeasureRequestDto {
  id: string
  measure: string
  code: string
  name: string
  email: string
  institution: string
  purpose: string
  status: MeasureRequestStatus
  createdAt: string
  decidedAt: string | null
  decidedBy: string | null
  linkExpiresAt: string | null
  downloadedAt: string | null
}

export interface MeasureFileInfo {
  fileName: string
  byteSize: number
  updatedAt: string
}

const EMAIL = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/
// Single-line fields: no line breaks or control characters (they end up in e-mail subjects and the watermark).
const line = (value: unknown) => (typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim() : '')

export const validateMeasureRequest = (input: unknown): { ok: true; value: MeasureRequestInput } | { ok: false; errors: Partial<Record<keyof MeasureRequestInput, true>> } => {
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const value: MeasureRequestInput = {
    name: line(body.name),
    email: line(body.email).toLowerCase(),
    institution: line(body.institution),
    purpose: typeof body.purpose === 'string' ? body.purpose.trim() : '',
    agreed: body.agreed === true,
    lang: body.lang === 'en' ? 'en' : 'id',
  }
  const errors: Partial<Record<keyof MeasureRequestInput, true>> = {}
  if (value.name.length < 2 || value.name.length > 100) errors.name = true
  if (value.email.length > 150 || !EMAIL.test(value.email)) errors.email = true
  if (value.institution.length < 2 || value.institution.length > 150) errors.institution = true
  if (value.purpose.length < 20 || value.purpose.length > 1000) errors.purpose = true
  if (!value.agreed) errors.agreed = true
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value }
}
