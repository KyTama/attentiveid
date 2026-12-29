import { getMediaFallback, resolveCmsMediaUrl } from '@attentiveid/shared'
import { motion } from 'framer-motion'
import { Building2, Check, MessageCircle, Video } from 'lucide-react'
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

export function ConsultationReassurance() {
  const { t } = useTranslation()
  const managed = useLandingSection('consultationReassurance')
  const included =
    managed?.section.included && managed.section.included.length > 0
      ? managed.section.included.map((item) => item[managed.locale])
      : (t('homepage.pricing.included', { returnObjects: true }) as string[])
  const whatsappUrl = createWhatsAppLink(defaultContactMessage)
  const eyebrow = managed?.section.eyebrow?.[managed.locale]
  const primaryCtaUrl = sanitizeCmsHref(managed?.section.primaryCtaUrl, whatsappUrl)
  const primaryIsExternal = isExternalCmsHref(primaryCtaUrl)
  const primaryIsHttp = isHttpExternalCmsHref(primaryCtaUrl)
  const primaryCtaClassName =
    'mt-9 inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-md bg-primary px-6 py-4 text-sm font-semibold text-secondary outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2 sm:w-auto'

  const copy = {
    action: managed?.section.primaryCta[managed.locale] ?? t('homepage.pricing.action'),
    price: managed?.section.price[managed.locale] ?? t('homepage.pricing.price'),
    priceUnit: managed?.section.priceUnit[managed.locale] ?? t('homepage.pricing.perSession'),
    sessionLabel: managed?.section.sessionLabel[managed.locale] ?? t('homepage.pricing.sessionLabel'),
    onlineTitle: managed?.section.onlineTitle?.[managed.locale] ?? t('homepage.pricing.onlineTitle'),
    onlineDescription: managed?.section.onlineDescription?.[managed.locale] ?? t('homepage.pricing.onlineDescription'),
    offlineTitle: managed?.section.offlineTitle?.[managed.locale] ?? t('homepage.pricing.offlineTitle'),
    offlineDescription: managed?.section.offlineDescription?.[managed.locale] ?? t('homepage.pricing.offlineDescription'),
    imageCaption: managed?.section.imageCaption?.[managed.locale] ?? t('homepage.pricing.imageCaption'),
  }

  return (
    <section className="deferred-section relative overflow-hidden bg-[#fcf8f1] px-5 py-20 lg:px-8 lg:py-28">
      <div aria-hidden="true" className="absolute left-1/2 top-8 size-72 -translate-x-1/2 rounded-full border border-primary/10" />
      <div aria-hidden="true" className="absolute left-1/2 top-20 size-48 -translate-x-1/2 rounded-full border border-primary/15" />
      <div className="relative mx-auto max-w-7xl">
        <div className="mx-auto max-w-3xl text-center">
          <div aria-hidden="true" className="mb-7 flex items-center justify-center gap-3">
            <span className="h-px w-12 bg-primary/70" />
            <span className="size-2 rotate-45 bg-primary" />
            <span className="h-px w-12 bg-primary/70" />
          </div>
          {eyebrow && (
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-[#946a22]">
              {eyebrow}
            </p>
          )}
          <h2 className="text-balance text-3xl font-bold tracking-tight text-secondary sm:text-4xl lg:text-5xl">{managed?.section.headline[managed.locale] ?? t('homepage.pricing.title')}</h2>
          <p className="mx-auto mt-4 max-w-2xl text-base font-[450] leading-relaxed text-secondary sm:text-lg sm:leading-8">{managed?.section.description[managed.locale] ?? t('homepage.pricing.description')}</p>
        </div>
        <div className="mt-12 grid overflow-hidden rounded-xl bg-white lg:grid-cols-[1.05fr_0.8fr_0.65fr]">
          <div className="p-7 sm:p-10 lg:p-12">
            <p className="text-sm font-bold uppercase tracking-[0.14em] text-secondary">{copy.sessionLabel}</p>
            <p className="mt-3 text-4xl font-bold tracking-tight text-secondary">{copy.price}</p>
            <p className="mt-1 text-sm font-medium text-secondary">{copy.priceUnit}</p>
            <ul className="mt-7 grid gap-3">
              {included.map((item) => (
                <li className="flex gap-3 text-sm font-medium text-secondary" key={item}>
                  <Check aria-hidden="true" className="mt-0.5 shrink-0 text-primary" size={16} />
                  {item}
                </li>
              ))}
            </ul>
            {primaryIsExternal || primaryCtaUrl.startsWith('#') ? (
              <motion.a
                className={primaryCtaClassName}
                href={primaryCtaUrl}
                rel={primaryIsHttp ? 'noopener noreferrer' : undefined}
                target={primaryIsHttp ? '_blank' : undefined}
                transition={INTERACTIVE_SPRING}
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.98 }}
              >
                <MessageCircle aria-hidden="true" size={18} />
                {copy.action}
              </motion.a>
            ) : (
              <motion.div transition={INTERACTIVE_SPRING} whileHover={{ y: -3 }} whileTap={{ scale: 0.98 }}>
                <Link className={primaryCtaClassName} to={primaryCtaUrl}>
                  <MessageCircle aria-hidden="true" size={18} />
                  {copy.action}
                </Link>
              </motion.div>
            )}
          </div>
          <div className="grid content-center gap-8 border-t border-white/15 bg-secondary p-7 text-white sm:p-10 lg:border-l lg:border-t-0 lg:p-12">
            <div>
              <Video aria-hidden="true" className="text-primary" size={26} />
              <h3 className="mt-5 text-xl font-semibold">{copy.onlineTitle}</h3>
              <p className="mt-3 text-sm font-[450] leading-6 text-white">{copy.onlineDescription}</p>
            </div>
            <div className="border-t border-white/15 pt-8">
              <Building2 aria-hidden="true" className="text-primary" size={26} />
              <h3 className="mt-5 text-xl font-semibold">{copy.offlineTitle}</h3>
              <p className="mt-3 text-sm font-[450] leading-6 text-white">{copy.offlineDescription}</p>
            </div>
          </div>
          <figure className="relative min-h-[24rem] overflow-hidden bg-[#d9c1a4] lg:min-h-full">
            {(() => {
              const sectionMedia = managed?.section.media
              const fallbackMedia = getMediaFallback('pricing')
              const sessionImageSrc = resolveCmsMediaUrl(sectionMedia?.reference) ?? fallbackMedia.src
              const sessionImageAlt = (sectionMedia?.alt && managed?.locale && sectionMedia.alt[managed.locale])
                ? sectionMedia.alt[managed.locale]
                : t('homepage.pricing.imageAlt')
              const sessionImageWidth = sectionMedia?.width ?? fallbackMedia.width
              const sessionImageHeight = sectionMedia?.height ?? fallbackMedia.height

              return (
                <img
                  alt={sessionImageAlt}
                  className="absolute inset-0 h-full w-full object-cover object-center"
                  height={sessionImageHeight}
                  loading="lazy"
                  src={sessionImageSrc}
                  width={sessionImageWidth}
                />
              )
            })()}
            <figcaption className="absolute inset-x-0 bottom-0 bg-secondary/90 px-6 py-5 text-sm leading-6 text-white">{copy.imageCaption}</figcaption>
          </figure>
        </div>
      </div>
    </section>
  )
}
