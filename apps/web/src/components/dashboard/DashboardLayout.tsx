import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ExternalLink,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  X,
} from 'lucide-react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { INTERACTIVE_SPRING } from '@/lib/motion'
import { useAuth } from '../../features/auth/auth-context'
import { IdleSessionGuard } from '../auth/IdleSessionGuard'
import { LanguageSwitcher } from '../common/LanguageSwitcher'
import { NavSearch } from './NavSearch'
import { PortalHubTabs } from './PortalHubTabs'
import { PortalIcon } from './PortalIcon'
import { UserAccountMenu } from './UserAccountMenu'
import { WorkspaceSwitcher } from './WorkspaceSwitcher'
import {
  buildPortalSearchItems,
  canSeePortalTab,
  matchPortalRoute,
  resolveHub,
  resolveWorkspaces,
  SYSTEM_HUB,
  USER_MENU_TABS,
  type PortalWorkspaceId,
  type ResolvedPortalHub,
  type ResolvedPortalWorkspace,
} from '../../features/dashboard/portal-workspaces'
import { useApplyAdminTheme, useThemeChoice } from '../../features/dashboard/admin-theme'
import '../../features/dashboard/admin-dark.css'

const WORKSPACE_STORAGE_KEY = 'attentive-admin-workspace'
const MENU_HIDDEN_STORAGE_KEY = 'attentive-admin-menu-hidden'

function readStoredWorkspace(): PortalWorkspaceId | null {
  try {
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY)
    if (raw === 'clinical' || raw === 'growth' || raw === 'studio') return raw
    return null
  } catch {
    return null
  }
}

export function DashboardLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const location = useLocation()

  const [isMobileOpen, setIsMobileOpen] = useState(false)
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<PortalWorkspaceId | null>(readStoredWorkspace)

  // Desktop: side menu can be hidden to give wide pages full width. Remembered in this browser.
  const [menuHidden, setMenuHidden] = useState(() => {
    try {
      return localStorage.getItem(MENU_HIDDEN_STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })

  // On /dashboard/landing (which has its own section rail + live preview), auto-collapse the portal sidebar
  // unless the operator explicitly expands it during that visit.
  const isLandingCmsRoute = location.pathname === '/dashboard/landing' || location.pathname.startsWith('/dashboard/landing/')
  const [landingExpandedPath, setLandingExpandedPath] = useState<string | null>(null)
  const isDesktopMenuHidden = isLandingCmsRoute
    ? landingExpandedPath !== location.pathname
    : menuHidden

  const toggleDesktopMenu = () => {
    if (isLandingCmsRoute) {
      setLandingExpandedPath((current) => (current === location.pathname ? null : location.pathname))
      return
    }
    setMenuHidden((hidden) => {
      const next = !hidden
      try {
        localStorage.setItem(MENU_HIDDEN_STORAGE_KEY, next ? '1' : '0')
      } catch {
        /* storage blocked: the choice lasts until the page closes */
      }
      return next
    })
  }

  const isDark = useApplyAdminTheme()
  const [, setTheme] = useThemeChoice()

  const workspaces = useMemo(() => resolveWorkspaces(user), [user])
  const systemHub = useMemo(() => resolveHub(user, SYSTEM_HUB), [user])
  const userTabs = useMemo(
    () => USER_MENU_TABS.filter((tab) => canSeePortalTab(user, tab)),
    [user],
  )

  const routeMatch = useMemo(
    () => matchPortalRoute(location.pathname, workspaces, systemHub, userTabs),
    [location.pathname, workspaces, systemHub, userTabs],
  )

  const activeWorkspaceId: PortalWorkspaceId =
    routeMatch.workspaceId ??
    (selectedWorkspaceId && workspaces.some((ws) => ws.id === selectedWorkspaceId)
      ? selectedWorkspaceId
      : workspaces[0]?.id ?? 'clinical')

  const activeWorkspace =
    workspaces.find((ws) => ws.id === activeWorkspaceId) ?? workspaces[0] ?? null

  const searchItems = useMemo(
    () =>
      buildPortalSearchItems(workspaces, systemHub, userTabs, (key, fallback) =>
        t(key, fallback),
      ),
    [workspaces, systemHub, userTabs, t],
  )

  const handleSelectWorkspace = (workspace: ResolvedPortalWorkspace, closeMobile = false) => {
    setSelectedWorkspaceId(workspace.id)
    try {
      localStorage.setItem(WORKSPACE_STORAGE_KEY, workspace.id)
    } catch {
      /* ignore storage errors */
    }
    if (closeMobile) setIsMobileOpen(false)
    const firstDestination = workspace.hubs[0]?.to
    if (firstDestination && location.pathname !== firstDestination) {
      navigate(firstDestination)
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/portal-gate')
  }

  const renderHubLink = (hub: ResolvedPortalHub, isActive: boolean, onNavigate?: () => void) => (
    <Link
      key={hub.id}
      to={hub.to}
      aria-current={isActive ? 'page' : undefined}
      onClick={onNavigate}
      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-gold-500 ${
        isActive
          ? 'bg-gold-50 font-semibold text-navy-800 shadow-xs'
          : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
      }`}
    >
      <PortalIcon icon={hub.icon} className="size-[18px] shrink-0 stroke-[1.75]" />
      <span className="truncate">{t(hub.labelKey, hub.defaultLabel)}</span>
    </Link>
  )

  // Context breadcrumb shown in the topbar so operators stay oriented even when the sidebar is collapsed.
  const topbarWorkspaceLabel = routeMatch.isSystemRoute && systemHub
    ? t(systemHub.labelKey, systemHub.defaultLabel)
    : routeMatch.isUserMenuRoute && routeMatch.activeTab
      ? t(routeMatch.activeTab.labelKey, routeMatch.activeTab.defaultLabel)
      : activeWorkspace
        ? t(activeWorkspace.labelKey, activeWorkspace.defaultLabel)
        : 'Dashboard'

  const topbarHubLabel =
    !routeMatch.isSystemRoute && !routeMatch.isUserMenuRoute && routeMatch.hub
      ? t(routeMatch.hub.labelKey, routeMatch.hub.defaultLabel)
      : null

  return (
    <div className="admin-shell flex min-h-screen bg-[#FDFBF7] accent-navy-700">
      {/* Sidebar Desktop */}
      <aside
        className={`${
          isDesktopMenuHidden ? 'hidden' : 'hidden md:flex'
        } w-64 shrink-0 flex-col border-r border-slate-200/80 bg-white`}
      >
        <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3.5">
          <Link
            to="/dashboard"
            className="flex flex-col gap-0.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-gold-500"
            aria-label="Attentive.id Internal Portal"
          >
            <img
              alt="Attentive.id"
              className="h-auto w-32"
              height="144"
              src="/images/figma/attentive-logo.webp"
              width="528"
            />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-navy-700/70">
              Internal Portal
            </span>
          </Link>
        </div>

        <div className="space-y-2.5 border-b border-slate-200/80 p-3">
          {workspaces.length > 0 ? (
            <WorkspaceSwitcher
              workspaces={workspaces}
              activeWorkspaceId={activeWorkspaceId}
              onSelectWorkspace={(workspace) => handleSelectWorkspace(workspace)}
            />
          ) : null}
          <NavSearch enableShortcut items={searchItems} onSelect={(to) => navigate(to)} />
        </div>

        <nav
          aria-label={activeWorkspace ? t(activeWorkspace.labelKey, activeWorkspace.defaultLabel) : 'Dashboard'}
          className="flex-1 space-y-1 overflow-y-auto p-3"
        >
          {activeWorkspace
            ? activeWorkspace.hubs.map((hub) =>
                renderHubLink(
                  hub,
                  !routeMatch.isSystemRoute && !routeMatch.isUserMenuRoute && routeMatch.hub?.id === hub.id,
                ),
              )
            : null}
        </nav>

        <div className="space-y-1 border-t border-slate-200/80 p-3">
          {systemHub ? (
            <Link
              to={systemHub.to}
              aria-current={routeMatch.isSystemRoute ? 'page' : undefined}
              className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-gold-500 ${
                routeMatch.isSystemRoute
                  ? 'bg-gold-50 font-semibold text-navy-800'
                  : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
              }`}
            >
              <PortalIcon icon="system" className="size-4 shrink-0 stroke-[1.75]" />
              <span className="truncate">{t(systemHub.labelKey, systemHub.defaultLabel)}</span>
            </Link>
          ) : null}
          <Link
            to="/"
            target="_blank"
            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-500 hover:bg-gold-50/50 hover:text-navy-700"
          >
            <ExternalLink className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />
            <span>{t('dashboard.viewPublicSite', 'View Public Website')}</span>
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsMobileOpen(!isMobileOpen)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
              aria-label="Toggle menu"
            >
              <Menu className="size-5 stroke-[1.75]" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={toggleDesktopMenu}
              aria-pressed={isDesktopMenuHidden}
              aria-label={
                isDesktopMenuHidden
                  ? t('dashboard.menuShow', 'Tampilkan menu samping')
                  : t('dashboard.menuHide', 'Sembunyikan menu samping')
              }
              title={
                isDesktopMenuHidden
                  ? t('dashboard.menuShow', 'Tampilkan menu samping')
                  : t('dashboard.menuHide', 'Sembunyikan menu samping')
              }
              className="hidden size-9 cursor-pointer items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 md:inline-flex"
            >
              {isDesktopMenuHidden ? (
                <PanelLeftOpen className="size-5 stroke-[1.75]" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="size-5 stroke-[1.75]" aria-hidden="true" />
              )}
            </button>
            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              <span className="truncate font-semibold text-slate-900">
                {topbarWorkspaceLabel}
              </span>
              {topbarHubLabel ? (
                <>
                  <span className="text-slate-300" aria-hidden="true">/</span>
                  <span className="truncate text-slate-600">{topbarHubLabel}</span>
                </>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              aria-pressed={isDark}
              aria-label={
                isDark
                  ? t('dashboard.themeToLight', 'Ganti ke tema terang')
                  : t('dashboard.themeToDark', 'Ganti ke tema gelap')
              }
              title={
                isDark
                  ? t('dashboard.themeToLight', 'Ganti ke tema terang')
                  : t('dashboard.themeToDark', 'Ganti ke tema gelap')
              }
              className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 text-slate-700 hover:bg-slate-100"
            >
              {isDark ? (
                <Sun className="size-4 stroke-[1.75]" aria-hidden="true" />
              ) : (
                <Moon className="size-4 stroke-[1.75]" aria-hidden="true" />
              )}
            </button>
            <span className="admin-lang">
              <LanguageSwitcher />
            </span>

            <div className="hidden h-6 w-px bg-slate-200 sm:block" />

            <UserAccountMenu
              user={user}
              userTabs={userTabs}
              currentPath={location.pathname}
              onLogout={() => void handleLogout()}
            />
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        <AnimatePresence>
          {isMobileOpen ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-xs md:hidden"
              onClick={() => setIsMobileOpen(false)}
            >
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={INTERACTIVE_SPRING}
                className="flex w-72 max-w-[85vw] flex-col h-dvh overflow-y-auto overscroll-contain border-r border-slate-200 bg-white p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-slate-200 pb-3.5">
                  <span className="flex flex-col gap-0.5">
                    <img
                      alt="Attentive.id"
                      className="h-auto w-32"
                      height="144"
                      src="/images/figma/attentive-logo.webp"
                      width="528"
                    />
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-navy-700/70">
                      Internal Portal
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsMobileOpen(false)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                    aria-label="Close menu"
                  >
                    <X className="size-5 stroke-[1.75]" aria-hidden="true" />
                  </button>
                </div>

                <div className="mt-3 space-y-2.5">
                  {workspaces.length > 0 ? (
                    <WorkspaceSwitcher
                      workspaces={workspaces}
                      activeWorkspaceId={activeWorkspaceId}
                      onSelectWorkspace={(workspace) => handleSelectWorkspace(workspace, true)}
                    />
                  ) : null}
                  <NavSearch
                    items={searchItems}
                    onSelect={(to) => {
                      setIsMobileOpen(false)
                      navigate(to)
                    }}
                  />
                </div>

                <nav className="mt-3 flex-1 space-y-1">
                  {activeWorkspace
                    ? activeWorkspace.hubs.map((hub) =>
                        renderHubLink(
                          hub,
                          !routeMatch.isSystemRoute && !routeMatch.isUserMenuRoute && routeMatch.hub?.id === hub.id,
                          () => setIsMobileOpen(false),
                        ),
                      )
                    : null}
                </nav>

                <div className="mt-4 space-y-1 border-t border-slate-200 pt-3">
                  {systemHub ? (
                    <Link
                      to={systemHub.to}
                      onClick={() => setIsMobileOpen(false)}
                      className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium ${
                        routeMatch.isSystemRoute
                          ? 'bg-gold-50 font-semibold text-navy-800'
                          : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
                      }`}
                    >
                      <PortalIcon icon="system" className="size-4 shrink-0 stroke-[1.75]" />
                      <span>{t(systemHub.labelKey, systemHub.defaultLabel)}</span>
                    </Link>
                  ) : null}
                  <Link
                    to="/"
                    target="_blank"
                    onClick={() => setIsMobileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-500 hover:bg-gold-50/50 hover:text-navy-700"
                  >
                    <ExternalLink className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />
                    <span>{t('dashboard.viewPublicSite', 'View Public Website')}</span>
                  </Link>
                </div>
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Dynamic Route Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          {routeMatch.hub ? (
            <PortalHubTabs hub={routeMatch.hub} activeTab={routeMatch.activeTab} />
          ) : null}
          <Outlet />
          <IdleSessionGuard />
        </main>
      </div>
    </div>
  )
}
