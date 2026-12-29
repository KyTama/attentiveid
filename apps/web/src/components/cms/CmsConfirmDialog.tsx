import { AlertTriangle, Info, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

export type CmsConfirmTone = 'primary' | 'danger' | 'warning'

export interface CmsConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  summaryItems?: readonly string[]
  confirmLabel: string
  cancelLabel: string
  tone?: CmsConfirmTone
  loading?: boolean
  onConfirm: () => void | Promise<void>
}

export function CmsConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  summaryItems,
  confirmLabel,
  cancelLabel,
  tone = 'primary',
  loading = false,
  onConfirm,
}: CmsConfirmDialogProps) {
  const handleOpenChange = (nextOpen: boolean) => {
    if (loading && !nextOpen) return
    onOpenChange(nextOpen)
  }

  const handleConfirm = async () => {
    if (loading) return
    await onConfirm()
  }

  const iconWrapperClass =
    tone === 'danger'
      ? 'bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-900'
      : tone === 'warning'
        ? 'bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-900'
        : 'bg-navy-50 text-navy-700 border-navy-200 dark:bg-navy-900/60 dark:text-navy-200 dark:border-navy-800'

  const confirmButtonClass =
    tone === 'warning'
      ? 'bg-amber-600 text-white hover:bg-amber-700 focus-visible:ring-amber-500'
      : tone === 'primary'
        ? 'bg-navy-700 text-white hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 dark:hover:bg-gold-400'
        : undefined

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-w-md rounded-xl border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-950"
        onEscapeKeyDown={(event) => {
          if (loading) event.preventDefault()
        }}
        onPointerDownOutside={(event) => {
          if (loading) event.preventDefault()
        }}
      >
        <DialogHeader className="text-left">
          <div className="flex items-start gap-3">
            <div
              className={cn(
                'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border',
                iconWrapperClass,
              )}
              aria-hidden="true"
            >
              {tone === 'primary' ? (
                <Info className="size-4.5" strokeWidth={1.75} />
              ) : (
                <AlertTriangle className="size-4.5" strokeWidth={1.75} />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <DialogTitle className="text-base font-semibold leading-snug text-slate-900 dark:text-slate-100">
                {title}
              </DialogTitle>
              <DialogDescription className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {description}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {summaryItems && summaryItems.length > 0 && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/60">
            <ul className="space-y-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {summaryItems.map((item, idx) => (
                <li key={`${idx}-${item}`} className="flex items-start gap-2">
                  <span
                    className="mt-1.5 size-1.5 shrink-0 rounded-full bg-slate-400 dark:bg-slate-500"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <DialogFooter className="mt-2 gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => handleOpenChange(false)}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={tone === 'danger' ? 'destructive' : 'default'}
            className={confirmButtonClass}
            disabled={loading}
            onClick={handleConfirm}
          >
            {loading && (
              <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{confirmLabel}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
