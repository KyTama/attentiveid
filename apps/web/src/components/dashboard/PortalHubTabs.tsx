import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { INTERACTIVE_SPRING } from '@/lib/motion'
import type {
  PortalTabDef,
  ResolvedPortalHub,
} from '../../features/dashboard/portal-workspaces'

interface PortalHubTabsProps {
  hub: ResolvedPortalHub
  activeTab: PortalTabDef | null
}

/**
 * Route-synced in-page tab strip for multi-page operational hubs (MHCU, Email, Research, Site Settings, System).
 * Automatically hides when only 1 tab is visible for the current user's permissions.
 */
export function PortalHubTabs({ hub, activeTab }: PortalHubTabsProps) {
  const { t } = useTranslation()

  if (hub.tabs.length <= 1) return null

  const hubLabel = t(hub.labelKey, hub.defaultLabel)

  return (
    <nav
      aria-label={hubLabel}
      className="mb-5 border-b border-slate-200/90"
      data-portal-hub-tabs={hub.id}
    >
      <div className="-mb-px flex items-center gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {hub.tabs.map((tab) => {
          const isActive = activeTab?.id === tab.id
          const label = t(tab.labelKey, tab.defaultLabel)
          return (
            <Link
              key={tab.id}
              to={tab.to}
              aria-current={isActive ? 'page' : undefined}
              className={`relative shrink-0 whitespace-nowrap rounded-t-lg px-3.5 py-2.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-gold-500 ${
                isActive
                  ? 'font-semibold text-navy-800'
                  : 'text-slate-500 hover:bg-slate-100/60 hover:text-slate-900'
              }`}
            >
              <span>{label}</span>
              {isActive ? (
                <motion.span
                  layoutId={`portal-hub-tab-indicator-${hub.id}`}
                  transition={INTERACTIVE_SPRING}
                  className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-navy-800"
                />
              ) : null}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
