import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, LogOut } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { UserDto } from '@attentiveid/shared'
import { INTERACTIVE_SPRING } from '@/lib/motion'
import type { PortalTabDef } from '../../features/dashboard/portal-workspaces'
import { PortalIcon } from './PortalIcon'

interface UserAccountMenuProps {
  user: UserDto | null
  userTabs: readonly PortalTabDef[]
  currentPath: string
  onLogout: () => void
}

function getInitials(name: string | undefined): string {
  if (!name) return 'A'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'A'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

/**
 * Top-right user account popover consolidating personal routes (My Profile, Account Settings) and Sign Out,
 * keeping personal account items out of the primary workspace sidebar.
 */
export function UserAccountMenu({
  user,
  userTabs,
  currentPath,
  onLogout,
}: UserAccountMenuProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuId = useId()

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

  const initials = getInitials(user?.name)

  return (
    <div className="relative" ref={rootRef}>
      <motion.button
        type="button"
        whileTap={{ scale: 0.98 }}
        transition={INTERACTIVE_SPRING}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t('dashboard.userMenu', 'Menu akun')}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-2.5 py-1.5 text-left hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500"
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-gold-50 text-xs font-bold text-navy-800 border border-gold-200/70">
          {initials}
        </span>
        <span className="hidden sm:block min-w-0 max-w-36">
          <span className="block truncate text-xs font-semibold text-slate-900 leading-tight">
            {user?.name || 'Dashboard'}
          </span>
          <span className="block truncate text-[10px] font-medium capitalize text-slate-500 leading-tight">
            {user?.role}
          </span>
        </span>
        <ChevronDown className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
      </motion.button>

      <AnimatePresence>
        {open ? (
          <motion.div
            id={menuId}
            role="menu"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={INTERACTIVE_SPRING}
            className="absolute right-0 top-full z-40 mt-1.5 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
          >
            <div className="border-b border-slate-100 px-2.5 py-2 mb-1">
              <p className="truncate text-xs font-semibold text-slate-900">{user?.name || 'Staff'}</p>
              <p className="truncate text-[11px] text-slate-500">{user?.email}</p>
            </div>

            {userTabs.map((tab) => {
              const isActive = currentPath === tab.to || currentPath.startsWith(`${tab.to}/`)
              const icon = tab.id === 'profile' ? 'profile' : 'account'
              return (
                <Link
                  key={tab.id}
                  to={tab.to}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-gold-500 ${
                    isActive
                      ? 'bg-gold-50 font-semibold text-navy-800'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <PortalIcon icon={icon} className="size-4 shrink-0 stroke-[1.75]" />
                  <span>{t(tab.labelKey, tab.defaultLabel)}</span>
                </Link>
              )
            })}

            <div className="my-1 border-t border-slate-100" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                onLogout()
              }}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <LogOut className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />
              <span>{t('auth.logout', 'Sign Out')}</span>
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
