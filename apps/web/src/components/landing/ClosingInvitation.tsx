import { BOOKING_URL, getMediaFallback, resolveCmsMediaUrl } from '@attentiveid/shared'
import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { createWhatsAppLink, defaultContactMessage } from '@/data/contact'
import { INTERACTIVE_SPRING } from '@/lib/motion'
import {
  isExternalCmsHref,
  isHttpExternalCmsHref,
  sanitizeCmsHref,
  useLandingSection,
} from '@/features/content/landing-content-context'

function ClosingAction({
  label,
  href,
  className,
}: {
  label: string
  href: string
  className: string
}) {
  const external = isExternalCmsHref(href)
  const httpExternal = isHttpExternalCmsHref(href)

  if (external || href.startsWith('#')) {
    return (
      <motion.a
        className={className}
        href={href}
        rel={httpExternal ? 'noopener noreferrer' : undefined}
        target={httpExternal ? '_blank' : undefined}
        transition={INTERACTIVE_SPRING}
        whileHover={{ y: -4 }}
        whileTap={{ scale: 0.98 }}
      >
        {label}
      </motion.a>
    )
  }

  return (
    <motion.div transition={INTERACTIVE_SPRING} whileHover={{ y: -4 }} whileTap={{ scale: 0.98 }}>
      <Link className={className} to={href}>
        {label}
      </Link>
    </motion.div>
  )
}

export function ClosingInvitation() {
  const { t } = useTranslation()
  const managed = useLandingSection('closingInvitation')
  const whatsappUrl = createWhatsAppLink(defaultContactMessage)

  const eyebrow = managed?.section.eyebrow?.[managed.locale]
  const bookingCta = managed?.section.bookingCta?.[managed.locale] ?? t('intakeDialog.title')
  const bookingCtaUrl = sanitizeCmsHref(managed?.section.bookingCtaUrl, BOOKING_URL)
  const primaryCta = managed?.section.primaryCta[managed.locale] ?? t('homepage.closing.primaryAction')
  const primaryCtaUrl = sanitizeCmsHref(managed?.section.primaryCtaUrl, '/psychologists')
  const contactLabel = managed?.section.contact[managed.locale] ?? t('homepage.closing.secondaryAction')
  const contactUrl = sanitizeCmsHref(managed?.section.contactUrl, whatsappUrl)

  return (
    <section className="deferred-section bg-[#fbf8f2] px-5 py-12 sm:py-16 lg:px-8 lg:py-20">
      <div className="relative mx-auto max-w-7xl overflow-hidden rounded-3xl bg-secondary px-7 py-14 text-white sm:px-12 sm:py-20 lg:px-16 shadow-lg">
        {(() => {
          const sectionMedia = managed?.section.media
          const fallbackMedia = getMediaFallback('closing')
          const closingImageSrc = resolveCmsMediaUrl(sectionMedia?.reference) ?? fallbackMedia.src
          const closingImageAlt = (sectionMedia?.alt && managed?.locale && sectionMedia.alt[managed.locale])
            ? sectionMedia.alt[managed.locale]
            : ''
          const closingImageWidth = sectionMedia?.width ?? fallbackMedia.width
          const closingImageHeight = sectionMedia?.height ?? fallbackMedia.height

          return (
            <img
              alt={closingImageAlt}
              className="pointer-events-none absolute bottom-0 right-0 h-full w-1/2 object-contain object-right opacity-30 lg:opacity-100"
              height={closingImageHeight}
              loading="lazy"
              src={closingImageSrc}
              width={closingImageWidth}
            />
          )
        })()}
        <div className="relative max-w-2xl">
          {eyebrow && (
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-primary">
              {eyebrow}
            </p>
          )}
          <h2 className="text-balance text-3xl font-bold leading-[1.15] tracking-tight text-white sm:text-4xl lg:text-5xl">{managed?.section.headline[managed.locale] ?? t('homepage.closing.title')}</h2>
          <p className="mt-5 max-w-xl text-base leading-relaxed font-[450] text-white/90 sm:text-lg">{managed?.section.description[managed.locale] ?? t('homepage.closing.description')}</p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <ClosingAction
              className="inline-flex w-full justify-center rounded-md bg-primary px-6 py-4 font-semibold text-secondary sm:w-auto cursor-pointer"
              href={bookingCtaUrl}
              label={bookingCta}
            />
            <ClosingAction
              className="inline-flex w-full justify-center rounded-md border border-white/25 px-6 py-4 font-semibold text-white sm:w-auto"
              href={primaryCtaUrl}
              label={primaryCta}
            />
            <ClosingAction
              className="inline-flex justify-center rounded-md border border-white/25 px-6 py-4 font-semibold text-white"
              href={contactUrl}
              label={contactLabel}
            />
          </div>
        </div>
      </div>
    </section>
  )
}
