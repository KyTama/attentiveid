import type { FeedbackBoard, FeedbackErrors, FeedbackReport, FeedbackSubmission, UpdateLogEntry } from '@attentiveid/shared'
import { getActiveAuthHeaders } from '@/features/auth/auth-context'

export type FeedbackSendResult =
  | { status: 'success' }
  | { status: 'invalid'; errors: FeedbackErrors }
  | { status: 'rateLimited' }
  | { status: 'failed' }

export async function sendFeedback(values: FeedbackSubmission & { website: string }, files: File[] = []): Promise<FeedbackSendResult> {
  try {
    // Without files the report goes as JSON; with files as a form upload (the browser sets that header itself).
    let init: RequestInit = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) }
    if (files.length > 0) {
      const form = new FormData()
      for (const [key, value] of Object.entries(values)) form.append(key, value)
      for (const file of files) form.append('files', file)
      init = { method: 'POST', body: form }
    }
    const response = await fetch('/api/public/feedback', init)
    if (response.ok) return { status: 'success' }
    if (response.status === 429) return { status: 'rateLimited' }
    const body = (await response.json().catch(() => null)) as { errors?: FeedbackErrors } | null
    if (response.status === 400 && body?.errors) return { status: 'invalid', errors: body.errors }
    return { status: 'failed' }
  } catch {
    return { status: 'failed' }
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: 'include',
    // A form upload sets its own content type.
    headers: { ...getActiveAuthHeaders(), ...(typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}) },
  })
  const json = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(json?.message || `Permintaan gagal (${response.status})`)
  return json as T
}

export const listFeedback = async () => (await request<{ data: FeedbackBoard }>('/api/admin/feedback')).data

export const updateFeedback = async (id: string, change: Partial<Pick<FeedbackReport, 'status' | 'kind' | 'assignee'>>) =>
  (await request<{ data: FeedbackReport }>(`/api/admin/feedback/${id}`, { method: 'PUT', body: JSON.stringify(change) })).data

export const addFeedbackNote = async (id: string, body: string, files: File[]) => {
  const form = new FormData()
  form.append('body', body)
  for (const file of files) form.append('files', file)
  return (await request<{ data: FeedbackReport }>(`/api/admin/feedback/${id}/notes`, { method: 'POST', body: form })).data
}

export const copyFeedbackToDrive = async (id: string) =>
  (await request<{ data: FeedbackReport }>(`/api/admin/feedback/${id}/drive`, { method: 'POST' })).data

export const deleteFeedback = (id: string) => request(`/api/admin/feedback/${id}`, { method: 'DELETE' })

export const listUpdateLog = () => request<{ data: UpdateLogEntry[]; removed?: UpdateLogEntry[]; canEdit?: boolean }>('/api/admin/update-log')

/** Without an id a new entry is added; with one, that entry's text is changed. */
export const saveUpdateEntry = (entry: { title: string; detail: string; at?: string }, id?: string) =>
  request<{ id?: string }>(id ? `/api/admin/update-log/${id}` : '/api/admin/update-log', { method: id ? 'PUT' : 'POST', body: JSON.stringify(entry) })

/** Attaches images or files to an entry; a copy also goes to Drive. */
export const uploadUpdateFiles = (entryId: string, files: File[]) => {
  const form = new FormData()
  for (const file of files) form.append('files', file)
  return request(`/api/admin/update-log/${entryId}/files`, { method: 'POST', body: form })
}

export const removeUpdateFile = (fileId: string) => request(`/api/admin/update-log/files/${fileId}`, { method: 'DELETE' })

/** The bytes of an attached file (the request needs the sign-in, so a plain link would not work). */
export async function fetchUpdateFile(fileId: string): Promise<Blob> {
  const response = await fetch(`/api/admin/update-log/files/${fileId}`, { credentials: 'include', headers: getActiveAuthHeaders() })
  if (!response.ok) throw new Error(`Berkas gagal dibuka (${response.status})`)
  return response.blob()
}

export const removeUpdateEntry = (id: string) => request(`/api/admin/update-log/${id}`, { method: 'DELETE' })

export const restoreUpdateEntry = (id: string) => request(`/api/admin/update-log/${id}/restore`, { method: 'POST' })
