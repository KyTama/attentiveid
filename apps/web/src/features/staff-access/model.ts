import type { AccessAction, AccessLock, AccessModule, Permissions, UserRole } from '@attentiveid/shared'

export type BuiltInRole = Exclude<UserRole, 'custom'>

export const ROLE_NAME: Record<UserRole, [string, string]> = {
  superadmin: ['Super admin', 'Super admin'],
  admin: ['Administrator', 'Administrator'],
  psychologist: ['Psikolog', 'Psychologist'],
  custom: ['Custom', 'Custom'],
}

export const ACTION_NAME: Record<AccessAction, [string, string]> = {
  C: ['Tambah', 'Create'],
  R: ['Lihat', 'Read'],
  U: ['Ubah', 'Update'],
  D: ['Hapus', 'Delete'],
}

export const LOCK_NAME: Record<AccessLock, [string, string]> = {
  owner: ['Hanya akun pemilik', 'Owner account only'],
  handler: ['Hanya penanggung jawab laporan', 'Feedback handlers only'],
  admin: ['Hanya Administrator ke atas', 'Administrators only'],
  superadmin: ['Hanya Super admin', 'Super admin only'],
}

/** What a built-in role can do in one box today. */
export const builtInAllows = (module: AccessModule, role: BuiltInRole, action: AccessAction): 'yes' | 'own' | 'special' | 'no' => {
  if (!module.actions.includes(action)) return 'no'
  const lock = module.locked?.[action]
  // Owner and handler tools depend on the account's e-mail, whatever the role says.
  if (role === 'superadmin') return lock === 'owner' || lock === 'handler' ? 'special' : 'yes'
  const letters = role === 'admin' ? module.admin : module.psychologist
  if (letters.includes(action)) return lock === 'owner' ? 'special' : 'yes'
  return letters.includes(action.toLowerCase()) ? 'own' : 'no'
}

export interface StaffAccount {
  id: string
  email: string
  name: string
  role: UserRole
  status: 'active' | 'suspended'
  permissions?: Permissions
  psychologistId: string | null
  isOwner?: boolean
}

const SERVER_ENGLISH: Record<string, string> = {
  'Hanya superadmin yang dapat mengubah peran akun.': 'Only a super admin can change roles.',
  'Kamu tidak dapat mengubah peranmu sendiri.': 'You cannot change your own role.',
  'Peran akun pemilik tidak dapat diubah.': 'The owner account’s role cannot be changed.',
  'Harus selalu ada setidaknya satu superadmin aktif.': 'There must always be at least one active super admin.',
  'Email sudah terdaftar untuk pengguna lain.': 'That e-mail already belongs to another user.',
  'Pengguna tidak ditemukan.': 'User not found.',
}

export const serverMessage = (message: unknown, isEn: boolean): string | null =>
  typeof message === 'string' && message ? (isEn ? (SERVER_ENGLISH[message] ?? message) : message) : null
