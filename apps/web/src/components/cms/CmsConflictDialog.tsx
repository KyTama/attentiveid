import { useState } from 'react'
import { AlertTriangle, Check, Copy, Download, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useTx } from '@/features/i18n/use-tx'

export interface CmsConflictDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  latestRevisionNumber?: number | null
  localDraft: unknown
  onReloadLatest: () => void | Promise<void>
  reloading?: boolean
}

function ConflictBackupActions({ localDraft }: { localDraft: unknown }) {
  const { tx } = useTx()
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState(false)

  const serializedDraft = () => JSON.stringify(localDraft, null, 2)

  const handleCopyJson = async () => {
    setCopyError(false)
    try {
      const payload = serializedDraft()
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload)
        setCopied(true)
        return
      }
      setCopyError(true)
    } catch {
      setCopyError(true)
    }
  }

  const handleDownloadBackup = () => {
    try {
      const payload = serializedDraft()
      const blob = new Blob([payload], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      const stamp = new Date().toISOString().replace(/[:.]/g, '-')
      anchor.href = url
      anchor.download = `attentive-landing-draft-backup-${stamp}.json`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
    } catch {
      // Ignore if environment lacks Blob URL support
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
      <p>
        {tx(
          'Memuat versi terbaru akan menggantikan perubahan lokal yang belum tersimpan di browser ini. Salin atau unduh backup terlebih dahulu agar perubahan Anda tidak hilang.',
          'Reloading the latest version will replace your unsaved local edits in this browser. Copy or download a backup first so no work is lost.',
        )}
      </p>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 bg-white text-xs dark:bg-slate-900"
          onClick={() => void handleCopyJson()}
        >
          {copied ? (
            <Check className="size-3.5 text-emerald-600" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Copy className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span>
            {copied
              ? tx('JSON Disalin ke Clipboard', 'JSON Copied to Clipboard')
              : 'Salin Perubahan Saya (JSON)'}
          </span>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 bg-white text-xs dark:bg-slate-900"
          onClick={handleDownloadBackup}
        >
          <Download className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Unduh Backup (.json)</span>
        </Button>
      </div>

      {copyError && (
        <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300" role="status">
          {tx(
            'Clipboard tidak tersedia di browser ini. Gunakan Unduh Backup (.json).',
            'Clipboard access is unavailable. Please use Unduh Backup (.json).',
          )}
        </p>
      )}
    </div>
  )
}

export function CmsConflictDialog({
  open,
  onOpenChange,
  latestRevisionNumber,
  localDraft,
  onReloadLatest,
  reloading = false,
}: CmsConflictDialogProps) {
  const { tx } = useTx()
  const [openCycle, setOpenCycle] = useState(0)

  const handleOpenChange = (nextOpen: boolean) => {
    if (reloading && !nextOpen) return
    if (!nextOpen) {
      setOpenCycle((c) => c + 1)
    }
    onOpenChange(nextOpen)
  }

  const revisionTag =
    typeof latestRevisionNumber === 'number' && Number.isFinite(latestRevisionNumber)
      ? ` (#${latestRevisionNumber})`
      : ''

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-w-lg rounded-xl border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-950"
        onEscapeKeyDown={(event) => {
          if (reloading) event.preventDefault()
        }}
        onPointerDownOutside={(event) => {
          if (reloading) event.preventDefault()
        }}
      >
        <DialogHeader className="text-left">
          <div className="flex items-start gap-3">
            <div
              className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-400"
              aria-hidden="true"
            >
              <AlertTriangle className="size-4.5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <DialogTitle className="text-base font-semibold leading-snug text-slate-900 dark:text-slate-100">
                {tx('Konflik Revisi Terdeteksi', 'Revision Conflict Detected')}
              </DialogTitle>
              <DialogDescription className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {tx(
                  `Editor Anda sudah tertinggal. Admin lain telah menyimpan revisi terbaru${revisionTag}.`,
                  `Your editor is out of date. Another administrator has saved a newer revision${revisionTag}.`,
                )}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <ConflictBackupActions key={openCycle} localDraft={localDraft} />

        <DialogFooter className="mt-2 gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={reloading}
            onClick={() => handleOpenChange(false)}
          >
            {tx('Tutup', 'Close')}
          </Button>
          <Button
            type="button"
            className="bg-navy-700 text-white hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 dark:hover:bg-gold-400"
            disabled={reloading}
            onClick={() => {
              setOpenCycle((c) => c + 1)
              void onReloadLatest()
            }}
          >
            {reloading ? (
              <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <RefreshCw className="size-4" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>Muat Versi Terbaru</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
