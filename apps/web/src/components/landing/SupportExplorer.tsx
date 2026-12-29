import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { INTERACTIVE_SPRING } from '@/lib/motion'
import {
  isExternalCmsHref,
  isHttpExternalCmsHref,
  sanitizeCmsHref,
  useLandingSection,
} from '@/features/content/landing-content-context'
import { careAreaServiceLink } from '@/features/our-services/links'
import { getMediaFallback, resolveCmsMediaUrl, type IntakeConcernId } from '@attentiveid/shared'

const topicToIntakeConcern: Record<string, IntakeConcernId> = {
  adult: 'anxiety_mood',
  relationships: 'relationship_family',
  child: 'child_adolescent',
  family: 'relationship_family',
  assessment: 'general_assessment',
  career: 'career_burnout',
}

const topicToAssetNumber: Record<string, number> = {
  adult: 1,
  'individual-counseling': 1,
  'sup-1': 1,
  assessment: 5,
  'psychological-assessment': 5,
  'sup-3': 5,
  relationships: 2,
  'couples-relationships': 2,
  child: 3,
  'child-adolescent': 3,
  'sup-2': 3,
  family: 4,
  'family-therapy': 4,
  career: 6,
  'career-work': 6,
}

function resolveTopicKey(id: string, title: string): string {
  if (topicToIntakeConcern[id]) return id
  const lower = title.toLowerCase()
  if (lower.includes('asesmen') || lower.includes('assessment')) return 'assessment'
  if (lower.includes('individual') || lower.includes('dewasa') || lower.includes('adult')) return 'adult'
  if (lower.includes('pasangan') || lower.includes('relasi') || lower.includes('couple') || lower.includes('relationship')) return 'relationships'
  if (lower.includes('anak') || lower.includes('remaja') || lower.includes('child') || lower.includes('adolescent')) return 'child'
  if (lower.includes('keluarga') || lower.includes('family')) return 'family'
  if (lower.includes('karier') || lower.includes('karir') || lower.includes('career') || lower.includes('work')) return 'career'
  return id
}

interface SupportTopic {
  actionUrl?: string
  description: string
  id: string
  originalId?: string
  position?: number
  title: string
  media?: {
    reference: string
    width?: number
    height?: number
    alt?: { id: string; en: string }
  }
}

export function SupportExplorer() {
  const { t } = useTranslation()
  const managed = useLandingSection('supportExplorer')
  const topics: SupportTopic[] = managed
    ? [...managed.section.items]
      .sort((a, b) => a.position - b.position)
      .map((item) => {
        const key = resolveTopicKey(item.id, item.title.en || item.title.id || '')
        return {
          id: key,
          originalId: item.id,
          position: item.position,
          title: item.title[managed.locale],
          description: item.description[managed.locale],
          actionUrl: item.actionUrl,
          media: item.media,
        }
      })
    : (t('homepage.support.topics', { returnObjects: true }) as SupportTopic[])
  const eyebrow = managed?.section.eyebrow?.[managed.locale]
  const title = managed?.section.headline[managed.locale] ?? t('homepage.support.title')
  const description = managed?.section.description[managed.locale] ?? t('homepage.support.description')
  const actionLabel = managed?.section.actionLabel?.[managed.locale] ?? t('homepage.support.action')

  return (
    <section className="deferred-section px-5 py-20 lg:px-8 lg:py-28" id="support">
      <div className="mx-auto max-w-7xl">
        <div className="mx-auto max-w-3xl text-center">
          {eyebrow && (
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-[#946a22]">
              {eyebrow}
            </p>
          )}
          <h2 className="text-balance text-3xl font-bold tracking-tight text-secondary sm:text-4xl lg:text-5xl">{title}</h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed font-[450] text-secondary sm:text-lg">{description}</p>
        </div>
        <ul className="mt-12 grid gap-6 md:grid-cols-2">
          {topics.map((topic, topicIndex) => {
            const assetNumber = topicToAssetNumber[topic.id] ?? topicIndex + 1
            const actionHref = sanitizeCmsHref(topic.actionUrl, careAreaServiceLink(topic.id))
            const actionIsExternal = isExternalCmsHref(actionHref)
            const actionIsHttp = isHttpExternalCmsHref(actionHref)
            const actionLinkClassName =
              'inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-secondary underline decoration-primary underline-offset-4 outline-none hover:text-secondary/90 focus-visible:ring-2 focus-visible:ring-primary'

            return (
              <motion.li
                className="group relative flex flex-col sm:flex-row min-h-[300px] overflow-hidden rounded-2xl border border-secondary/10 bg-[#f5efe5] shadow-xs"
                key={topic.originalId ?? topic.id}
                transition={INTERACTIVE_SPRING}
                whileHover={{ y: -4 }}
              >
                <div className="flex flex-1 flex-col justify-between p-6 sm:p-7">
                  <div>
                    <img
                      alt=""
                      className="size-9 object-contain"
                      height="36"
                      loading="lazy"
                      src={`/images/figma/support-icon-${assetNumber}.webp`}
                      width="36"
                    />
                    <h3 className="mt-4 text-xl font-bold leading-snug text-secondary">{topic.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed font-[450] text-secondary/85">{topic.description}</p>
                  </div>
                  <div className="mt-6 border-t border-secondary/10 pt-4">
                    {/* The services site shows the packages, prices and psychologists for this area. */}
                    {actionIsExternal || actionHref.startsWith('#') ? (
                      <a
                        className={actionLinkClassName}
                        href={actionHref}
                        rel={actionIsHttp ? 'noopener noreferrer' : undefined}
                        target={actionIsHttp ? '_blank' : undefined}
                      >
                        {actionLabel}
                        <span aria-hidden="true">→</span>
                        <span className="sr-only">: {topic.title}</span>
                      </a>
                    ) : (
                      <Link className={actionLinkClassName} to={actionHref}>
                        {actionLabel}
                        <span aria-hidden="true">→</span>
                        <span className="sr-only">: {topic.title}</span>
                      </Link>
                    )}
                  </div>
                </div>
                <div className="relative aspect-4/3 w-full sm:aspect-auto sm:w-[48%] overflow-hidden bg-secondary/5">
                  {(() => {
                    const fallbackMedia = getMediaFallback('support', assetNumber - 1)
                    const cardImageSrc = resolveCmsMediaUrl(topic.media?.reference) ?? fallbackMedia.src
                    const cardImageWidth = topic.media?.width ?? fallbackMedia.width
                    const cardImageHeight = topic.media?.height ?? fallbackMedia.height

                    return (
                      <img
                        alt={topic.title}
                        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                        height={cardImageHeight}
                        loading="lazy"
                        src={cardImageSrc}
                        width={cardImageWidth}
                      />
                    )
                  })()}
                </div>
              </motion.li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
