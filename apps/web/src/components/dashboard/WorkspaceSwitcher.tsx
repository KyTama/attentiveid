import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronsUpDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { INTERACTIVE_SPRING } from '@/lib/motion'
import type {
  PortalWorkspaceId,
  ResolvedPortalWorkspace,
} from '../../features/dashboard/portal-workspaces'
import { PortalIcon } from './PortalIcon'

interface WorkspaceSwitcherProps {
  workspaces: readonly ResolvedPortalWorkspace[]
  activeWorkspaceId: PortalWorkspaceId
  onSelectWorkspace: (workspace: ResolvedPortalWorkspace) => void
}

/**
 * Bounded workspace switcher for the portal sidebar.
 * Automatically renders as a static badge when the account only has access to one workspace.
 */
export function WorkspaceSwitcher({
  workspaces,
  activeWorkspaceId,
  onSelectWorkspace,
}: WorkspaceSwitcherProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuId = useId()

  const activeWorkspace =
    workspaces.find((ws) => ws.id === activeWorkspaceId) ?? workspaces[0]

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (!activeWorkspace) return null

  const activeLabel = t(activeWorkspace.labelKey, activeWorkspace.defaultLabel)
  const activeDesc = t(activeWorkspace.descriptionKey, activeWorkspace.defaultDescription)

  if (workspaces.length <= 1) {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-navy-800 text-gold-300 shadow-2xs">
          <PortalIcon icon={activeWorkspace.icon} className="size-4 stroke-[2]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold text-slate-900">
            {activeLabel}
          </span>
          <span className="block truncate text-[11px] text-slate-500">
            {activeDesc}
          </span>
        </span>
      </div>
    )
  }

  return (
    <div className="relative" ref={rootRef}>
      <motion.button
        type="button"
        whileTap={{ scale: 0.99 }}
        transition={INTERACTIVE_SPRING}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t('dashboard.switchWorkspace', 'Ganti workspace')}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/80 px-3 py-2.5 text-left hover:border-slate-300 hover:bg-slate-100/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-navy-800 text-gold-300 shadow-2xs">
          <PortalIcon icon={activeWorkspace.icon} className="size-4 stroke-[2]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold text-slate-900">
            {activeLabel}
          </span>
          <span className="block truncate text-[11px] text-slate-500">
            {activeDesc}
          </span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
      </motion.button>

      <AnimatePresence>
        {open ? (
          <motion.div
            id={menuId}
            role="menu"
            aria-label={t('dashboard.workspacesMenu', 'Pilih workspace')}
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={INTERACTIVE_SPRING}
            className="absolute left-0 right-0 top-full z-40 mt-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
          >
            <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {t('dashboard.workspaceLabel', 'Workspace')}
            </p>
            <div className="space-y-0.5">
              {workspaces.map((workspace) => {
                const isSelected = workspace.id === activeWorkspace.id
                const label = t(workspace.labelKey, workspace.defaultLabel)
                const desc = t(workspace.descriptionKey, workspace.defaultDescription)
                return (
                  <button
                    key={workspace.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    onClick={() => {
                      setOpen(false)
                      onSelectWorkspace(workspace)
                    }}
                    className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 ${
                      isSelected
                        ? 'bg-gold-50 text-navy-900'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`grid size-7 shrink-0 place-items-center rounded-lg ${
                        isSelected
                          ? 'bg-navy-800 text-gold-300'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <PortalIcon icon={workspace.icon} className="size-3.5 stroke-[2]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold text-slate-900">
                        {label}
                      </span>
                      <span className="block truncate text-[11px] text-slate-500">
                        {desc}
                      </span>
                    </span>
                    {isSelected ? (
                      <Check className="size-4 shrink-0 text-navy-700" aria-hidden="true" />
                    ) : null}
                  </button>
                )
              })}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
