import {
  BarChart3,
  BookOpenText,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  Compass,
  Globe,
  LayoutDashboard,
  LayoutTemplate,
  Mail,
  MessageSquareQuote,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  Target,
  TrendingUp,
  UserCheck,
  UserCog,
  Users,
} from 'lucide-react'
import type { PortalIconKey } from '../../features/dashboard/portal-workspaces'

const ICONS = {
  clinical: Stethoscope,
  growth: TrendingUp,
  studio: Globe,
  overview: LayoutDashboard,
  bookings: CalendarDays,
  mhcu: ClipboardCheck,
  gsc: Compass,
  forms: ClipboardList,
  funnel: Target,
  traffic: BarChart3,
  email: Mail,
  'free-session': Sparkles,
  landing: LayoutTemplate,
  team: Users,
  research: BookOpenText,
  testimonials: MessageSquareQuote,
  'site-settings': SlidersHorizontal,
  system: ShieldCheck,
  profile: UserCheck,
  account: UserCog,
} as const

export function PortalIcon({
  icon,
  className = 'size-4 shrink-0 stroke-[1.75]',
}: {
  icon: PortalIconKey
  className?: string
}) {
  const Icon = ICONS[icon]
  return <Icon className={className} aria-hidden="true" />
}
