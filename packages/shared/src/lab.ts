/** The Laboratory page: research teasers, an anonymous idea board (shown only after an admin approves) and messages. */
export interface LabProjectInput {
  titleId: string
  titleEn: string
  summaryId: string
  summaryEn: string
  visible: boolean
  sortOrder: number
}
export interface LabProject extends LabProjectInput {
  id: string
}

export type LabIdeaStatus = 'pending' | 'approved' | 'rejected'
export interface LabIdea {
  id: string
  text: string
  status: LabIdeaStatus
  votes: number
  createdAt: string
}

export const LAB_MESSAGE_KINDS = ['support', 'collaborate'] as const
export type LabMessageKind = typeof LAB_MESSAGE_KINDS[number]
export interface LabMessage {
  id: string
  kind: LabMessageKind
  projectTitle: string
  name: string
  email: string
  message: string
  createdAt: string
}

export const LAB_IDEA_MIN = 10
export const LAB_IDEA_MAX = 280

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

export const validateLabProject = (input: unknown): { ok: true; value: LabProjectInput } | { ok: false; message: string } => {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const titleId = text(raw.titleId)
  const titleEn = text(raw.titleEn) || titleId
  const summaryId = text(raw.summaryId)
  const summaryEn = text(raw.summaryEn) || summaryId
  const sortOrder = Number(raw.sortOrder ?? 0)
  if (titleId.length < 3 || titleId.length > 160 || titleEn.length > 160) return { ok: false, message: 'Judul wajib diisi (3 sampai 160 huruf).' }
  if (summaryId.length > 1200 || summaryEn.length > 1200) return { ok: false, message: 'Ringkasan maksimal 1200 huruf.' }
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 9999) return { ok: false, message: 'Urutan harus angka 0 sampai 9999.' }
  return { ok: true, value: { titleId, titleEn, summaryId, summaryEn, visible: raw.visible !== false, sortOrder } }
}
