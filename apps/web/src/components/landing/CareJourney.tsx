import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLandingSection } from '@/features/content/landing-content-context'

interface JourneyStep {
  description: string
  id: string
  points: string[]
  title: string
}
const journeyImages = [
  { height: 500, src: '/images/journey/find-your-fit.webp', width: 800 },
  { height: 500, src: '/images/journey/choose-how-to-meet.webp', width: 800 },
  { height: 500, src: '/images/journey/connect-at-your-pace.webp', width: 800 },
] as const

export function CareJourney() {
  const { t } = useTranslation()
  const managed = useLandingSection('careJourney')
  const sourceSteps = (t('homepage.journey.steps', { returnObjects: true }) as Omit<JourneyStep, 'id'>[])
  const steps = managed
    ? [...managed.section.items]
      .sort((left, right) => left.position - right.position)
      .map((item, index) => ({
        id: item.id,
        title: item.title[managed.locale],
        description: item.description[managed.locale],
        media: item.media,
        points:
          item.points && item.points.length > 0
            ? item.points.map((point) => point[managed.locale])
            : (sourceSteps[index]?.points ?? []),
      }))
    : sourceSteps.map((step, index) => ({ ...step, id: `journey-${index}`, media: undefined }))
  const eyebrow = managed?.section.eyebrow?.[managed.locale]
  const stepLabel = managed?.section.stepLabel?.[managed.locale] ?? t('homepage.journey.step')
  const title = managed?.section.headline[managed.locale] ?? t('homepage.journey.title')
  const description = managed?.section.description[managed.locale] ?? t('homepage.journey.description')

  return (
    <section className="deferred-section px-5 py-20 lg:px-8 lg:py-28" id="process">
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-end lg:gap-16">
          <div>
            {eyebrow && (
              <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-[#946a22]">
                {eyebrow}
              </p>
            )}
            <h2 className="max-w-2xl text-balance text-3xl font-bold tracking-tight text-secondary sm:text-4xl lg:text-5xl">{title}</h2>
          </div>
          <div className="border-t border-primary/70 pt-6">
            <p className="max-w-2xl text-base leading-relaxed font-[450] text-secondary sm:text-lg">{description}</p>
            <div aria-hidden="true" className="mt-8 grid grid-cols-[auto_1fr_auto_1fr_auto] items-center gap-3">
              <span className="size-3 rounded-full bg-primary" />
              <span className="h-px bg-primary/45" />
              <span className="size-3 rounded-full border-2 border-primary bg-white" />
              <span className="h-px bg-primary/45" />
              <span className="grid size-9 place-items-center rounded-full bg-secondary text-primary">
                <Check size={17} strokeWidth={2.5} />
              </span>
            </div>
          </div>
        </div>
        <ol className="mt-12 grid gap-6 lg:grid-cols-3">
          {steps.map((step, stepIndex) => {
            const defaultImage = journeyImages[stepIndex]
            const stepImageSrc = step.media?.reference
              ? (step.media.reference.startsWith('/') ? step.media.reference : `/${step.media.reference}`)
              : defaultImage?.src
            const stepImageWidth = step.media?.width ?? defaultImage?.width ?? 800
            const stepImageHeight = step.media?.height ?? defaultImage?.height ?? 500

            return (
              <li className="group flex min-h-[34rem] flex-col rounded-xl border border-secondary/10 bg-white/55 p-6 sm:p-8 transition-colors hover:border-secondary/25 shadow-2xs hover:shadow-xs" key={step.id}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#946a22]">0{stepIndex + 1}</span>
                  <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#845c1b]">{stepLabel}</span>
                </div>
                <div className="relative mt-7 aspect-[16/10] w-full overflow-hidden rounded-2xl bg-[#eee5d8] shadow-2xs">
                  <img
                    alt={step.title}
                    className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
                    decoding="async"
                    height={stepImageHeight}
                    loading="lazy"
                    src={stepImageSrc}
                    width={stepImageWidth}
                  />
                </div>
                <h3 className="mt-8 text-xl sm:text-2xl font-bold tracking-tight text-secondary">{step.title}</h3>
                <p className="mt-3 text-sm leading-relaxed font-[450] text-secondary">{step.description}</p>
                <ul className="mt-6 grid gap-3">
                  {step.points.map((point) => (
                    <li className="flex gap-3 text-sm font-medium text-secondary" key={point}>
                      <Check aria-hidden="true" className="mt-0.5 shrink-0 text-primary" size={16} />
                      {point}
                    </li>
                  ))}
                </ul>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
