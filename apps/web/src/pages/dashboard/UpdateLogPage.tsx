import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { UPDATE_DETAIL_MAX, UPDATE_TITLE_MAX, UPDATE_TITLE_MIN, type UpdateLogEntry } from '@attentiveid/shared'
import { listUpdateLog, removeUpdateEntry, restoreUpdateEntry, saveUpdateEntry } from '@/features/feedback/service'
import { useTx } from '@/features/i18n/use-tx'

const PAGE_SIZE = 30
const field = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900'
const quiet = 'cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-60'
const strong = 'cursor-pointer rounded-lg bg-navy-700 px-4 py-2 text-xs font-semibold text-[#fff] disabled:opacity-60'

/** The value a date-and-time box wants, in the reader's own time zone. */
const localInput = (iso: string) => {
  const date = new Date(iso)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

interface FormProps {
  entry?: UpdateLogEntry
  busy: boolean
  onCancel: () => void
  onSave: (value: { title: string; detail: string; at?: string }) => void
}

function EntryForm({ entry, busy, onCancel, onSave }: FormProps) {
  const { tx } = useTx()
  const [title, setTitle] = useState(entry?.title ?? '')
  const [detail, setDetail] = useState(entry?.detail ?? '')
  const [at, setAt] = useState(() => localInput(entry?.at ?? new Date().toISOString()))
  // A release keeps the date it went out.
  const dated = !entry || entry.source === 'manual'

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSave({ title, detail, ...(dated && at ? { at: new Date(at).toISOString() } : {}) })
  }

  return (
    <form aria-label={entry ? tx('Ubah entri', 'Edit entry') : tx('Entri baru', 'New entry')} className="space-y-3 rounded-2xl border border-slate-300 bg-white p-4" onSubmit={submit}>
      <label className="block text-xs font-semibold text-slate-700">
        {tx('Judul', 'Title')}
        <input className={field} maxLength={UPDATE_TITLE_MAX} minLength={UPDATE_TITLE_MIN} onChange={(event) => setTitle(event.target.value)} required value={title} />
      </label>
      <label className="block text-xs font-semibold text-slate-700">
        {tx('Rincian (boleh kosong)', 'Details (optional)')}
        <textarea className={field} maxLength={UPDATE_DETAIL_MAX} onChange={(event) => setDetail(event.target.value)} rows={4} value={detail} />
      </label>
      {dated && (
        <label className="block text-xs font-semibold text-slate-700 sm:max-w-64">
          {tx('Tanggal dan jam', 'Date and time')}
          <input className={field} onChange={(event) => setAt(event.target.value)} type="datetime-local" value={at} />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <button className={strong} disabled={busy} type="submit">{tx('Simpan', 'Save')}</button>
        <button className={quiet} onClick={onCancel} type="button">{tx('Batal', 'Cancel')}</button>
      </div>
    </form>
  )
}

/** History of website updates. Releases are listed automatically; named people can add, reword and remove entries. */
export function UpdateLogPage() {
  const { tx, isEn } = useTx()
  const [entries, setEntries] = useState<UpdateLogEntry[] | null>(null)
  const [removed, setRemoved] = useState<UpdateLogEntry[]>([])
  const [canEdit, setCanEdit] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [shown, setShown] = useState(PAGE_SIZE)
  /** 'new', the id being edited, or nothing. */
  const [editing, setEditing] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const result = await listUpdateLog()
    setEntries(result.data)
    setRemoved(result.removed ?? [])
    setCanEdit(Boolean(result.canEdit))
  }, [])

  useEffect(() => {
    load().catch((caught) => setError(caught instanceof Error ? caught.message : 'Gagal memuat riwayat.'))
  }, [load])

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await work()
      await load()
      setEditing(null)
      setConfirming(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : tx('Gagal menyimpan.', 'Could not save.'))
    } finally {
      setBusy(false)
    }
  }

  const locale = isEn ? 'en-GB' : 'id-ID'
  const days = new Map<string, UpdateLogEntry[]>()
  for (const entry of (entries ?? []).slice(0, shown)) {
    const day = new Date(entry.at).toLocaleDateString(locale, { dateStyle: 'full' })
    days.set(day, [...(days.get(day) ?? []), entry])
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-12">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl" data-route-heading tabIndex={-1}>
            {tx('Riwayat Update', 'Update History')}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {tx(
              'Rilis website tercatat otomatis. Perubahan konten lewat dasbor (mis. teks beranda) tidak tercatat sendiri.',
              'Website releases are listed automatically. Content edits made in the portal (such as homepage text) are not listed by themselves.',
            )}
          </p>
        </div>
        {canEdit && (
          <button className={strong} disabled={editing === 'new'} onClick={() => setEditing('new')} type="button">
            {tx('Tambah entri', 'Add entry')}
          </button>
        )}
      </div>

      {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}
      {editing === 'new' && <EntryForm busy={busy} onCancel={() => setEditing(null)} onSave={(value) => void run(() => saveUpdateEntry(value))} />}
      {!entries && !error && <p className="text-sm text-slate-500">{tx('Memuat...', 'Loading...')}</p>}
      {entries?.length === 0 && <p className="text-sm text-slate-500">{tx('Belum ada riwayat update.', 'No update history yet.')}</p>}

      {[...days].map(([day, items]) => (
        <section aria-label={day} className="space-y-2" key={day}>
          <h2 className="text-sm font-bold text-slate-900">{day}</h2>
          <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            {items.map((entry) => (
              <li className="p-4" key={entry.id}>
                {editing === entry.id ? (
                  <EntryForm busy={busy} entry={entry} onCancel={() => setEditing(null)} onSave={(value) => void run(() => saveUpdateEntry(value, entry.id))} />
                ) : (
                  <>
                    <p className="break-words text-sm font-semibold text-slate-900">{entry.title}</p>
                    <p className="mt-0.5 break-words text-xs text-slate-500">
                      {new Date(entry.at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })} · {entry.author} ·{' '}
                      {entry.source === 'manual' ? tx('ditulis manual', 'typed by hand') : entry.id}
                      {entry.editedBy ? ` · ${tx('diubah oleh', 'edited by')} ${entry.editedBy}` : ''}
                    </p>
                    {entry.detail && (
                      <details className="mt-1.5">
                        <summary className="cursor-pointer text-xs font-medium text-slate-600">{tx('Rincian', 'Details')}</summary>
                        <p className="mt-1.5 whitespace-pre-wrap break-words text-sm text-slate-700">{entry.detail}</p>
                      </details>
                    )}
                    {canEdit && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {confirming === entry.id ? (
                          <>
                            <span className="text-xs text-slate-700">{tx('Hapus entri ini? Bisa dipulihkan.', 'Delete this entry? It can be restored.')}</span>
                            <button className={`${quiet} text-rose-700`} disabled={busy} onClick={() => void run(() => removeUpdateEntry(entry.id))} type="button">{tx('Ya, hapus', 'Yes, delete')}</button>
                            <button className={quiet} onClick={() => setConfirming(null)} type="button">{tx('Batal', 'Cancel')}</button>
                          </>
                        ) : (
                          <>
                            <button aria-label={`${tx('Ubah', 'Edit')}: ${entry.title}`} className={quiet} onClick={() => setEditing(entry.id)} type="button">{tx('Ubah', 'Edit')}</button>
                            <button aria-label={`${tx('Hapus', 'Delete')}: ${entry.title}`} className={quiet} onClick={() => setConfirming(entry.id)} type="button">{tx('Hapus', 'Delete')}</button>
                          </>
                        )}
                      </div>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {entries && entries.length > shown && (
        <button className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" onClick={() => setShown(shown + PAGE_SIZE)} type="button">
          {tx('Tampilkan lebih banyak', 'Show more')}
        </button>
      )}

      {canEdit && removed.length > 0 && (
        <details className="rounded-2xl border border-slate-200 bg-white p-4">
          <summary className="cursor-pointer text-sm font-semibold text-slate-700">{tx('Entri terhapus', 'Deleted entries')} ({removed.length})</summary>
          <ul className="mt-2 divide-y divide-slate-200">
            {removed.map((entry) => (
              <li className="flex flex-wrap items-center justify-between gap-2 py-2" key={entry.id}>
                <span className="min-w-0 flex-1 break-words text-sm text-slate-700">{entry.title}</span>
                <button aria-label={`${tx('Pulihkan', 'Restore')}: ${entry.title}`} className={quiet} disabled={busy} onClick={() => void run(() => restoreUpdateEntry(entry.id))} type="button">{tx('Pulihkan', 'Restore')}</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
