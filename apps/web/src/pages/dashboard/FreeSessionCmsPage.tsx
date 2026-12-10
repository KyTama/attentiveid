import { useCallback, useEffect, useState } from 'react'
import { genderLabel, keluhanLabel, planIntentLabel, type FreeSessionPlanIntent, type FreeSessionRecord } from '@attentiveid/shared'
import { Download, FileSpreadsheet } from 'lucide-react'
import { useAuth } from '../../features/auth/auth-context'
import { useTx } from '@/features/i18n/use-tx'
import { canAccessExperimental } from '../../features/experimental/access'

interface FreeSessionReport {
  total: number
  unique: number
  duplicates: number
  records: FreeSessionRecord[]
}

const apiBaseUrl = () =>
  import.meta.env.VITE_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')

interface SheetStatus {
  configured: boolean
  pending: number
  failed: number
  spreadsheetUrl: string | null
}

const INTENT_BADGE_CLASS: Record<FreeSessionPlanIntent, string> = {
  lanjut: 'border border-emerald-200 bg-emerald-50 text-emerald-700',
  ragu: 'border border-amber-200 bg-amber-50 text-amber-700',
  satu: 'border border-rose-200 bg-rose-50 text-rose-700',
}

export function FreeSessionCmsPage() {
  const { accessToken, user } = useAuth()
  const { tx } = useTx()
  // Only the owner superadmin account sees the delete button; the API refuses everyone else too.
  const isOwner = user?.role === 'superadmin' && canAccessExperimental(user.email)
  const [reloadKey, setReloadKey] = useState(0)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [sheet, setSheet] = useState<SheetStatus | null>(null)
  const [sheetMessage, setSheetMessage] = useState<string | null>(null)
  const [isSyncing, setIsSyncing] = useState(false)
  const [report, setReport] = useState<FreeSessionReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [downloadingFormat, setDownloadingFormat] = useState<'csv' | 'xlsx' | null>(null)

  const authHeaders = useCallback(
    (): HeadersInit => (accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    [accessToken],
  )

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await fetch(`${apiBaseUrl()}/api/admin/free-session/submissions`, { headers: authHeaders() })
        if (!res.ok) throw new Error('Gagal memuat data sesi gratis.')
        const json = (await res.json()) as { data: FreeSessionReport }
        if (!cancelled) setReport(json.data)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Gagal memuat data sesi gratis.')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [authHeaders, reloadKey])

  async function deleteRecord(record: FreeSessionRecord) {
    const ok = window.confirm(
      tx(
        `Hapus "${record.name}" (${record.phone}) secara permanen? Baris di Google Sheet tidak ikut terhapus dan harus dihapus manual.`,
        `Permanently delete "${record.name}" (${record.phone})? The Google Sheet row is not removed and must be deleted by hand.`,
      ),
    )
    if (!ok) return
    setDeletingId(record.id)
    setError(null)
    try {
      const res = await fetch(`${apiBaseUrl()}/api/admin/free-session/submissions/${encodeURIComponent(record.id)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      })
      if (!res.ok) throw new Error(tx('Gagal menghapus data.', 'Failed to delete the entry.'))
      setReloadKey((key) => key + 1)
      void loadSheetStatus()
    } catch (err) {
      setError(err instanceof Error ? err.message : tx('Gagal menghapus data.', 'Failed to delete the entry.'))
    } finally {
      setDeletingId(null)
    }
  }

  const loadSheetStatus = useCallback(async () => {
    try {
      const res = await fetch(`${apiBaseUrl()}/api/admin/free-session/sheet-status`, { headers: authHeaders() })
      const data = res.ok ? ((await res.json()) as { data?: SheetStatus }).data : undefined
      if (data && typeof data.configured === 'boolean') setSheet(data)
    } catch {
      // the status is informational; the report still works without it
    }
  }, [authHeaders])

  useEffect(() => {
    void loadSheetStatus()
  }, [loadSheetStatus])

  async function syncSheet() {
    setIsSyncing(true)
    setSheetMessage(null)
    try {
      const res = await fetch(`${apiBaseUrl()}/api/admin/free-session/sync-sheet`, { method: 'POST', headers: authHeaders() })
      const json = (await res.json().catch(() => null)) as { data?: { synced: number; pending: number; error: string | null } } | null
      if (!res.ok || !json?.data) throw new Error(tx('Gagal menjalankan sinkronisasi.', 'Failed to run the sync.'))
      const { synced, pending, error: syncError } = json.data
      setSheetMessage(
        syncError
          ? tx(`Belum berhasil: ${syncError}`, `Not successful yet: ${syncError}`)
          : tx(`${synced} baris dikirim ke Google Sheet. Sisa belum terkirim: ${pending}.`, `${synced} rows sent to the Google Sheet. Still not sent: ${pending}.`),
      )
      await loadSheetStatus()
    } catch (err) {
      setSheetMessage(err instanceof Error ? err.message : tx('Gagal menjalankan sinkronisasi.', 'Failed to run the sync.'))
    } finally {
      setIsSyncing(false)
    }
  }

  async function downloadReport(format: 'csv' | 'xlsx') {
    setDownloadingFormat(format)
    setError(null)
    try {
      const res = await fetch(`${apiBaseUrl()}/api/admin/free-session/export.${format}`, { headers: authHeaders() })
      if (!res.ok) throw new Error(tx('Gagal mengunduh report.', 'Failed to download report.'))
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `sesi-gratis-report-${new Date().toISOString().slice(0, 10)}.${format}`
      link.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : tx('Gagal mengunduh report.', 'Failed to download report.'))
    } finally {
      setDownloadingFormat(null)
    }
  }

  const downloadCsv = () => downloadReport('csv')
  const downloadXlsx = () => downloadReport('xlsx')

  const withPlan = report?.records.filter((r) => Boolean(r.planIntent)) ?? []
  const continuingCount = withPlan.filter((r) => r.planIntent === 'lanjut' || r.planIntent === 'ragu').length
  const singleSessionCount = withPlan.filter((r) => r.planIntent === 'satu').length
  const singleSessionPct = withPlan.length > 0 ? Math.round((singleSessionCount / withPlan.length) * 100) : null

  const stats = [
    {
      label: tx('Total submission', 'Total submissions'),
      value: report?.total,
      subnote: null as string | null,
    },
    {
      label: tx('Setelah dedup (unik)', 'Unique leads (deduped)'),
      value: report?.unique,
      subnote: report ? tx(`${report.duplicates} duplikat disaring`, `${report.duplicates} duplicates filtered`) : null,
    },
    {
      label: tx('Rencana lanjut / pertimbangkan', 'Continuing / considering'),
      value: report ? continuingCount : undefined,
      subnote: null as string | null,
    },
    {
      label: tx('Hanya ingin 1 sesi', 'Single-session only'),
      value: report
        ? singleSessionPct !== null
          ? `${singleSessionCount} (${singleSessionPct}%)`
          : String(singleSessionCount)
        : undefined,
      subnote: null as string | null,
    },
  ]

  return (
    <div className="max-w-7xl space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900" data-route-heading tabIndex={-1}>
            Sesi Gratis
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Pendaftar dari formulir /free-session. Duplikat (nama + nomor WhatsApp) disaring di report; data asli
            tetap tersimpan utuh.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void downloadXlsx()}
            disabled={downloadingFormat !== null || !report}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-navy-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-navy-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <FileSpreadsheet className="size-4 stroke-[1.75]" aria-hidden="true" />
            <span>{downloadingFormat === 'xlsx' ? tx('Mengunduh…', 'Downloading…') : 'Download .xlsx'}</span>
          </button>
          <button
            type="button"
            onClick={() => void downloadCsv()}
            disabled={downloadingFormat !== null || !report}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Download className="size-4 stroke-[1.75]" aria-hidden="true" />
            <span>{downloadingFormat === 'csv' ? tx('Mengunduh…', 'Downloading…') : 'Download report .csv'}</span>
          </button>
        </div>
      </div>

      <section aria-label="Google Sheet" className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm text-slate-700">
          <p className="font-semibold text-slate-900">Google Sheet</p>
          {sheet === null ? (
            <p className="text-xs text-slate-500">{tx('Memuat status…', 'Loading status…')}</p>
          ) : !sheet.configured ? (
            <p className="text-xs text-amber-700">
              {tx(
                'Belum tersambung: kredensial Google belum diatur di server, jadi pendaftar baru hanya tersimpan di database.',
                'Not connected: the Google credentials are not set on the server, so new sign-ups are only stored in the database.',
              )}
            </p>
          ) : (
            <p className="text-xs text-slate-600">
              {sheet.pending === 0
                ? tx('Semua pendaftar sudah ada di Google Sheet.', 'Every sign-up is in the Google Sheet.')
                : tx(`${sheet.pending} pendaftar belum ada di Google Sheet${sheet.failed ? ` (${sheet.failed} gagal terkirim)` : ''}.`, `${sheet.pending} sign-ups are not in the Google Sheet yet${sheet.failed ? ` (${sheet.failed} failed to send)` : ''}.`)}{' '}
              {tx('Pendaftar baru dikirim otomatis.', 'New sign-ups are sent automatically.')}
              {sheet.spreadsheetUrl ? (
                <>
                  {' '}
                  <a className="font-semibold text-navy-700 underline" href={sheet.spreadsheetUrl} rel="noopener noreferrer" target="_blank">
                    {tx('Buka sheet', 'Open the sheet')}
                  </a>
                </>
              ) : null}
            </p>
          )}
          {sheetMessage ? (
            <p className="mt-1 text-xs font-medium text-slate-800" role="status">
              {sheetMessage}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={syncSheet}
          disabled={isSyncing || !sheet?.configured}
          className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-navy-700 px-4 py-2.5 text-xs font-semibold text-navy-700 transition-colors hover:bg-navy-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSyncing ? tx('Mengirim…', 'Sending…') : tx('Kirim yang belum ke Google Sheet', 'Send the missing ones to the Google Sheet')}
        </button>
      </section>

      {error ? (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm font-medium text-red-700">
          {error}
        </p>
      ) : null}

      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-slate-200 bg-white p-5">
            <dd className="text-3xl font-bold tabular-nums text-slate-900">{isLoading ? '…' : (stat.value ?? '–')}</dd>
            <dt className="mt-1 text-xs text-slate-500">{stat.label}</dt>
            {stat.subnote ? <p className="mt-1 text-xs text-slate-400">{stat.subnote}</p> : null}
          </div>
        ))}
      </dl>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-[1100px] w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-3">Waktu</th>
              <th scope="col" className="px-4 py-3">Nama</th>
              <th scope="col" className="px-4 py-3">Umur</th>
              <th scope="col" className="px-4 py-3">WhatsApp</th>
              <th scope="col" className="px-4 py-3">Keluhan</th>
              <th scope="col" className="px-4 py-3">Rencana</th>
              <th scope="col" className="px-4 py-3">Tujuan</th>
              <th scope="col" className="px-4 py-3">Sesi</th>
              <th scope="col" className="px-4 py-3">Biaya/sesi</th>
              <th scope="col" className="px-4 py-3">Alasan biaya</th>
              <th scope="col" className="px-4 py-3">Bahasa</th>
              {isOwner ? <th scope="col" className="px-4 py-3 text-right">{tx('Hapus', 'Delete')}</th> : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {report?.records.map((record) => {
              const nameSubtext = [genderLabel(record.gender), record.email].filter(Boolean).join(' · ')
              return (
                <tr key={record.id}>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                    {new Date(record.createdAt).toLocaleString('id-ID')}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{record.name}</p>
                    {nameSubtext ? <p className="mt-0.5 text-xs text-slate-500">{nameSubtext}</p> : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums">{record.age}</td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums">{record.phone}</td>
                  <td className="max-w-xs px-4 py-3">
                    <p className="text-slate-900">{keluhanLabel(record.keluhan) ?? record.keluhan}</p>
                    {record.keluhanDetail ? (
                      <p className="mt-0.5 line-clamp-3 break-words text-xs text-slate-500" title={record.keluhanDetail}>
                        {record.keluhanDetail}
                      </p>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {record.planIntent ? (
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${INTENT_BADGE_CLASS[record.planIntent]}`}
                      >
                        {planIntentLabel(record.planIntent)}
                      </span>
                    ) : (
                      <span className="text-slate-400">–</span>
                    )}
                  </td>
                  <td className="max-w-xs px-4 py-3">
                    {record.planGoal ? (
                      <span className="break-words text-slate-700">{record.planGoal}</span>
                    ) : (
                      <span className="text-slate-400">–</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                    {record.planSessions != null ? (
                      <span>{`${record.planSessions} sesi`}</span>
                    ) : (
                      <span className="text-slate-400">–</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                    {record.planFee != null ? (
                      <span className="font-medium text-slate-900">{`Rp${record.planFee.toLocaleString('id-ID')}`}</span>
                    ) : (
                      <span className="text-slate-400">–</span>
                    )}
                  </td>
                  <td className="max-w-xs px-4 py-3">
                    {record.planFeeReason ? (
                      <span className="break-words text-slate-700">{record.planFeeReason}</span>
                    ) : (
                      <span className="text-slate-400">–</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {record.formLang ? (
                      <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                        {record.formLang.toUpperCase()}
                      </span>
                    ) : (
                      <span className="text-slate-400">–</span>
                    )}
                  </td>
                  {isOwner ? (
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void deleteRecord(record)}
                        disabled={deletingId === record.id}
                        aria-label={tx(`Hapus ${record.name}`, `Delete ${record.name}`)}
                        className="cursor-pointer rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {deletingId === record.id ? tx('Menghapus…', 'Deleting…') : tx('Hapus', 'Delete')}
                      </button>
                    </td>
                  ) : null}
                </tr>
              )
            })}
            {!isLoading && report?.records.length === 0 ? (
              <tr>
                <td colSpan={isOwner ? 12 : 11} className="px-4 py-8 text-center text-slate-500">
                  Belum ada pendaftar.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  )
}
