/** The teams of "Our Teams". Psychologists have their own directory (/psychologists); the others are edited as team members. */
export const TEAM_GROUPS = ['psych', 'scientist', 'counsel', 'ops', 'advisor'] as const
export type TeamGroup = typeof TEAM_GROUPS[number]

export const TEAM_GROUP_LABELS: Record<TeamGroup, { id: string; en: string }> = {
  psych: { id: 'Psikolog', en: 'Psychologists' },
  scientist: { id: 'Ilmuwan', en: 'Scientists' },
  counsel: { id: 'Konselor', en: 'Counselors' },
  ops: { id: 'Operasional', en: 'Operations' },
  advisor: { id: 'Penasihat', en: 'Advisors' },
}

/** The page of each team that is made of team members: /teams/<slug>. */
export const TEAM_PAGE_SLUGS = { scientist: 'scientists', counsel: 'counselors', ops: 'operations', advisor: 'advisors' } as const
export type TeamPageGroup = keyof typeof TEAM_PAGE_SLUGS
export const teamGroupOfSlug = (slug: string | undefined): TeamPageGroup | null =>
  (Object.keys(TEAM_PAGE_SLUGS) as TeamPageGroup[]).find((group) => TEAM_PAGE_SLUGS[group] === slug) ?? null

/** Longest text of each profile field, in characters. */
export const TEAM_TEXT_LIMITS = { shortBioId: 300, shortBioEn: 300, bioId: 5000, bioEn: 5000, quoteId: 300, quoteEn: 300 } as const
export type TeamProfileField = keyof typeof TEAM_TEXT_LIMITS

export interface TeamMemberInput {
  team: TeamGroup
  name: string
  roleId: string
  roleEn: string
  shortBioId?: string
  shortBioEn?: string
  bioId?: string
  bioEn?: string
  quoteId?: string
  quoteEn?: string
  /** A picture on this site ("/media/...") or an https address; empty shows initials. */
  photoUrl: string | null
  sortOrder: number
  visible: boolean
}

export interface TeamMemberDto extends TeamMemberInput {
  id: string
}

export type TeamMemberValidation =
  | { ok: true; value: TeamMemberInput }
  | { ok: false; errors: Partial<Record<keyof TeamMemberInput, string>> }

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

export const validateTeamMember = (input: unknown): TeamMemberValidation => {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const errors: Partial<Record<keyof TeamMemberInput, string>> = {}
  const team = text(raw.team) as TeamGroup
  if (!TEAM_GROUPS.includes(team)) errors.team = 'Pilih tim.'
  const name = text(raw.name)
  if (name.length < 2 || name.length > 120) errors.name = 'Nama wajib diisi (2 sampai 120 huruf).'
  const roleId = text(raw.roleId)
  const roleEn = text(raw.roleEn) || roleId
  if (roleId.length > 160) errors.roleId = 'Maks 160 huruf.'
  if (roleEn.length > 160) errors.roleEn = 'Maks 160 huruf.'
  const photoUrl = text(raw.photoUrl)
  // Browsers read "\" as "/" and drop tabs and line breaks, so either could turn "/..." into another site's address.
  if (photoUrl && (photoUrl.length > 500 || /[\\\s\u0000-\u001f]/.test(photoUrl) || !/^(\/(?!\/)|https:\/\/)/.test(photoUrl))) errors.photoUrl = 'Alamat foto harus diawali / atau https://.'
  const sortOrder = Number(raw.sortOrder ?? 0)
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 9999) errors.sortOrder = 'Urutan harus angka 0 sampai 9999.'
  const profile = {} as Record<TeamProfileField, string>
  for (const [key, max] of Object.entries(TEAM_TEXT_LIMITS) as Array<[TeamProfileField, number]>) {
    profile[key] = text(raw[key])
    if (profile[key].length > max) errors[key] = `Maks ${max} huruf.`
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, value: { team, name, roleId, roleEn, ...profile, photoUrl: photoUrl || null, sortOrder, visible: raw.visible !== false } }
}
