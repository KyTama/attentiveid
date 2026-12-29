import { useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTx } from '@/features/i18n/use-tx'
import { INTERACTIVE_SPRING } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { CmsConfirmDialog } from './CmsConfirmDialog'
import { reindexPositions } from './repeater-utils'

export interface RepeaterItemControls {
  index: number
  total: number
  canMoveUp: boolean
  canMoveDown: boolean
  canDuplicate: boolean
  canRemove: boolean
  moveUp: () => void
  moveDown: () => void
  duplicate: () => void
  requestRemove: () => void
}

export interface RepeaterListProps<T extends { id: string }> {
  title?: string
  description?: string
  items: readonly T[]
  minItems?: number
  maxItems?: number
  addLabel?: string
  emptyMessage?: string
  fieldIdPrefix?: string
  onAdd?: () => void
  onDuplicate?: (index: number) => void
  onReorder: (nextItems: T[]) => void
  onRemove?: (item: T, index: number) => void
  confirmDelete?: boolean
  deleteConfirmTitle?: string
  getItemSummary?: (item: T, index: number) => string
  renderItem: (item: T, index: number, controls: RepeaterItemControls) => ReactNode
  className?: string
}

export function RepeaterList<T extends { id: string }>({
  title,
  description,
  items,
  minItems = 0,
  maxItems,
  addLabel,
  emptyMessage,
  fieldIdPrefix,
  onAdd,
  onDuplicate,
  onReorder,
  onRemove,
  confirmDelete = true,
  deleteConfirmTitle,
  getItemSummary,
  renderItem,
  className,
}: RepeaterListProps<T>) {
  const { tx } = useTx()
  const prefersReducedMotion = useReducedMotion()
  const [pendingDelete, setPendingDelete] = useState<{
    item: T
    index: number
  } | null>(null)

  const canAdd = maxItems === undefined || items.length < maxItems
  const canDuplicateItem = Boolean(onDuplicate) && canAdd
  const canRemoveFloor = items.length > minItems && Boolean(onRemove)

  const moveItem = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= items.length || fromIndex === toIndex) return
    const next = [...items]
    const [moved] = next.splice(fromIndex, 1)
    next.splice(toIndex, 0, moved)
    onReorder(reindexPositions(next))
  }

  const handleRequestRemove = (item: T, index: number) => {
    if (!canRemoveFloor || !onRemove) return
    if (!confirmDelete) {
      onRemove(item, index)
      return
    }
    setPendingDelete({ item, index })
  }

  const pendingSummary = pendingDelete
    ? getItemSummary?.(pendingDelete.item, pendingDelete.index) ??
      `${tx('Item', 'Item')} #${pendingDelete.index + 1}`
    : null

  return (
    <div className={cn('space-y-3', className)}>
      {(title || description || onAdd || maxItems !== undefined) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-[1_1_14rem] space-y-0.5 break-words">
            <div className="flex flex-wrap items-center gap-2">
              {title && (
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {title}
                </h3>
              )}
              <Badge
                variant="outline"
                className="tabular-nums border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                {maxItems !== undefined
                  ? `${items.length} / ${maxItems}`
                  : `${items.length}`}
              </Badge>
            </div>
            {description && (
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {description}
              </p>
            )}
          </div>

          {onAdd && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!canAdd}
              onClick={onAdd}
            >
              <Plus className="size-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{addLabel ?? tx('Tambah Item', 'Add Item')}</span>
            </Button>
          )}
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-4 py-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/30 dark:text-slate-400">
          {emptyMessage ?? tx('Belum ada item.', 'No items yet.')}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item, index) => {
            const canMoveUp = index > 0
            const canMoveDown = index < items.length - 1
            const controls: RepeaterItemControls = {
              index,
              total: items.length,
              canMoveUp,
              canMoveDown,
              canDuplicate: canDuplicateItem,
              canRemove: canRemoveFloor,
              moveUp: () => moveItem(index, index - 1),
              moveDown: () => moveItem(index, index + 1),
              duplicate: () => {
                if (canDuplicateItem && onDuplicate) {
                  onDuplicate(index)
                }
              },
              requestRemove: () => handleRequestRemove(item, index),
            }

            const summary = getItemSummary?.(item, index)

            return (
              <motion.div
                key={item.id}
                layout={!prefersReducedMotion}
                transition={
                  prefersReducedMotion ? { duration: 0 } : INTERACTIVE_SPRING
                }
                data-cms-field={
                  fieldIdPrefix ? `${fieldIdPrefix}.${index}` : undefined
                }
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/50"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
                  <div className="flex min-w-0 flex-[1_1_10rem] items-center gap-2">
                    <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-slate-100 px-1.5 text-xs font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      #{index + 1}
                    </span>
                    {summary && (
                      <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                        {summary}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      disabled={!canMoveUp}
                      onClick={controls.moveUp}
                      aria-label={tx(
                        `Naikkan item ${index + 1}`,
                        `Move item ${index + 1} up`,
                      )}
                    >
                      <ArrowUp className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      disabled={!canMoveDown}
                      onClick={controls.moveDown}
                      aria-label={tx(
                        `Turunkan item ${index + 1}`,
                        `Move item ${index + 1} down`,
                      )}
                    >
                      <ArrowDown className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    </Button>
                    {onDuplicate && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        disabled={!canDuplicateItem}
                        onClick={controls.duplicate}
                        aria-label={tx(
                          `Duplikat item ${index + 1}`,
                          `Duplicate item ${index + 1}`,
                        )}
                        title={tx('Duplikat item', 'Duplicate item')}
                      >
                        <Copy className="size-4" strokeWidth={1.75} aria-hidden="true" />
                      </Button>
                    )}
                    {onRemove && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/60"
                        disabled={!canRemoveFloor}
                        onClick={controls.requestRemove}
                        aria-label={tx(
                          `Hapus item ${index + 1}`,
                          `Remove item ${index + 1}`,
                        )}
                      >
                        <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                </div>

                {renderItem(item, index, controls)}
              </motion.div>
            )
          })}
        </div>
      )}

      <CmsConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        title={deleteConfirmTitle ?? tx('Hapus item ini?', 'Remove this item?')}
        description={tx(
          'Item yang dihapus masih dapat dikembalikan dengan tombol Undo selama sesi belum ditutup.',
          'Removed items can still be restored with Undo during this editing session.',
        )}
        summaryItems={pendingSummary ? [pendingSummary] : undefined}
        confirmLabel={tx('Hapus Item', 'Remove Item')}
        cancelLabel={tx('Batal', 'Cancel')}
        tone="danger"
        onConfirm={() => {
          if (pendingDelete && onRemove) {
            onRemove(pendingDelete.item, pendingDelete.index)
          }
          setPendingDelete(null)
        }}
      />
    </div>
  )
}
