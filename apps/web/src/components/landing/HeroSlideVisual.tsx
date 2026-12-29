import { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { isVideoMediaReference } from '@attentiveid/shared'
import { useHeroPsychologist } from '@/features/psychologists/use-hero-psychologist'
import type { ResolvedHeroSlide } from '@/features/content/hero-slides'
import { HERO_SLIDE_ICON_COMPONENTS } from '@/features/content/hero-slide-icons'

const CONTENT_EASE = [0.2, 0.7, 0.2, 1] as const

interface HeroVisualMediaProps {
  src: string
  alt: string
  width: number | string
  height: number | string
  className: string
  loading?: 'eager' | 'lazy'
  fetchPriority?: 'high' | 'low' | 'auto'
  isActive?: boolean
  onVideoDurationChange?: (durationSeconds: number) => void
}

function HeroVisualMedia({
  src,
  alt,
  width,
  height,
  className,
  loading,
  fetchPriority,
  isActive = true,
  onVideoDurationChange,
}: HeroVisualMediaProps) {
  const shouldReduceMotion = useReducedMotion()
  const shouldPlay = Boolean(isActive) && !shouldReduceMotion
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const isVideo = isVideoMediaReference(src)

  useEffect(() => {
    if (!isVideo) return
    const video = videoRef.current
    if (!video) return
    video.muted = true
    video.defaultMuted = true
    if (!shouldPlay) {
      try {
        video.pause?.()
      } catch {
        // jsdom safe
      }
      return
    }
    try {
      const playPromise = video.play?.()
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {})
      }
    } catch {
      // jsdom safe
    }
  }, [isVideo, src, shouldPlay])

  if (!isVideo) {
    return (
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading={loading}
        fetchPriority={fetchPriority}
        className={className}
      />
    )
  }

  const parsedWidth = Number(width)
  const parsedHeight = Number(height)
  const numericWidth = Number.isFinite(parsedWidth) && parsedWidth > 0 ? Math.round(parsedWidth) : 1280
  const numericHeight = Number.isFinite(parsedHeight) && parsedHeight > 0 ? Math.round(parsedHeight) : 720

  return (
    <video
      ref={videoRef}
      src={src}
      width={numericWidth}
      height={numericHeight}
      preload="metadata"
      muted
      loop
      playsInline
      autoPlay={shouldPlay}
      onLoadedMetadata={(event) => {
        const d = event.currentTarget.duration
        if (Number.isFinite(d) && d > 0) onVideoDurationChange?.(d)
      }}
      className={className}
      aria-label={alt || undefined}
      aria-hidden={alt === '' ? true : undefined}
    />
  )
}

interface HeroSlideVisualProps {
  slide: ResolvedHeroSlide
  isId: boolean
  isActive?: boolean
  compact?: boolean
  onVideoDurationChange?: (durationSeconds: number) => void
}

export function HeroSlideVisual({
  slide,
  isId,
  isActive = true,
  compact = false,
  onVideoDurationChange,
}: HeroSlideVisualProps) {
  const portalPsychologist = useHeroPsychologist(slide.layout === 'wisdom-ella' ? 'gisella' : null, isId ? 'id' : 'en')
  const useWarmBackdrop = slide.layout === 'big10' && slide.hasCustomMedia && !slide.isVideo
  const show = (key: string) => !slide.hidden.includes(key)
  const words = (key: string) => slide.texts[key] ?? ''
  const pic = (key: string) => slide.images[key] ?? ''
  const dim = (key: string, defaultW: number, defaultH: number) => ({
    width: slide.imageDimensions?.[key]?.width || defaultW,
    height: slide.imageDimensions?.[key]?.height || defaultH,
  })
  const lines = (key: string) => words(key).split('\n').filter(Boolean)
  const PillIcon = slide.pillIcon !== 'none' ? HERO_SLIDE_ICON_COMPONENTS[slide.pillIcon] : null
  const containerClass = compact
    ? `relative h-[260px] w-full overflow-hidden rounded-tl-[110px] ${useWarmBackdrop ? 'bg-[#F6F0E6]' : 'bg-[#ECE3D4]'}`
    : `relative h-[340px] sm:h-[400px] lg:h-[640px] w-full overflow-hidden rounded-tl-[120px] lg:rounded-tl-[200px] ${useWarmBackdrop ? 'bg-[#F6F0E6]' : 'bg-[#ECE3D4]'}`

  if (slide.layout === 'pet-garden') {
    const showKittens = show('kittensBox')
    const showTabby = show('tabbyBox')
    const hasRightMosaic = showKittens || showTabby

    return (
      <div className={containerClass}>
        <div className="grid h-full min-h-[inherit] grid-cols-[1.05fr_0.95fr] grid-rows-[1.05fr_0.95fr] gap-2.5">
          <div className={`${hasRightMosaic ? 'row-span-2' : 'col-span-2 row-span-2'} min-h-0 min-w-0 overflow-hidden rounded-tl-[120px] lg:rounded-tl-[200px]`}>
            {show('photo') && <HeroVisualMedia
              src={slide.imageSrc}
              alt={slide.imageAlt}
              width={slide.imageWidth || 1200}
              height={slide.imageHeight || 1600}
              fetchPriority={isActive ? 'auto' : 'low'}
              isActive={isActive}
              onVideoDurationChange={onVideoDurationChange}
              className={slide.isVideo ? 'h-full w-full object-cover object-center' : 'h-full w-full object-cover object-[50%_60%]'}
            />}
          </div>
          {showKittens && (
            <div className={`${!showTabby ? 'row-span-2' : ''} min-h-0 min-w-0 overflow-hidden`}>
              <HeroVisualMedia
                src={pic('kittens')}
                alt={isId ? 'Tiga anak kucing di ruang tunggu Attentive' : 'Three kittens at Attentive'}
                {...dim('kittens', 960, 1280)}
                loading="lazy"
                fetchPriority="low"
                isActive={isActive}
                className="h-full w-full object-cover object-[50%_45%]"
              />
            </div>
          )}
          {showTabby && (
            <div className={`${!showKittens ? 'row-span-2' : ''} min-h-0 min-w-0 overflow-hidden`}>
              <HeroVisualMedia
                src={pic('tabby')}
                alt={isId ? 'Kucing tabby sedang beristirahat' : 'Tabby cat asleep'}
                {...dim('tabby', 1200, 1600)}
                loading="lazy"
                fetchPriority="low"
                isActive={isActive}
                className="h-full w-full object-cover object-[50%_24%]"
              />
            </div>
          )}
        </div>

        {/* Circular cat vignette overlay */}
        {show('circle') && <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: CONTENT_EASE, delay: 0.2 }}
          className={`absolute z-10 overflow-hidden rounded-full border-[#F5EFE5] shadow-xl ${
            hasRightMosaic
              ? compact
                ? 'bottom-3 left-[calc(52.5%-48px)] size-24 border-4'
                : 'bottom-4 left-[calc(52.5%-60px)] size-[120px] border-[6px] sm:bottom-8 sm:left-[calc(52.5%-95px)] sm:size-[190px] sm:border-[7px]'
              : compact
                ? 'bottom-3 left-3 size-20 border-4'
                : 'bottom-4 left-4 size-[110px] border-[6px] sm:bottom-7 sm:left-7 sm:size-[156px] sm:border-[7px]'
          }`}
        >
          <HeroVisualMedia
            src={pic('circlePhoto')}
            alt={isId ? 'Kucing putih sedang tidur nyenyak' : 'White cat napping'}
            {...dim('circlePhoto', 960, 1280)}
            loading="lazy"
            fetchPriority="low"
            isActive={isActive}
            className="h-full w-full object-cover object-[45%_40%]"
          />
        </motion.div>}

        {/* Gold circular sticker */}
        {show('sticker') && <div
          className={`absolute z-10 flex flex-col items-center justify-center rounded-full bg-[#E2AE52] text-center font-bold tracking-[0.08em] text-[#14284B] shadow-lg rotate-[10deg] ${
            compact
              ? 'top-3 right-3 size-16 text-[9px] leading-tight'
              : 'top-6 right-6 size-20 sm:size-[92px] text-[11px] sm:text-[12.5px] leading-[1.15]'
          }`}
        >
          {lines('stickerText').map((line, idx) => <span key={idx}>{line}</span>)}
        </div>}
      </div>
    )
  }

  if (slide.layout === 'big10') {
    if (slide.hasCustomMedia && show('photo')) {
      return (
        <div className={containerClass}>
          <HeroVisualMedia
            src={slide.imageSrc}
            alt={slide.imageAlt}
            width={slide.imageWidth || 1448}
            height={slide.imageHeight || 1086}
            loading={isActive ? 'eager' : 'lazy'}
            fetchPriority={isActive ? 'auto' : 'low'}
            isActive={isActive}
            onVideoDurationChange={onVideoDurationChange}
            className={slide.isVideo ? 'h-full w-full object-cover object-center' : 'h-full w-full object-contain'}
          />
        </div>
      )
    }

    return (
      <div
        className={containerClass}
        style={{
          background: 'radial-gradient(120% 90% at 80% 20%, #f8eed9, #efe2c8)',
        }}
      >
        {/* Report Excerpt 1: Norm profile */}
        {show('normCard') && <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: CONTENT_EASE, delay: 0.15 }}
          className={`absolute rounded-[14px] bg-white p-2 sm:p-2.5 shadow-[0_26px_50px_-18px_rgba(20,40,75,0.35),0_0_0_1px_rgba(20,40,75,0.05)] -rotate-[1.5deg] ${
            compact
              ? 'top-6 left-6 w-[62%]'
              : 'top-7 left-5 w-[62%] sm:top-12 sm:left-[100px] sm:w-[70%] max-w-[450px]'
          }`}
        >
          <span className="absolute -top-3 left-3 sm:left-4 whitespace-nowrap rounded-full bg-[#14284B] px-2.5 py-1 text-[9px] sm:text-[10.5px] font-bold tracking-[0.14em] uppercase text-[#E2AE52]">
            {words('normLabel')}
          </span>
          <HeroVisualMedia
            src={pic('normImage')}
            alt={slide.imageAlt}
            {...dim('normImage', 1880, 1280)}
            loading="lazy"
            fetchPriority="low"
            isActive={isActive}
            className={isVideoMediaReference(pic('normImage')) ? 'block aspect-[1880/1280] max-h-[190px] sm:max-h-[230px] w-full rounded-[6px] object-cover' : 'block h-auto w-full rounded-[6px]'}
          />
        </motion.div>}

        {/* Report Excerpt 2: 4-letter type */}
        {show('typeCard') && <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: CONTENT_EASE, delay: 0.3 }}
          className={`absolute z-[3] rounded-[14px] bg-white p-2 sm:p-2.5 shadow-[0_26px_50px_-18px_rgba(20,40,75,0.35),0_0_0_1px_rgba(20,40,75,0.05)] rotate-[1.5deg] ${
            compact
              ? 'bottom-12 right-3 w-[72%]'
              : 'bottom-24 right-3 w-[70%] sm:top-[282px] sm:bottom-auto sm:right-6 sm:w-[74%] max-w-[480px]'
          }`}
        >
          <span className="absolute -top-3 left-3 sm:left-4 whitespace-nowrap rounded-full bg-[#14284B] px-2.5 py-1 text-[9px] sm:text-[10.5px] font-bold tracking-[0.14em] uppercase text-[#E2AE52]">
            {words('typeLabel')}
          </span>
          <HeroVisualMedia
            src={pic('typeImage')}
            alt={isId ? 'Cuplikan kode tipe kepribadian Attentive' : 'Report excerpt: Attentive type code'}
            {...dim('typeImage', 2230, 570)}
            loading="lazy"
            fetchPriority="low"
            isActive={isActive}
            className={isVideoMediaReference(pic('typeImage')) ? 'block aspect-[16/9] max-h-[120px] sm:max-h-[165px] w-full rounded-[6px] object-cover' : 'block h-auto w-full rounded-[6px]'}
          />
        </motion.div>}

        {/* Bottom-left matched psychologist card */}
        {show('matchCard') && <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: CONTENT_EASE, delay: 0.45 }}
          className={`absolute z-[5] rounded-[18px] bg-white shadow-[0_24px_48px_-16px_rgba(20,40,75,0.3)] ${
            compact
              ? 'hidden sm:block bottom-3 left-6 w-[220px] p-3'
              : 'hidden sm:block bottom-[22px] left-[56px] w-[290px] p-[16px_18px]'
          }`}
        >
          <span className="block text-[10.5px] font-bold tracking-[0.18em] uppercase text-[#C08A2C]">
            {words('matchTitle')}
          </span>
          <p className="mt-1.5 text-[16px] leading-[1.3] font-semibold text-[#14284B]">
            {words('matchText')}
          </p>
          <div className="mt-3 flex items-center">
            {show('avatars') && <div className="flex items-center -space-x-2.5">
              {['avatar1', 'avatar2', 'avatar3', 'avatar4'].map(pic).map((avatarSrc, idx) => (
                <HeroVisualMedia
                  key={idx}
                  src={avatarSrc}
                  alt=""
                  {...dim('avatar' + (idx + 1), 44, 44)}
                  loading="lazy"
                  fetchPriority="low"
                  isActive={isActive}
                  className={`size-10 rounded-full border-2 border-white object-cover shadow-xs ${
                    idx === 3 ? 'object-[50%_25%]' : ''
                  }`}
                />
              ))}
            </div>}
            <span className="ml-3 whitespace-pre-line text-[11.5px] leading-[1.35] text-[#7B8496]">{words('matchHint')}</span>
          </div>
        </motion.div>}

        {/* Top-right example report pill */}
        {show('pill') && <div
          className={`absolute z-[6] inline-flex items-center gap-2 rounded-full bg-white/92 backdrop-blur-md font-bold text-[#14284B] shadow-[0_8px_20px_rgba(20,40,75,0.12)] ${
            compact
              ? 'top-3 right-3 px-2.5 py-1 text-[10px]'
              : 'top-4 right-4 sm:top-[26px] sm:right-[28px] px-3.5 py-2 text-xs'
          }`}
        >
          {PillIcon && (
            <span
              className="grid size-[22px] place-items-center rounded-full bg-[#E2AE52] text-[#14284B]"
              data-testid="hero-pill-icon"
              data-icon={slide.pillIcon}
            >
              <PillIcon size={12} aria-hidden="true" />
            </span>
          )}
          <span>{words('pillText')}</span>
        </div>}
      </div>
    )
  }

  if (slide.layout === 'scientific-brief') {
    const hasPaperSheets = ['leftSheet', 'rightSheet', 'badge'].some(show)
    const statCard = show('stat') && (
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: CONTENT_EASE, delay: 0.5 }}
        className={`absolute z-[5] rounded-[16px] bg-[#14284B] text-white shadow-[0_22px_44px_-14px_rgba(20,40,75,0.45)] ${
          compact
            ? 'bottom-3 left-3 w-[170px] p-3'
            : 'bottom-3.5 left-3.5 w-[190px] p-3 sm:bottom-[34px] sm:left-[66px] sm:w-[250px] sm:p-[16px_18px]'
        }`}
      >
        <b className={`block font-bold leading-none tracking-[-0.03em] text-[#E2AE52] tabular-nums ${compact ? 'text-2xl' : 'text-[28px] sm:text-[40px]'}`}>
          {words('statNumber')}
        </b>
        <span className="mt-1.5 block text-[11.5px] sm:text-[13px] leading-[1.4] text-[#DBE2EE]">
          {words('statText')}
        </span>
        <small className="mt-1.5 block text-[10px] sm:text-[10.5px] tracking-[0.04em] text-[#8FA0BD]">
          {words('statSource')}
        </small>
      </motion.div>
    )
    const pillBadge = show('pill') && (
      <div className="hidden sm:inline-flex absolute right-[30px] bottom-[30px] z-[6] items-center gap-2 rounded-full bg-white/92 backdrop-blur-md px-3.5 py-2 text-xs font-bold text-[#14284B] shadow-[0_8px_20px_rgba(20,40,75,0.12)]">
        {PillIcon && (
          <span
            className="grid size-[22px] place-items-center rounded-full bg-[#E2AE52] text-[#14284B]"
            data-testid="hero-pill-icon"
            data-icon={slide.pillIcon}
          >
            <PillIcon size={12} aria-hidden="true" />
          </span>
        )}
        <span>{words('pillText')}</span>
      </div>
    )

    // Staff uploaded their own picture and hid all the paper sheets around it: let it fill the whole box.
    if (slide.hasCustomMedia && show('photo') && !hasPaperSheets) {
      return (
        <div className={containerClass}>
          <HeroVisualMedia
            src={slide.imageSrc}
            alt={slide.imageAlt}
            width={slide.imageWidth || 1600}
            height={slide.imageHeight || 1600}
            loading={isActive ? 'eager' : 'lazy'}
            fetchPriority={isActive ? 'auto' : 'low'}
            isActive={isActive}
            onVideoDurationChange={onVideoDurationChange}
            className="h-full w-full object-cover object-center"
          />
          {statCard}
          {pillBadge}
        </div>
      )
    }
    return (
      <div
        className={containerClass}
        style={{
          background: 'radial-gradient(120% 90% at 75% 25%, #f6ecda, #ebdfca)',
        }}
      >
        {/* Back Left Brief Sheet */}
        {show('leftSheet') && <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 0.95, y: 0 }}
          transition={{ duration: 0.7, ease: CONTENT_EASE, delay: 0.15 }}
          className="hidden sm:block absolute left-[76px] lg:left-[96px] top-[78px] w-[42%] max-w-[310px] rounded-[6px] overflow-hidden shadow-[0_26px_50px_-18px_rgba(20,40,75,0.35)] -rotate-[7deg]"
        >
          <HeroVisualMedia
            src={pic('leftImage')}
            alt={isId ? 'Ringkasan ilmiah Desember: How We Hold On' : 'How We Hold On, December brief'}
            {...dim('leftImage', 1653, 1150)}
            loading="lazy"
            fetchPriority="low"
            isActive={isActive}
            className={isVideoMediaReference(pic('leftImage')) ? 'block aspect-[4/3] max-h-[220px] w-full object-cover' : 'block h-auto w-full'}
          />
        </motion.div>}

        {/* Back Right Brief Sheet */}
        {show('rightSheet') && <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: CONTENT_EASE, delay: 0.25 }}
          className="absolute right-2.5 top-5 w-[45%] sm:right-[34px] sm:top-[40px] sm:w-[46%] max-w-[340px] rounded-[6px] overflow-hidden shadow-[0_26px_50px_-18px_rgba(20,40,75,0.35)] rotate-[5deg]"
        >
          <HeroVisualMedia
            src={pic('rightImage')}
            alt={isId ? 'Riset More Than Mine' : 'More Than Mine: would anyone die for their cat or dog?'}
            {...dim('rightImage', 1653, 1150)}
            loading="lazy"
            fetchPriority="low"
            isActive={isActive}
            className={isVideoMediaReference(pic('rightImage')) ? 'block aspect-[4/3] max-h-[160px] sm:max-h-[230px] w-full object-cover' : 'block h-auto w-full'}
          />
        </motion.div>}

        {/* Foreground Brief Sheet */}
        {show('photo') && <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: CONTENT_EASE, delay: 0.35 }}
          className={`absolute z-[3] rounded-[6px] bg-white shadow-[0_34px_70px_-20px_rgba(20,40,75,0.45)] -rotate-[1deg] ${
            compact
              ? 'left-6 top-10 w-[72%]'
              : 'left-5 top-[70px] w-[70%] sm:left-[180px] lg:left-[210px] sm:top-[130px] sm:w-[64%] max-w-[440px]'
          }`}
        >
          {show('badge') && <span className="absolute -top-3.5 right-3 sm:right-[18px] whitespace-nowrap rounded-full bg-[#14284B] px-2.5 py-1 text-[9.5px] sm:text-[10.5px] font-bold tracking-[0.14em] uppercase text-[#E2AE52]">
            {words('badgeText')}
          </span>}
          <HeroVisualMedia
            src={slide.imageSrc}
            alt={slide.imageAlt}
            width={slide.imageWidth || 1653}
            height={slide.imageHeight || 1240}
            loading="lazy"
            fetchPriority="low"
            isActive={isActive}
            onVideoDurationChange={onVideoDurationChange}
            className={
              slide.isVideo
                ? 'block aspect-[4/3] max-h-[190px] sm:max-h-[250px] lg:max-h-[320px] w-full rounded-[6px] object-cover'
                : 'block h-auto w-full rounded-[6px]'
            }
          />
        </motion.div>}

        {/* Dark Navy Stat Callout Card */}
        {statCard}

        {/* Bottom-right pill */}
        {pillBadge}
      </div>
    )
  }

  if (slide.layout === 'wisdom-ella') {
    const typedFocusItems = isId
      ? [
          'Trauma kompleks dan masa kecil',
          'Depresi remaja dan pikiran menyakiti diri',
          'Orang tua dari anak remaja & dewasa muda',
        ]
      : [
          'Complex and childhood trauma',
          'Adolescent depression and suicidality',
          'Parents of teens and young adults',
        ]
    // The quote and focus areas follow the portal (Psychologists menu); the typed text is the fallback.
    const portalFocus = portalPsychologist?.specializations.filter(Boolean).slice(0, 3) ?? []
    const staffFocus = lines('focusList')
    const focusItems = staffFocus.length > 0 ? staffFocus : portalFocus.length > 0 ? portalFocus : typedFocusItems
    const typedQuote = isId
      ? 'Kamu boleh mulai dari bagian yang terasa paling sulit untuk dijelaskan.'
      : 'You can start with the part that feels hardest to explain.'
    const quote = words('quoteText') || portalPsychologist?.conversationQuote?.trim() || typedQuote
    const hasLeftOverlayCards = show('quote') || show('focus')

    return (
      <div className={containerClass}>
        {/* Portrait on right edge with rounded arch */}
        <div className={`absolute inset-y-0 right-0 w-full ${hasLeftOverlayCards ? 'lg:w-[64%]' : 'lg:w-full'} overflow-hidden rounded-tl-[120px] lg:rounded-tl-[190px]`}>
          {show('photo') && <HeroVisualMedia
            src={slide.imageSrc}
            alt={slide.imageAlt}
            width={slide.imageWidth || 600}
            height={slide.imageHeight || 750}
            loading="lazy"
            fetchPriority="low"
            isActive={isActive}
            onVideoDurationChange={onVideoDurationChange}
            className={slide.isVideo ? 'h-full w-full object-cover object-center' : 'h-full w-full object-cover object-[50%_22%]'}
          />}
        </div>

        {/* Floating quote card */}
        {show('quote') && <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: CONTENT_EASE, delay: 0.2 }}
          className={`hidden sm:block absolute z-[5] rounded-[18px] bg-white shadow-[0_22px_44px_-14px_rgba(20,40,75,0.25)] ${
            compact ? 'top-6 left-4 w-[210px] p-3.5' : 'top-12 lg:top-[84px] left-6 lg:left-[48px] w-[285px] lg:w-[300px] p-6'
          }`}
        >
          <div className="h-6 font-serif text-[52px] leading-[0.6] text-[#E2AE52]" aria-hidden="true">
            “
          </div>
          <p className={`font-medium leading-[1.4] text-[#14284B] ${compact ? 'text-xs' : 'text-[17px]'}`}>
            {quote}
          </p>
          <small className="mt-3 block text-[11px] font-semibold tracking-[0.06em] uppercase text-[#7B8496]">
            {words('quoteAuthor')}
          </small>
        </motion.div>}

        {/* Dark Navy focus card */}
        {show('focus') && <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: CONTENT_EASE, delay: 0.35 }}
          className={`hidden sm:block absolute z-[5] rounded-[18px] bg-[#14284B] text-white shadow-[0_22px_44px_-14px_rgba(20,40,75,0.35)] ${
            compact ? 'bottom-3 left-4 w-[210px] p-3' : 'bottom-7 left-6 lg:left-[48px] w-[285px] lg:w-[300px] p-[18px_20px]'
          }`}
        >
          <b className="block text-[10.5px] font-bold tracking-[0.18em] uppercase text-[#E2AE52]">
            {words('focusTitle')}
          </b>
          <ul className="mt-2.5 space-y-0 text-[12.5px] leading-[1.35] text-[#DBE2EE]">
            {focusItems.map((item) => (
              <li
                key={item}
                className="flex gap-2 border-t border-white/10 py-1.5"
              >
                <span className="text-[#E2AE52]" aria-hidden="true">
                  ✳
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </motion.div>}

        {/* Bottom-right pill */}
        {show('pill') && <div
          className={`absolute z-[6] inline-flex items-center gap-2 rounded-full bg-white/92 backdrop-blur-md font-bold text-[#14284B] shadow-[0_8px_20px_rgba(20,40,75,0.12)] ${
            compact ? 'right-3 bottom-3 px-2.5 py-1 text-[10px]' : 'right-6 bottom-6 px-3.5 py-2 text-xs'
          }`}
        >
          {PillIcon && (
            <span
              className="grid size-[22px] place-items-center rounded-full bg-[#E2AE52] text-[#14284B]"
              data-testid="hero-pill-icon"
              data-icon={slide.pillIcon}
            >
              <PillIcon size={12} aria-hidden="true" />
            </span>
          )}
          <span>{words('pillText')}</span>
        </div>}
      </div>
    )
  }

  // Default layout: Slide 01 (`practice`)
  return (
    <div className={containerClass}>
      {show('photo') && <HeroVisualMedia
        src={slide.imageSrc}
        alt={slide.imageAlt}
        width={slide.imageWidth || 3072}
        height={slide.imageHeight || 4096}
        fetchPriority={isActive && slide.index === 0 ? 'high' : undefined}
        isActive={isActive}
        onVideoDurationChange={onVideoDurationChange}
        className={slide.isVideo ? 'h-full w-full object-cover object-center' : 'h-full w-full object-cover object-[48%_42%]'}
      />}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#14284B]/30 via-transparent to-black/5" />

      {/* Top-right SIP RESMI gold circular sticker */}
      {show('sticker') && <div
        className={`absolute z-10 flex flex-col items-center justify-center rounded-full bg-[#E2AE52] text-center font-bold tracking-[0.08em] text-[#14284B] shadow-lg rotate-[10deg] ${
          compact
            ? 'top-3 right-3 size-16 text-[9px] leading-tight'
            : 'top-6 right-6 size-20 sm:size-[92px] text-[11px] sm:text-[12.5px] leading-[1.15]'
        }`}
      >
        {lines('stickerText').map((line, idx) => <span key={idx}>{line}</span>)}
      </div>}

      {/* Bottom-left white glass caption card */}
      {show('caption') && <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: CONTENT_EASE, delay: 0.2 }}
        className={`absolute z-10 rounded-[14px] bg-white shadow-[0_12px_30px_rgba(20,40,75,0.12)] ${
          compact
            ? 'bottom-3 left-3 px-3 py-2'
            : 'bottom-4 left-4 sm:bottom-[26px] sm:left-[28px] px-4 py-3 sm:px-5 sm:py-4'
        }`}
      >
        <b className="mb-1 block text-[10px] font-bold tracking-[0.17em] uppercase text-[#C08A2C]">
          {words('captionTitle')}
        </b>
        <span className={`font-semibold text-[#14284B] ${compact ? 'text-xs' : 'text-sm sm:text-base'}`}>
          {words('captionText')}
        </span>
      </motion.div>}
    </div>
  )
}
