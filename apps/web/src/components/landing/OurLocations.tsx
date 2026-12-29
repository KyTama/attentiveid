import { BOOKING_URL } from '@attentiveid/shared'
import { motion } from 'framer-motion'
import { Building2, CalendarCheck2, CalendarClock, Car, ExternalLink, MapPin, Navigation, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { clinicBranches, type ClinicBranch } from '@/data/contact'
import { INTERACTIVE_SPRING } from '@/lib/motion'
import {
  isExternalCmsHref,
  isHttpExternalCmsHref,
  sanitizeCmsHref,
  useLandingSection,
} from '@/features/content/landing-content-context'

const REASSURANCE_ICONS = [ShieldCheck, Car, Building2, MapPin] as const
const DEFAULT_BOOKING_URL = BOOKING_URL

interface ResolvedLocationBranch {
  id: string
  status: 'active' | 'opening_soon'
  badge: string
  city: string
  name: string
  description: string
  address: string
  highlights: readonly string[]
  imageSrc?: string
  imageWidth: number
  imageHeight: number
  imageAlt: string
  mapsUrl?: string
  ctaLabel: string
  ctaUrl: string
}

export function OurLocations() {
  const { t } = useTranslation()
  const managed = useLandingSection('ourLocations')

  const eyebrow =
    managed?.section.eyebrow?.[managed.locale] ??
    t('homepage.locations.eyebrow', 'Ruang Konseling & Lokasi Praktik')
  const headline =
    managed?.section.headline[managed.locale] ??
    t('homepage.locations.title', 'Ruang Konseling Nyaman & Privat untukmu')
  const description =
    managed?.section.description[managed.locale] ??
    t('homepage.locations.description', 'Temukan ruang aman untuk sesi tatap muka langsung di Jakarta, BSD, dan Malang, atau jadwalkan sesi daring dari mana saja.')
  const addressLabel =
    managed?.section.addressLabel?.[managed.locale] ??
    t('homepage.locations.addressLabel', 'Alamat Praktik')
  const openMapsLabel =
    managed?.section.openMapsLabel?.[managed.locale] ??
    t('homepage.locations.openMaps', 'Buka di Google Maps')

  const branches: ResolvedLocationBranch[] = managed
    ? [...managed.section.branches]
        .filter((branch) => branch.visible !== false)
        .sort((left, right) => left.position - right.position)
        .map((branch) => {
          const isOpeningSoon = branch.status === 'opening_soon'
          const branchName = branch.name[managed.locale]
          const ref = branch.media?.reference?.trim()
          const imageSrc = ref
            ? (ref.startsWith('/') || ref.startsWith('http') ? ref : `/${ref}`)
            : undefined
          const rawMapsUrl = branch.mapsUrl?.trim()
          const mapsUrl = rawMapsUrl ? sanitizeCmsHref(rawMapsUrl, '#locations') : undefined
          const defaultCtaLabel = isOpeningSoon
            ? t('homepage.locations.consultOnlineNow', 'Konsultasi Online Sekarang')
            : t('homepage.locations.planOfflineSession', 'Jadwalkan Sesi Offline')

          return {
            id: branch.id,
            status: branch.status,
            badge: branch.badge[managed.locale],
            city: branch.city[managed.locale],
            name: branchName,
            description: branch.description[managed.locale],
            address: branch.address[managed.locale],
            highlights: branch.highlights.map((highlight) => highlight[managed.locale]),
            imageSrc,
            imageWidth: branch.media?.width ?? 800,
            imageHeight: branch.media?.height ?? 500,
            imageAlt: branch.media?.alt?.[managed.locale] || branchName,
            mapsUrl,
            ctaLabel: branch.ctaLabel?.[managed.locale] ?? defaultCtaLabel,
            ctaUrl: sanitizeCmsHref(branch.ctaUrl, DEFAULT_BOOKING_URL),
          }
        })
    : clinicBranches.map((branch: ClinicBranch) => {
        const isOpeningSoon = branch.status === 'opening_soon'
        const translationKey = branch.id
        const branchName = t(`homepage.locations.${translationKey}.title`, branch.name)
        const highlights = (t(`homepage.locations.${translationKey}.highlights`, { returnObjects: true }) as string[]) ?? branch.features
        return {
          id: branch.id,
          status: branch.status,
          badge: t(`homepage.locations.${translationKey}.badge`, branch.tag),
          city: t(`homepage.locations.${translationKey}.city`, branch.city),
          name: branchName,
          description: t(`homepage.locations.${translationKey}.description`, ''),
          address: t(`homepage.locations.${translationKey}.address`, branch.address),
          highlights: Array.isArray(highlights) ? highlights : [],
          imageSrc: branch.image || undefined,
          imageWidth: 800,
          imageHeight: 500,
          imageAlt: branchName,
          mapsUrl: branch.mapsUrl ? sanitizeCmsHref(branch.mapsUrl, '#locations') : undefined,
          ctaLabel: isOpeningSoon
            ? t('homepage.locations.consultOnlineNow', 'Konsultasi Online Sekarang')
            : t('homepage.locations.planOfflineSession', 'Jadwalkan Sesi Offline'),
          ctaUrl: DEFAULT_BOOKING_URL,
        }
      })

  const reassuranceItems = managed
    ? [...managed.section.reassurance]
        .sort((left, right) => left.position - right.position)
        .map((item, idx) => ({
          id: item.id,
          title: item.title[managed.locale],
          description: item.description[managed.locale],
          Icon: REASSURANCE_ICONS[idx % REASSURANCE_ICONS.length],
        }))
    : [
        {
          id: 'privacy',
          title: t('homepage.locations.reassurance.privacyTitle', '100% Kerahasiaan & Privasi'),
          description: t('homepage.locations.reassurance.privacyDesc', 'Ruang konseling berstandar kedap suara demi kenyamanan dan rasa aman penuh selama sesi.'),
          Icon: ShieldCheck,
        },
        {
          id: 'access',
          title: t('homepage.locations.reassurance.accessTitle', 'Akses Mudah & Parkir Aman'),
          description: t('homepage.locations.reassurance.accessDesc', 'Lokasi strategis di area yang tenang dengan fasilitas parkir kendaraan yang memadai.'),
          Icon: Car,
        },
        {
          id: 'flexibility',
          title: t('homepage.locations.reassurance.flexTitle', 'Fleksibilitas Tatap Muka & Daring'),
          description: t('homepage.locations.reassurance.flexDesc', 'Bebas memilih atau beralih antara sesi langsung di klinik dan sesi online tanpa ganti psikolog.'),
          Icon: Building2,
        },
      ]

  const ctaButtonClassName =
    'inline-flex w-full items-center justify-center gap-2 rounded-xl bg-secondary px-5 py-3 text-sm font-semibold text-white shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 cursor-pointer'

  return (
    <section className="deferred-section relative overflow-hidden bg-white px-5 py-20 lg:px-8 lg:py-28" id="locations">
      {/* Decorative subtle background accents */}
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-[#fcf8f1] blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -left-24 -bottom-24 size-96 rounded-full bg-[#fcf8f1] blur-3xl" />

      <div className="relative mx-auto max-w-7xl">
        {/* Section Header */}
        <div className="mx-auto max-w-3xl text-center">
          <div aria-hidden="true" className="mb-4 flex items-center justify-center gap-3">
            <span className="h-px w-12 bg-primary/70" />
            <span className="size-2 rotate-45 bg-primary" />
            <span className="h-px w-12 bg-primary/70" />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#946a22]">
            {eyebrow}
          </p>
          <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight text-secondary sm:text-4xl lg:text-5xl">
            {headline}
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed font-[450] text-secondary sm:text-lg">
            {description}
          </p>
        </div>

        {/* Location Cards Grid */}
        <div className="mt-14 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
          {branches.map((branch) => {
            const isOpeningSoon = branch.status === 'opening_soon'
            const mapsIsExternal = Boolean(branch.mapsUrl && isHttpExternalCmsHref(branch.mapsUrl))
            const ctaIsExternal = isExternalCmsHref(branch.ctaUrl)
            const ctaIsHttp = isHttpExternalCmsHref(branch.ctaUrl)

            return (
              <motion.div
                className="group relative flex flex-col justify-between rounded-2xl border border-secondary/15 bg-[#fbf8f2] p-7 transition-shadow hover:shadow-lg sm:p-8"
                key={branch.id}
                transition={INTERACTIVE_SPRING}
                whileHover={{ y: -4 }}
              >
                <div>
                  {/* Branch Architectural Photo */}
                  {branch.imageSrc && (
                    <div className="relative mb-6 aspect-[16/10] overflow-hidden rounded-xl border border-secondary/10 bg-[#e9ece9] shadow-2xs">
                      <img
                        alt={branch.imageAlt}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        decoding="async"
                        height={branch.imageHeight}
                        loading="lazy"
                        src={branch.imageSrc}
                        width={branch.imageWidth}
                      />
                    </div>
                  )}

                  {/* Top Badge & City Header */}
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={
                        isOpeningSoon
                          ? 'inline-flex items-center gap-1.5 rounded-full border border-[#c27d60]/40 bg-[#c27d60]/10 px-3 py-1 text-xs font-semibold text-[#a85a3c]'
                          : 'inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-secondary'
                      }
                    >
                      {isOpeningSoon ? (
                        <CalendarClock aria-hidden="true" className="size-3.5 text-[#c27d60]" />
                      ) : (
                        <span className="size-1.5 rounded-full bg-primary" />
                      )}
                      {branch.badge}
                    </span>
                    <span className="text-xs font-bold uppercase tracking-wider text-[#845c1b]">
                      {branch.city}
                    </span>
                  </div>

                  {/* Branch Title & Description */}
                  <h3 className="mt-5 text-2xl font-bold tracking-tight text-secondary">
                    {branch.name}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed font-[450] text-secondary">
                    {branch.description}
                  </p>

                  {/* Address Section with Google Maps Link directly above */}
                  <div className="mt-6">
                    <div className="flex items-center justify-between pb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-secondary/70">
                        {addressLabel}
                      </span>
                      {branch.mapsUrl && (
                        <a
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-primary/80 transition-colors group/link"
                          href={branch.mapsUrl}
                          rel={mapsIsExternal ? 'noopener noreferrer' : undefined}
                          target={mapsIsExternal ? '_blank' : undefined}
                        >
                          <Navigation aria-hidden="true" className="size-3 text-primary" />
                          <span className="underline underline-offset-2">{openMapsLabel}</span>
                          <ExternalLink aria-hidden="true" className="size-3 opacity-60 transition-transform group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5" />
                        </a>
                      )}
                    </div>

                    {branch.mapsUrl ? (
                      <a
                        className="group/address flex items-start gap-3 rounded-xl border border-secondary/10 bg-white p-4 transition-colors hover:border-primary/40 hover:shadow-xs"
                        href={branch.mapsUrl}
                        rel={mapsIsExternal ? 'noopener noreferrer' : undefined}
                        target={mapsIsExternal ? '_blank' : undefined}
                      >
                        <MapPin aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary transition-transform group-hover/address:scale-110" />
                        <p className="text-xs leading-relaxed font-medium text-secondary group-hover/address:text-secondary/90">
                          {branch.address}
                        </p>
                      </a>
                    ) : (
                      <div className="flex items-start gap-3 rounded-xl border border-secondary/10 bg-white p-4">
                        <MapPin aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
                        <p className="text-xs leading-relaxed font-medium text-secondary">
                          {branch.address}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Feature Pills */}
                  <div className="mt-6 flex flex-wrap gap-2">
                    {branch.highlights.map((feature, idx) => (
                      <span
                        className="rounded-md border border-secondary/10 bg-white/80 px-2.5 py-1 text-[0.72rem] font-semibold text-secondary shadow-2xs"
                        key={`${branch.id}-highlight-${idx}`}
                      >
                        {feature}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Card Action Button */}
                <div className="mt-8 pt-5 border-t border-secondary/10">
                  {ctaIsExternal || branch.ctaUrl.startsWith('#') ? (
                    <motion.a
                      className={ctaButtonClassName}
                      href={branch.ctaUrl}
                      rel={ctaIsHttp ? 'noopener noreferrer' : undefined}
                      target={ctaIsHttp ? '_blank' : undefined}
                      transition={INTERACTIVE_SPRING}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.98 }}
                    >
                      <CalendarCheck2 aria-hidden="true" className="size-4 text-primary" />
                      <span>{branch.ctaLabel}</span>
                    </motion.a>
                  ) : (
                    <motion.div transition={INTERACTIVE_SPRING} whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}>
                      <Link className={ctaButtonClassName} to={branch.ctaUrl}>
                        <CalendarCheck2 aria-hidden="true" className="size-4 text-primary" />
                        <span>{branch.ctaLabel}</span>
                      </Link>
                    </motion.div>
                  )}
                </div>
              </motion.div>
            )
          })}
        </div>

        {/* Clinical Space Reassurance Strip */}
        <div className="mt-16 rounded-2xl border border-secondary/10 bg-[#fcf8f1] p-8 sm:p-10">
          <div className="grid gap-8 sm:grid-cols-3">
            {reassuranceItems.map((item) => {
              const Icon = item.Icon
              return (
                <div className="flex items-start gap-4" key={item.id}>
                  <div className="rounded-xl bg-white p-3 shadow-xs border border-secondary/10 text-primary">
                    <Icon aria-hidden="true" className="size-6" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-secondary">
                      {item.title}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-secondary/70">
                      {item.description}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
