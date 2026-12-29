import { useState, type ReactNode } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  LayoutTemplate,
  Users,
  UserCheck,
  FileText,
  BookOpenText,
  ShieldCheck,
  MessageSquareQuote,
  ClipboardCheck,
  Compass,
  LibraryBig,
  UserCog,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  ClipboardList,
  MailPlus,
  FlaskConical,
  TextCursorInput,
  Network,
  CalendarDays,
  Star,
  Share2,
  BarChart3,
  QrCode,
  HeartHandshake,
  SlidersHorizontal,
  ChevronDown,
  Menu,
  X,
  LogOut,
  Bug,
  History,
  Mail,
  Contact,
  Send,
  MessagesSquare,
  Target,
  KeyRound,
} from 'lucide-react'
import { useAuth } from '../../features/auth/auth-context'
import { IdleSessionGuard } from '../auth/IdleSessionGuard'
import { LanguageSwitcher } from '../common/LanguageSwitcher'
import { useTranslation } from 'react-i18next'
import { canAccessExperimental } from '../../features/experimental/access'
import { canOpenPath } from '@attentiveid/shared'
import { NAV_KEYWORDS, type NavSearchItem } from '../../features/dashboard/nav-search'
import { NavSearch } from './NavSearch'
import { useApplyAdminTheme, useThemeChoice } from '../../features/dashboard/admin-theme'
import '../../features/dashboard/admin-dark.css'

type NavLeaf = { to: string; label: string; icon: ReactNode; end?: boolean; show: boolean }
type NavGroup = { id: string; label: string; icon: ReactNode; show: boolean; children: NavEntry[] }
type NavEntry = NavLeaf | NavGroup

const isGroup = (entry: NavEntry): entry is NavGroup => 'children' in entry

export function DashboardLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const location = useLocation()
  const [isMobileOpen, setIsMobileOpen] = useState(false)
  // Desktop: the side menu can be hidden to give wide pages (like the MHCU list) the full width. Remembered in this browser.
  const [menuHidden, setMenuHidden] = useState(() => {
    try {
      return localStorage.getItem('attentive-admin-menu-hidden') === '1'
    } catch {
      return false
    }
  })
  const toggleMenu = () =>
    setMenuHidden((hidden) => {
      try {
        localStorage.setItem('attentive-admin-menu-hidden', hidden ? '0' : '1')
      } catch {
        /* storage blocked: the choice lasts until the page closes */
      }
      return !hidden
    })
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({})

  const isDark = useApplyAdminTheme()
  const [, setTheme] = useThemeChoice()
  const isAdmin = user?.role === 'admin' || user?.role === 'superadmin'
  const showExperimental = isAdmin && canAccessExperimental(user?.email)

  const allEntries: NavEntry[] = [
    {
      to: '/dashboard',
      end: true,
      label: t('dashboard.navOverview', 'Overview'),
      icon: <LayoutDashboard className="size-5 shrink-0 stroke-[1.75]" aria-hidden="true" />,
      show: true,
    },
    {
      id: 'forms',
      label: t('dashboard.groupForms', 'Formulir'),
      icon: <ClipboardList className="size-5 shrink-0 stroke-[1.75]" aria-hidden="true" />,
      show: true,
      children: [
        {
          to: '/dashboard/forms',
          label: t('dashboard.navFormsAll', 'Semua Aktivitas Formulir'),
          icon: <ClipboardList className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: true, end: true,
        },
        {
          id: 'form-mhcu',
          label: t('dashboard.navFormMhcu', 'MHCU'),
          icon: <ClipboardCheck className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: true,
          children: [
            {
          to: '/dashboard/assessments/mhcu',
          label: t('dashboard.navMhcuDashboard', 'Dasbor MHCU'),
          icon: <ClipboardCheck className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: true, end: true,
        },
        {
          to: '/dashboard/assessments/mhcu/invites',
          label: t('dashboard.navMhcuInvites', 'Undangan MHCU'),
          icon: <MailPlus className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/mhcu-laporan',
          label: t('dashboard.navMhcuReport', 'Laporan MHCU'),
          icon: <FileText className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: true,
        },
        {
          to: '/dashboard/assessments/mhcu/settings',
          label: t('dashboard.navMhcuSettings', 'Pengaturan MHCU'),
          icon: <SlidersHorizontal className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
          ],
        },
        {
          id: 'form-gsc',
          label: t('dashboard.navFormGsc', 'Goal System Compass'),
          icon: <Compass className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: true,
          children: [
            {
          to: '/dashboard/assessments/gsc',
          label: t('dashboard.navGscResults', 'Hasil GSC'),
          icon: <ClipboardList className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: true, end: true,
        },
          ],
        },
        {
          id: 'form-free',
          label: t('dashboard.navFormFree', 'Sesi Gratis'),
          icon: <CalendarDays className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: showExperimental,
          children: [
            {
          to: '/dashboard/free-session',
          label: t('dashboard.navFreeSessionLeads', 'Pendaftar Sesi Gratis'),
          icon: <ClipboardList className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: true,
        },
          ],
        },
      ],
    },
    {
      id: 'email',
      label: t('dashboard.groupEmail', 'Email'),
      icon: <Mail className="size-5 shrink-0 stroke-[1.75]" aria-hidden="true" />,
      show: isAdmin,
      children: [
        {
          to: '/dashboard/email/chats',
          label: t('dashboard.navEmailChats', 'Percakapan'),
          icon: <MessagesSquare className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/email/contacts',
          label: t('dashboard.navEmailContacts', 'Kontak'),
          icon: <Contact className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/email/send',
          label: t('dashboard.navEmailSend', 'Kirim massal'),
          icon: <Send className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
      ],
    },
    {
      id: 'content',
      label: t('dashboard.groupContent', 'Konten Website'),
      icon: <LayoutTemplate className="size-5 shrink-0 stroke-[1.75]" aria-hidden="true" />,
      show: isAdmin,
      children: [
        {
          to: '/dashboard/landing',
          label: t('dashboard.navLanding', 'Landing Content'),
          icon: <LayoutTemplate className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/testimonials',
          label: t('dashboard.navTestimonials', 'Testimoni Klien'),
          icon: <MessageSquareQuote className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/featured-products',
          label: t('dashboard.navFeaturedProducts', 'Produk Featured'),
          icon: <Star className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/share-previews',
          label: t('dashboard.navSharePreviews', 'Thumbnail Link'),
          icon: <Share2 className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/site-settings',
          label: t('dashboard.navSiteSettings', 'Pengaturan Situs'),
          icon: <SlidersHorizontal className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
      ],
    },
    {
      id: 'team',
      label: t('dashboard.groupTeam', 'Tim & Psikolog'),
      icon: <Users className="size-5 shrink-0 stroke-[1.75]" aria-hidden="true" />,
      show: true,
      children: [
        {
          to: '/dashboard/psychologists',
          label: t('dashboard.navPsychologists', 'Psychologists'),
          icon: <Users className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/team',
          label: t('dashboard.navTeam', 'Tim di Website'),
          icon: <Users className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/profile',
          label: t('dashboard.navProfile', 'Profil Saya'),
          icon: <UserCheck className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: true,
        },
      ],
    },
    {
      id: 'research',
      label: t('dashboard.groupResearch', 'Riset & Publikasi'),
      icon: <BookOpenText className="size-5 shrink-0 stroke-[1.75]" aria-hidden="true" />,
      show: true,
      children: [
        {
          to: '/dashboard/articles',
          label: t('dashboard.navArticles', 'Articles Management'),
          icon: <FileText className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: true,
        },
        {
          to: '/dashboard/sci-brief',
          label: t('dashboard.navSciBrief', 'Sci-Brief'),
          icon: <BookOpenText className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/measures',
          label: t('dashboard.navMeasures', 'Permintaan Alat Ukur'),
          icon: <FileText className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/publications',
          label: t('dashboard.navPublications', 'Publikasi Ilmiah'),
          icon: <BookOpenText className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/laboratory',
          label: t('dashboard.navLab', 'Laboratorium'),
          icon: <FlaskConical className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
      ],
    },
    {
      id: 'operations',
      label: t('dashboard.groupOperations', 'Operasional'),
      icon: <CalendarDays className="size-5 shrink-0 stroke-[1.75]" aria-hidden="true" />,
      show: isAdmin,
      children: [
        {
          to: '/dashboard/bookings',
          label: t('dashboard.navBookings', 'Reservasi & Booking'),
          icon: <CalendarDays className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/prayers',
          label: t('dashboard.navPrayers', 'Doa Pengunjung'),
          icon: <HeartHandshake className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/test-tracking',
          label: t('dashboard.navTestTracking', 'Pelacak Iklan'),
          icon: <Target className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/traffic',
          label: t('dashboard.navTraffic', 'Traffic Monitor'),
          icon: <BarChart3 className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
      ],
    },
    {
      id: 'tools',
      label: t('dashboard.groupTools', 'Alat Bantu'),
      icon: <QrCode className="size-5 shrink-0 stroke-[1.75]" aria-hidden="true" />,
      show: true,
      children: [
        {
          to: '/dashboard/qr-generator',
          label: t('dashboard.navQrGenerator', 'QR Generator'),
          icon: <QrCode className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: true,
        },
      ],
    },
    {
      id: 'wiki',
      label: t('dashboard.groupWiki', 'Wiki & Panduan'),
      icon: <LibraryBig className="size-5 shrink-0 stroke-[1.75]" aria-hidden="true" />,
      show: true,
      children: [
        {
          to: '/dashboard/wiki/mhcu',
          label: t('dashboard.navWikiMhcu', 'Wiki MHCU'),
          icon: <BookOpenText className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: true,
        },
      ],
    },
    {
      id: 'settings',
      label: t('dashboard.groupSettings', 'Pengaturan'),
      icon: <ShieldCheck className="size-5 shrink-0 stroke-[1.75]" aria-hidden="true" />,
      show: true,
      children: [
        {
          to: '/dashboard/account',
          label: t('dashboard.navAccount', 'Pengaturan Akun'),
          icon: <UserCog className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: true,
        },
        {
          to: '/dashboard/reports',
          label: t('dashboard.navReports', 'Laporan Bug & Saran'),
          icon: <Bug className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/updates',
          label: t('dashboard.navUpdates', 'Riwayat Update'),
          icon: <History className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/users',
          label: t('dashboard.navUsers', 'Manajemen Staff'),
          icon: <ShieldCheck className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: isAdmin,
        },
        {
          to: '/dashboard/roles',
          label: t('dashboard.navRoles', 'Peran & Akses'),
          icon: <KeyRound className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: user?.role === 'superadmin',
        },
      ],
    },
    {
      id: 'experimental',
      label: t('dashboard.navExperimental', 'Experimental'),
      icon: <FlaskConical className="size-5 shrink-0 stroke-[1.75]" aria-hidden="true" />,
      show: showExperimental,
      children: [
        {
          to: '/dashboard/experimental/forms',
          label: t('dashboard.navForms', 'Forms'),
          icon: <TextCursorInput className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: true,
        },
        {
          to: '/dashboard/experimental/system-map',
          label: t('dashboard.navSystemMap', 'System Map'),
          icon: <Network className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />,
          show: true,
        },
      ],
    },
  ]

  // A custom account sees exactly the pages its boxes allow, and a group only while it still has one of them.
  const forCustom = (entries: NavEntry[]): NavEntry[] =>
    entries.map((entry): NavEntry => {
      if (!isGroup(entry)) return { ...entry, show: canOpenPath(user?.permissions, entry.to) }
      const children = forCustom(entry.children).filter((child) => child.show)
      return { ...entry, children, show: children.length > 0 }
    })
  const navEntries = (user?.role === 'custom' ? forCustom(allEntries) : allEntries).filter((entry) => entry.show)

  const linkClass = (isActive: boolean, nested: boolean) =>
    `flex items-center gap-3 rounded-xl text-sm font-medium transition-all ${nested ? 'px-3 py-2' : 'px-3 py-2.5'} ${
      isActive
        ? 'bg-gold-50 text-navy-800 font-semibold shadow-xs'
        : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
    }`

  const hasActiveDescendant = (group: NavGroup): boolean =>
    group.children.some((child) =>
      isGroup(child) ? hasActiveDescendant(child) : location.pathname.startsWith(child.to),
    )

  const renderEntry = (entry: NavEntry, depth: number, onNavigate?: () => void): ReactNode => {
    const nested = depth > 0

    if (!isGroup(entry)) {
      return (
        <NavLink
          key={entry.to}
          to={entry.to}
          end={entry.end}
          onClick={onNavigate}
          className={({ isActive }) => linkClass(isActive, nested)}
        >
          {entry.icon}
          <span>{entry.label}</span>
        </NavLink>
      )
    }

    const children = entry.children.filter((child) => child.show)
    const hasActiveChild = hasActiveDescendant(entry)
    const isOpen = expandedGroups[entry.id] ?? hasActiveChild
    const panelId = `nav-group-${entry.id}`

    return (
      <div key={entry.id}>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => setExpandedGroups((current) => ({ ...current, [entry.id]: !isOpen }))}
          className={`w-full ${linkClass(false, nested)} ${hasActiveChild && !isOpen ? 'text-navy-800' : ''}`}
        >
          {entry.icon}
          <span className="flex-1 text-left">{entry.label}</span>
          <ChevronDown
            className={`size-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
        {isOpen ? (
          <div id={panelId} className="mt-1 ml-4 space-y-1 border-l border-slate-200 pl-2">
            {children.map((child) => renderEntry(child, depth + 1, onNavigate))}
          </div>
        ) : null}
      </div>
    )
  }

  // Every visible menu page, with the group(s) it sits under, for the search box.
  const flattenNav = (entries: NavEntry[], trail: string[] = []): NavSearchItem[] =>
    entries
      .filter((entry) => entry.show)
      .flatMap((entry) =>
        isGroup(entry)
          ? flattenNav(entry.children, [...trail, entry.label])
          : [{ to: entry.to, label: entry.label, trail, keywords: NAV_KEYWORDS[entry.to] ?? '' }],
      )
  const searchItems = flattenNav(navEntries)

  const renderNav = (onNavigate?: () => void) => navEntries.map((entry) => renderEntry(entry, 0, onNavigate))

  const handleLogout = async () => {
    await logout()
    navigate('/portal-gate')
  }

  return (
    <div className="admin-shell min-h-screen bg-[#FDFBF7] flex accent-navy-700">
      {/* Sidebar Desktop */}
      <aside className={`${menuHidden ? 'hidden' : 'hidden md:flex'} flex-col w-64 bg-white border-r border-slate-200/80 shrink-0`}>
        <div className="p-5 border-b border-slate-200/80 flex items-center justify-between">
          <Link to="/dashboard" className="flex flex-col gap-1 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-gold-500" aria-label="Attentive.id Internal Portal">
            <img alt="Attentive.id" className="h-auto w-36" height="144" src="/images/figma/attentive-logo.webp" width="528" />
            <span className="text-[10px] font-semibold text-navy-700/70 uppercase tracking-wider">Internal Portal</span>
          </Link>
        </div>

        <div className="border-b border-slate-200/80 p-3">
          <NavSearch enableShortcut items={searchItems} onSelect={(to) => navigate(to)} />
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {renderNav()}
        </nav>

        <div className="p-3 border-t border-slate-200/80">
          <Link
            to="/"
            target="_blank"
            className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-navy-700 hover:bg-gold-50/50 rounded-lg transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
            <span>{t('dashboard.viewPublicSite', 'View Public Website')}</span>
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar Header */}
        <header className="h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsMobileOpen(!isMobileOpen)}
              className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Toggle menu"
            >
              <Menu className="size-5 stroke-[1.75]" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={toggleMenu}
              aria-pressed={menuHidden}
              aria-label={menuHidden ? t('dashboard.menuShow', 'Tampilkan menu samping') : t('dashboard.menuHide', 'Sembunyikan menu samping')}
              title={menuHidden ? t('dashboard.menuShow', 'Tampilkan menu samping') : t('dashboard.menuHide', 'Sembunyikan menu samping')}
              className="hidden md:inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
            >
              {menuHidden ? <PanelLeftOpen className="size-5 stroke-[1.75]" aria-hidden="true" /> : <PanelLeftClose className="size-5 stroke-[1.75]" aria-hidden="true" />}
            </button>
            <h2 className="text-base font-semibold text-slate-900 truncate">
              {user?.name || 'Dashboard'}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              aria-pressed={isDark}
              aria-label={isDark ? t('dashboard.themeToLight', 'Ganti ke tema terang') : t('dashboard.themeToDark', 'Ganti ke tema gelap')}
              title={isDark ? t('dashboard.themeToLight', 'Ganti ke tema terang') : t('dashboard.themeToDark', 'Ganti ke tema gelap')}
              className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border border-slate-300 text-slate-700 transition-colors hover:bg-slate-100"
            >
              {isDark ? <Sun className="size-4 stroke-[1.75]" aria-hidden="true" /> : <Moon className="size-4 stroke-[1.75]" aria-hidden="true" />}
            </button>
            <span className="admin-lang">
              <LanguageSwitcher />
            </span>

            <div className="h-6 w-px bg-slate-200 hidden sm:block" />

            <div className="flex items-center gap-2">
              <span className="hidden sm:inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-gold-50 text-navy-800 border border-gold-200/60 capitalize">
                {user?.role}
              </span>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 rounded-lg border border-slate-300 transition-colors"
              >
                <LogOut className="size-3.5 stroke-[1.75]" aria-hidden="true" />
                <span>{t('auth.logout', 'Sign Out')}</span>
              </motion.button>
            </div>
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        <AnimatePresence>
          {isMobileOpen && (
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
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                className="w-64 max-w-full h-dvh overflow-y-auto overscroll-contain bg-white p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4 shadow-xl border-r border-slate-200"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                  <span className="flex flex-col gap-1">
                    <img alt="Attentive.id" className="h-auto w-32" height="144" src="/images/figma/attentive-logo.webp" width="528" />
                    <span className="text-[10px] font-semibold text-navy-700/70 uppercase tracking-wider">Internal Portal</span>
                  </span>
                  <button
                    onClick={() => setIsMobileOpen(false)}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                    aria-label="Close menu"
                  >
                    <X className="size-5 stroke-[1.75]" aria-hidden="true" />
                  </button>
                </div>

                <div className="mb-3">
                  <NavSearch
                    items={searchItems}
                    onSelect={(to) => {
                      setIsMobileOpen(false)
                      navigate(to)
                    }}
                  />
                </div>

                <nav className="space-y-1">
                  {renderNav(() => setIsMobileOpen(false))}
                </nav>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Dynamic Route Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          <Outlet />
          <IdleSessionGuard />
        </main>
      </div>
    </div>
  )
}
