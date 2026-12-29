import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import {
  BOOKING_URL,
  HERO_SLIDES_MAX,
  LANDING_REPEATER_BOUNDS,
  generateSafeCmsId,
  type HeroCampaignIcon,
  type HeroCampaignTheme,
  type HeroCampaigns,
  type HeroEditorSubTab,
  type HeroSection,
  type HeroSlideItem,
  type HeroSlideLayout,
  type LandingMedia,
} from '@attentiveid/shared'
import {
  BilingualField,
  CmsConfirmDialog,
  MediaPickerField,
  RepeaterList,
  reindexPositions,
  type CmsLocaleMode,
  type ValidationIssueLookup,
} from '@/components/cms'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getActiveAuthHeaders } from '@/features/auth/auth-context'
import {
  getDefaultDetailIcon,
  getDefaultPillIcon,
} from '@/features/content/hero-slide-icons'
import {
  HERO_SLIDE_LAYOUT_LABELS,
  buildMergedHeroSlideItems,
  heroDesignName,
  isBuiltInHeroSlide,
  newHeroSlide,
  reorderHeroSlideItems,
} from '@/features/content/hero-slides'
import { useTx } from '@/features/i18n/use-tx'
import { INTERACTIVE_SPRING } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { HeroSlideElementsEditor } from '../HeroSlideElementsEditor'
import { HeroSlideIconPicker } from '../HeroSlideIconPicker'
import { CmsUrlField, asFieldError } from './SectionToolbar'

const SESSION_MILESTONE_PRESETS = ['3.000+', '3.500+', '4.000+', '5.000+'] as const

function createOfficialTrustMetrics() {
  return [
    {
      id: 'sessions-delivered',
      position: 0,
      title: { id: 'Sesi terlaksana', en: 'Sessions delivered' },
      description: { id: '3.000+', en: '3,000+' },
    },
    {
      id: 'psychologist-count',
      position: 1,
      title: { id: 'Psikolog', en: 'Psychologists' },
      description: { id: '18', en: '18' },
    },
    {
      id: 'google-rating',
      position: 2,
      title: { id: 'Rating Google', en: 'Google rating' },
      description: { id: '5,0', en: '5.0' },
    },
    {
      id: 'google-reviews',
      position: 3,
      title: { id: 'Ulasan Google', en: 'Google reviews' },
      description: { id: '53', en: '53' },
    },
  ]
}

function createDefaultHeroCampaigns(): HeroCampaigns {
  return {
    visible: true,
    showFloatingDock: true,
    eyebrow: { id: 'Program & Layanan Unggulan', en: 'Featured Campaigns & Portals' },
    description: {
      id: 'Jelajahi inisiatif khusus dan portal layanan kami — mulai dari sesi konsultasi gratis hingga reservasi jadwal psikolog langsung.',
      en: 'Explore our dedicated initiatives and specialized portals — from a free first session to direct psychologist scheduling.',
    },
    cards: [
      {
        id: 'card-free-session',
        visible: true,
        theme: 'gold',
        icon: 'gift',
        badge: { id: 'Promo Khusus', en: 'Limited Offer' },
        title: { id: 'First Free Session Consultation', en: 'First Free Session Consultation' },
        description: {
          id: 'Klaim sesi privat 1-on-1 tanpa biaya untuk langkah awalmu.',
          en: 'Claim a private 1-on-1 session at no cost to begin your journey.',
        },
        cta: { id: 'Klaim Sesi Gratis', en: 'Claim Free Session' },
        url: '/free-session',
      },
      {
        id: 'card-booking',
        visible: true,
        theme: 'navy',
        icon: 'calendar',
        badge: { id: 'Jadwal Langsung', en: 'Direct Booking' },
        title: { id: 'Booking / Reservasi Psikolog', en: 'Booking / Reserve Psychologist' },
        description: {
          id: 'Pilih psikolog dan tentukan jadwal sesi online atau klinik.',
          en: 'Select your psychologist and choose an online or in-person slot.',
        },
        cta: { id: 'Reservasi Jadwal', en: 'Book a Session' },
        url: BOOKING_URL,
      },
    ],
  }
}

export interface HeroSectionEditorProps {
  section: HeroSection
  localeMode: CmsLocaleMode
  activeSubTab: HeroEditorSubTab
  onSubTabChange: (tab: HeroEditorSubTab) => void
  activeSlideIndex: number
  onSelectSlideIndex: (index: number) => void
  issueLookup: ValidationIssueLookup
  onFieldChange: (updater: (prev: HeroSection) => HeroSection, coalesceKey?: string) => void
  onCommitChange: (updater: (prev: HeroSection) => HeroSection) => void
  onUploadMedia: (
    file: File,
    options?: {
      itemPosition?: number
      slug?: string
      altId?: string
      altEn?: string
      allowVideo?: boolean
    },
  ) => Promise<LandingMedia>
  onNotify?: (tone: 'success' | 'error' | 'info', message: string) => void
}

const SUB_TABS: ReadonlyArray<{ id: HeroEditorSubTab; labelId: string; labelEn: string }> = [
  { id: 'copy', labelId: 'Copy & CTA', labelEn: 'Copy & CTA' },
  { id: 'slides', labelId: 'Slides', labelEn: 'Slides' },
  { id: 'campaigns', labelId: 'Campaign Cards', labelEn: 'Campaign Cards' },
  { id: 'metrics', labelId: 'Trust Metrics', labelEn: 'Trust Metrics' },
]

export function HeroSectionEditor({
  section,
  localeMode,
  activeSubTab,
  onSubTabChange,
  activeSlideIndex,
  onSelectSlideIndex,
  issueLookup,
  onFieldChange,
  onCommitChange,
  onUploadMedia,
  onNotify,
}: HeroSectionEditorProps) {
  const { tx, isEn } = useTx()
  const prefersReducedMotion = useReducedMotion()
  const [newSlideLayout, setNewSlideLayout] = useState<HeroSlideLayout>('practice')
  const [pendingDeleteSlideIndex, setPendingDeleteSlideIndex] = useState<number | null>(null)
  const [isSyncingPsychologists, setIsSyncingPsychologists] = useState(false)
  const [metricsFeedback, setMetricsFeedback] = useState<{
    tone: 'success' | 'error'
    text: string
  } | null>(null)
  const [resetMetricsConfirmOpen, setResetMetricsConfirmOpen] = useState(false)

  const slides = buildMergedHeroSlideItems(section)
  const safeSlideIndex = Math.min(Math.max(activeSlideIndex, 0), slides.length - 1)
  const activeSlide = slides[safeSlideIndex] ?? slides[0]!
  const slidePrefix = `slideItems.${safeSlideIndex}`

  const heroIssues = issueLookup.bySection.hero ?? []
  const countTabIssues = (tab: HeroEditorSubTab) =>
    heroIssues.filter((issue) => issue.heroSubTab === tab).length

  const updateSlideAt = (
    slideIdx: number,
    updater: (slide: HeroSlideItem) => HeroSlideItem,
    coalesceKey?: string,
  ) => {
    const apply = (prev: HeroSection): HeroSection => {
      const merged = buildMergedHeroSlideItems(prev)
      const current = merged[slideIdx]
      if (!current) return prev
      const nextSlide = updater(current)
      merged[slideIdx] = nextSlide

      const nextHero: HeroSection = {
        ...prev,
        slideItems: merged,
      }

      if (slideIdx === 0) {
        nextHero.headline = nextSlide.headline
        nextHero.description = nextSlide.description
        nextHero.primaryCta = nextSlide.primaryCta
        nextHero.secondaryCta = nextSlide.secondaryCta
        if (nextSlide.primaryCtaUrl !== undefined) {
          nextHero.primaryCtaUrl = nextSlide.primaryCtaUrl
        }
        if (nextSlide.secondaryCtaUrl !== undefined) {
          nextHero.secondaryCtaUrl = nextSlide.secondaryCtaUrl
        }
      }

      return nextHero
    }

    if (coalesceKey) {
      onFieldChange(apply, coalesceKey)
    } else {
      onCommitChange(apply)
    }
  }

  const handleToggleSlideVisible = (slideIdx: number) => {
    const target = slides[slideIdx]
    if (!target) return
    const nextVisible = target.visible === false
    const visibleCount = slides.filter((s) => s.visible !== false).length
    if (!nextVisible && visibleCount <= 1 && target.visible !== false) {
      onNotify?.('error', tx('Minimal harus ada 1 slide hero yang aktif.', 'At least 1 hero slide must remain visible.'))
      return
    }
    updateSlideAt(slideIdx, (slide) => ({ ...slide, visible: nextVisible }))
  }

  const handleAddSlide = () => {
    if (slides.length >= HERO_SLIDES_MAX) return
    const nextIdx = slides.length
    onCommitChange((prev) => {
      const merged = buildMergedHeroSlideItems(prev)
      if (merged.length >= HERO_SLIDES_MAX) return prev
      return {
        ...prev,
        slideItems: [...merged, newHeroSlide(newSlideLayout, merged)],
      }
    })
    onSelectSlideIndex(nextIdx)
    onNotify?.(
      'info',
      tx(
        'Slide baru ditambahkan dalam keadaan disembunyikan. Isi kontennya lalu aktifkan tampil di beranda.',
        'New slide added in hidden state. Fill its content then enable visibility.',
      ),
    )
  }

  const syncHeroBaseFromSlideZero = (nextHero: HeroSection, first: HeroSlideItem): HeroSection => {
    const synced: HeroSection = {
      ...nextHero,
      headline: first.headline,
      description: first.description,
      primaryCta: first.primaryCta,
      secondaryCta: first.secondaryCta,
    }
    if (first.primaryCtaUrl !== undefined) {
      synced.primaryCtaUrl = first.primaryCtaUrl
    }
    if (first.secondaryCtaUrl !== undefined) {
      synced.secondaryCtaUrl = first.secondaryCtaUrl
    }
    if (first.media) {
      synced.media = first.media
    } else {
      delete synced.media
    }
    return synced
  }

  const moveHeroSlide = (index: number, delta: -1 | 1) => {
    const toIndex = index + delta
    if (toIndex < 0 || toIndex >= slides.length) return
    onCommitChange((prev) => {
      const merged = buildMergedHeroSlideItems(prev)
      if (toIndex < 0 || toIndex >= merged.length) return prev
      const reordered = reorderHeroSlideItems(merged, index, toIndex)
      const nextHero: HeroSection = {
        ...prev,
        slideItems: reordered,
      }
      return reordered[0] ? syncHeroBaseFromSlideZero(nextHero, reordered[0]) : nextHero
    })
    if (safeSlideIndex === index) {
      onSelectSlideIndex(toIndex)
    } else if (index < safeSlideIndex && toIndex >= safeSlideIndex) {
      onSelectSlideIndex(safeSlideIndex - 1)
    } else if (index > safeSlideIndex && toIndex <= safeSlideIndex) {
      onSelectSlideIndex(safeSlideIndex + 1)
    }
  }

  const handleDuplicateSlide = () => {
    if (slides.length >= HERO_SLIDES_MAX) return
    const insertAt = safeSlideIndex + 1
    onCommitChange((prev) => {
      const merged = buildMergedHeroSlideItems(prev)
      if (merged.length >= HERO_SLIDES_MAX) return prev
      const source = merged[safeSlideIndex] ?? merged[0]
      if (!source) return prev
      const cloned: HeroSlideItem = {
        ...structuredClone(source),
        id: generateSafeCmsId('hero-slide'),
        visible: false,
      }
      const nextSlides = [...merged]
      nextSlides.splice(insertAt, 0, cloned)
      return {
        ...prev,
        slideItems: nextSlides,
      }
    })
    onSelectSlideIndex(insertAt)
    onNotify?.(
      'info',
      tx(
        'Slide berhasil diduplikasi dalam keadaan disembunyikan. Silakan tinjau sebelum ditampilkan di beranda.',
        'Slide duplicated in hidden state. Review before showing live.',
      ),
    )
  }

  const handleConfirmDeleteSlide = () => {
    if (pendingDeleteSlideIndex === null) {
      setPendingDeleteSlideIndex(null)
      return
    }
    const targetIdx = pendingDeleteSlideIndex
    const targetSlide = slides[targetIdx]
    if (!targetSlide || isBuiltInHeroSlide(targetSlide)) {
      setPendingDeleteSlideIndex(null)
      return
    }
    const remaining = slides.filter((_, idx) => idx !== targetIdx)
    if (!remaining.some((s) => s.visible !== false)) {
      setPendingDeleteSlideIndex(null)
      onNotify?.('error', tx('Minimal satu slide harus tetap tampil.', 'At least one slide must stay visible.'))
      return
    }
    onCommitChange((prev) => {
      const merged = buildMergedHeroSlideItems(prev)
      const nextSlides = merged.filter((_, idx) => idx !== targetIdx)
      const nextHero: HeroSection = {
        ...prev,
        slideItems: nextSlides,
      }
      return targetIdx === 0 && nextSlides[0]
        ? syncHeroBaseFromSlideZero(nextHero, nextSlides[0])
        : nextHero
    })
    onSelectSlideIndex(Math.max(0, targetIdx - 1))
    setPendingDeleteSlideIndex(null)
  }

  const handleSyncPsychologistCount = async () => {
    if (isSyncingPsychologists) return
    setIsSyncingPsychologists(true)
    setMetricsFeedback(null)
    const baseUrl =
      import.meta.env.VITE_API_URL ||
      (typeof window !== 'undefined' ? window.location.origin : '')
    const headers = getActiveAuthHeaders()

    try {
      let activeCount: number | null = null
      const res = await fetch(`${baseUrl}/api/admin/psychologists?status=active&limit=100`, {
        headers,
      })

      if (res.ok) {
        const json = (await res.json().catch(() => ({}))) as {
          total?: number
          psychologists?: Array<{ status?: string }>
        }
        if (Array.isArray(json.psychologists)) {
          const activeItems = json.psychologists.filter(
            (p) => p?.status === undefined || p.status === 'active',
          )
          const hasInactive = json.psychologists.some(
            (p) => p?.status !== undefined && p.status !== 'active',
          )
          activeCount = hasInactive
            ? activeItems.length
            : typeof json.total === 'number'
              ? json.total
              : activeItems.length
        } else if (typeof json.total === 'number') {
          activeCount = json.total
        }
      } else if (res.status === 403) {
        const statsRes = await fetch(`${baseUrl}/api/admin/overview/stats`, { headers })
        if (statsRes.ok) {
          const statsJson = (await statsRes.json().catch(() => ({}))) as {
            data?: { psychologists?: { active?: number } }
          }
          if (typeof statsJson?.data?.psychologists?.active === 'number') {
            activeCount = statsJson.data.psychologists.active
          }
        }
      } else {
        const errJson = (await res.json().catch(() => ({}))) as { message?: string }
        throw new Error(
          errJson.message ||
            tx(
              `Gagal menyinkronkan psikolog aktif (${res.status}).`,
              `Failed to sync active psychologists (${res.status}).`,
            ),
        )
      }

      if (activeCount === null || !Number.isFinite(activeCount)) {
        throw new Error(
          tx(
            'Data jumlah psikolog aktif tidak tersedia dari server.',
            'Active psychologist count was not returned by the server.',
          ),
        )
      }

      const formattedCount = String(activeCount)
      onCommitChange((prev) => {
        const hasIdMatch = prev.items.some((item) => item.id === 'psychologist-count')
        return {
          ...prev,
          items: prev.items.map((item, idx) => {
            const isTarget = hasIdMatch
              ? item.id === 'psychologist-count'
              : idx === 1 || item.title.id.toLowerCase().includes('psikolog')
            if (!isTarget) return item
            return {
              ...item,
              description: { id: formattedCount, en: formattedCount },
            }
          }),
        }
      })

      const successMsg = tx(
        `Berhasil menyinkronkan jumlah psikolog aktif dari database: ${formattedCount} psikolog.`,
        `Synced active psychologists from database: ${formattedCount} psychologists.`,
      )
      setMetricsFeedback({ tone: 'success', text: successMsg })
      onNotify?.('success', successMsg)
    } catch (err) {
      const errorMsg =
        err instanceof Error
          ? err.message
          : tx(
              'Gagal menghubungi server untuk sinkronisasi jumlah psikolog.',
              'Unable to contact server to sync psychologist count.',
            )
      setMetricsFeedback({ tone: 'error', text: errorMsg })
      onNotify?.('error', errorMsg)
    } finally {
      setIsSyncingPsychologists(false)
    }
  }

  const applySessionMilestonePreset = (milestone: string) => {
    setMetricsFeedback(null)
    onCommitChange((prev) => {
      const hasIdMatch = prev.items.some((item) => item.id === 'sessions-delivered')
      return {
        ...prev,
        items: prev.items.map((item, idx) => {
          const isTarget = hasIdMatch
            ? item.id === 'sessions-delivered'
            : idx === 0 || item.title.id.toLowerCase().includes('sesi')
          if (!isTarget) return item
          return {
            ...item,
            description: { id: milestone, en: milestone.replace('.', ',') },
          }
        }),
      }
    })
    const msg = tx(
      `Metrik sesi terlaksana diperbarui menjadi ${milestone}.`,
      `Sessions delivered metric updated to ${milestone.replace('.', ',')}.`,
    )
    setMetricsFeedback({ tone: 'success', text: msg })
    onNotify?.('success', msg)
  }

  const handleConfirmResetMetrics = () => {
    setResetMetricsConfirmOpen(false)
    setMetricsFeedback(null)
    onCommitChange((prev) => ({
      ...prev,
      items: createOfficialTrustMetrics(),
    }))
    const msg = tx(
      '4 angka Trust Metrics resmi (3.000+, 18, 5,0, 53) berhasil dipulihkan.',
      'Official 4 Trust Metrics (3,000+, 18, 5.0, 53) restored.',
    )
    setMetricsFeedback({ tone: 'success', text: msg })
    onNotify?.('success', msg)
  }

  const campaigns: HeroCampaigns = section.campaigns ?? createDefaultHeroCampaigns()
  const updateCampaigns = (
    updater: (prev: HeroCampaigns) => HeroCampaigns,
    coalesceKey?: string,
  ) => {
    const apply = (prev: HeroSection): HeroSection => ({
      ...prev,
      campaigns: updater(prev.campaigns ?? createDefaultHeroCampaigns()),
    })
    if (coalesceKey) {
      onFieldChange(apply, coalesceKey)
    } else {
      onCommitChange(apply)
    }
  }

  const updateHeroCopyAndSlideZero = (
    patch: Partial<
      Pick<
        HeroSection,
        'headline' | 'description' | 'primaryCta' | 'primaryCtaUrl' | 'secondaryCta' | 'secondaryCtaUrl'
      >
    >,
    coalesceKey: string,
  ) => {
    onFieldChange((prev) => {
      const mergedSlides = buildMergedHeroSlideItems(prev)
      if (mergedSlides[0]) {
        mergedSlides[0] = {
          ...mergedSlides[0],
          ...patch,
        }
      }
      return {
        ...prev,
        ...patch,
        slideItems: mergedSlides,
      }
    }, coalesceKey)
  }

  const stepList = activeSlide.steps ?? []
  const chipList = activeSlide.chips ?? []

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label={tx('Sub-bagian Hero', 'Hero sub-sections')}
        className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900"
      >
        {SUB_TABS.map((tab) => {
          const active = activeSubTab === tab.id
          const errCount = countTabIssues(tab.id)
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSubTabChange(tab.id)}
              className={cn(
                'relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500',
                active
                  ? 'text-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
              )}
            >
              {active && (
                <motion.span
                  layoutId="hero-editor-subtab-pill"
                  transition={prefersReducedMotion ? { duration: 0 } : INTERACTIVE_SPRING}
                  className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-slate-800"
                />
              )}
              <span className="relative z-10">{isEn ? tab.labelEn : tab.labelId}</span>
              {errCount > 0 && (
                <Badge
                  variant="outline"
                  className="relative z-10 h-4 border-rose-300 bg-rose-50 px-1 text-[10px] tabular-nums text-rose-700"
                >
                  {errCount}
                </Badge>
              )}
            </button>
          )
        })}
      </div>

      {activeSubTab === 'copy' && (
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
          <BilingualField
            label={tx('Eyebrow (Label Atas)', 'Eyebrow Label')}
            fieldId="hero.eyebrow"
            value={section.eyebrow ?? { id: '', en: '' }}
            optional
            localeMode={localeMode}
            error={issueLookup.getFieldError('hero', 'eyebrow')}
            onChange={(next) =>
              onFieldChange((prev) => ({ ...prev, eyebrow: next }), 'hero.eyebrow')
            }
          />
          <BilingualField
            label={tx('Headline Utama Hero', 'Hero Main Headline')}
            fieldId="hero.headline"
            value={section.headline}
            localeMode={localeMode}
            error={issueLookup.getFieldError('hero', 'headline')}
            onChange={(next) =>
              updateHeroCopyAndSlideZero({ headline: next }, 'hero.headline')
            }
          />
          <BilingualField
            label={tx('Deskripsi Hero', 'Hero Description')}
            fieldId="hero.description"
            value={section.description}
            multiline
            localeMode={localeMode}
            error={issueLookup.getFieldError('hero', 'description')}
            onChange={(next) =>
              updateHeroCopyAndSlideZero({ description: next }, 'hero.description')
            }
          />

          <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/40">
            <BilingualField
              label={tx('Teks Tombol Utama (Primary CTA)', 'Primary CTA Label')}
              fieldId="hero.primaryCta"
              value={section.primaryCta}
              localeMode={localeMode}
              error={issueLookup.getFieldError('hero', 'primaryCta')}
              onChange={(next) =>
                updateHeroCopyAndSlideZero({ primaryCta: next }, 'hero.primaryCta')
              }
            />
            <CmsUrlField
              label={tx('URL Tombol Utama', 'Primary CTA URL')}
              fieldId="hero.primaryCtaUrl"
              value={section.primaryCtaUrl ?? ''}
              optional
              error={asFieldError(issueLookup.getFieldError('hero', 'primaryCtaUrl'))}
              onChange={(nextVal) =>
                updateHeroCopyAndSlideZero({ primaryCtaUrl: nextVal }, 'hero.primaryCtaUrl')
              }
            />
          </div>

          <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/40">
            <BilingualField
              label={tx('Teks Tombol Sekunder (Secondary CTA)', 'Secondary CTA Label')}
              fieldId="hero.secondaryCta"
              value={section.secondaryCta}
              localeMode={localeMode}
              error={issueLookup.getFieldError('hero', 'secondaryCta')}
              onChange={(next) =>
                updateHeroCopyAndSlideZero({ secondaryCta: next }, 'hero.secondaryCta')
              }
            />
            <CmsUrlField
              label={tx('URL Tombol Sekunder', 'Secondary CTA URL')}
              fieldId="hero.secondaryCtaUrl"
              value={section.secondaryCtaUrl ?? ''}
              optional
              error={asFieldError(issueLookup.getFieldError('hero', 'secondaryCtaUrl'))}
              onChange={(nextVal) =>
                updateHeroCopyAndSlideZero({ secondaryCtaUrl: nextVal }, 'hero.secondaryCtaUrl')
              }
            />
          </div>

          <MediaPickerField
            label={tx('Foto / Video Banner Cadangan Hero', 'Hero Fallback Banner Media')}
            fieldId="hero.media"
            value={section.media}
            localeMode={localeMode}
            allowVideo
            aspectHint="16:11 (1600×901)"
            error={asFieldError(issueLookup.getFieldError('hero', 'media'))}
            onUpload={(file) =>
              onUploadMedia(file, {
                slug: 'hero-fallback-banner',
                allowVideo: true,
                altId: section.media?.alt?.id,
                altEn: section.media?.alt?.en,
              })
            }
            onChange={(nextMedia) =>
              onCommitChange((prev) => {
                const updated = { ...prev }
                if (nextMedia) updated.media = nextMedia
                else delete updated.media
                return updated
              })
            }
          />
        </div>
      )}

      {activeSubTab === 'slides' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Pilih Slide Hero', 'Select Hero Slide')}
                </p>
                <Badge variant="outline" className="tabular-nums">
                  {slides.length} / {HERO_SLIDES_MAX}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label={tx('Desain slide baru', 'New slide layout')}
                  value={newSlideLayout}
                  onChange={(e) => setNewSlideLayout(e.target.value as HeroSlideLayout)}
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {(Object.keys(HERO_SLIDE_LAYOUT_LABELS) as HeroSlideLayout[]).map((layout) => (
                    <option key={layout} value={layout}>
                      {HERO_SLIDE_LAYOUT_LABELS[layout]}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1"
                  disabled={slides.length >= HERO_SLIDES_MAX}
                  onClick={handleAddSlide}
                >
                  <Plus className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{tx('Tambah Slide', 'Add Slide')}</span>
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {slides.map((slide, idx) => {
                const isSelected = idx === safeSlideIndex
                const slideTitle = slide.tabLabel?.id || heroDesignName(slide.layout ?? 'practice')
                const isSlideVisible = slide.visible !== false
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => onSelectSlideIndex(idx)}
                    aria-pressed={isSelected}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500',
                      isSelected
                        ? 'border-navy-700 bg-navy-700 text-white dark:border-gold-500 dark:bg-gold-500 dark:text-navy-950'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
                      !isSlideVisible && !isSelected && 'opacity-65',
                    )}
                  >
                    <span className="tabular-nums font-bold">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {' '}
                    <span>{slideTitle}</span>
                    {!isSlideVisible && (
                      <EyeOff className="size-3 shrink-0 opacity-75" strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          <div
            data-cms-field={`hero.${slidePrefix}`}
            className="space-y-5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 min-w-7 items-center justify-center rounded-md bg-slate-100 px-2 text-xs font-bold tabular-nums text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                  {String(safeSlideIndex + 1).padStart(2, '0')}
                </span>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {activeSlide.tabLabel?.[isEn ? 'en' : 'id'] ||
                    heroDesignName(activeSlide.layout ?? 'practice')}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800/60">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1 px-2 text-xs"
                    disabled={safeSlideIndex === 0}
                    aria-label={tx('Geser slide ke kiri', 'Move slide left')}
                    onClick={() => moveHeroSlide(safeSlideIndex, -1)}
                  >
                    <ArrowLeft className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span className="hidden sm:inline">{tx('Kiri', 'Left')}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1 px-2 text-xs"
                    disabled={safeSlideIndex === slides.length - 1}
                    aria-label={tx('Geser slide ke kanan', 'Move slide right')}
                    onClick={() => moveHeroSlide(safeSlideIndex, 1)}
                  >
                    <span className="hidden sm:inline">{tx('Kanan', 'Right')}</span>
                    <ArrowRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  disabled={slides.length >= HERO_SLIDES_MAX}
                  onClick={handleDuplicateSlide}
                >
                  <Copy className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{tx('Duplikat Slide', 'Duplicate Slide')}</span>
                </Button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={activeSlide.visible !== false}
                  onClick={() => handleToggleSlideVisible(safeSlideIndex)}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500',
                    activeSlide.visible !== false
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-slate-100 text-slate-600',
                  )}
                >
                  {activeSlide.visible !== false ? (
                    <Eye className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <EyeOff className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{tx('Tampilkan Slide', 'Show Slide')}</span>
                </button>

                {!isBuiltInHeroSlide(activeSlide) && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    onClick={() => setPendingDeleteSlideIndex(safeSlideIndex)}
                  >
                    <Trash2 className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{tx('Hapus Slide', 'Delete Slide')}</span>
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hero-slide-layout" className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {tx('Template Desain Slide', 'Slide Layout Template')}
              </Label>
              <select
                id="hero-slide-layout"
                value={activeSlide.layout ?? 'practice'}
                onChange={(e) =>
                  updateSlideAt(safeSlideIndex, (slide) => ({
                    ...slide,
                    layout: e.target.value as HeroSlideLayout,
                  }))
                }
                className="flex h-9 w-full rounded-md border border-slate-200 bg-white px-3 py-1 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {(Object.keys(HERO_SLIDE_LAYOUT_LABELS) as HeroSlideLayout[]).map((layout) => (
                  <option key={layout} value={layout}>
                    {HERO_SLIDE_LAYOUT_LABELS[layout]}
                  </option>
                ))}
              </select>
            </div>

            <BilingualField
              label={tx('Label Tab Slide', 'Slide Tab Label')}
              fieldId={`hero.${slidePrefix}.tabLabel`}
              value={activeSlide.tabLabel ?? { id: '', en: '' }}
              optional
              localeMode={localeMode}
              error={issueLookup.getFieldError('hero', `${slidePrefix}.tabLabel`)}
              onChange={(next) =>
                updateSlideAt(
                  safeSlideIndex,
                  (slide) => ({ ...slide, tabLabel: next }),
                  `hero.${slidePrefix}.tabLabel`,
                )
              }
            />

            <BilingualField
              label={tx('Tag / Kicker Slide', 'Slide Tag / Kicker')}
              fieldId={`hero.${slidePrefix}.tag`}
              value={activeSlide.tag}
              localeMode={localeMode}
              error={issueLookup.getFieldError('hero', `${slidePrefix}.tag`)}
              onChange={(next) =>
                updateSlideAt(
                  safeSlideIndex,
                  (slide) => ({ ...slide, tag: next }),
                  `hero.${slidePrefix}.tag`,
                )
              }
            />

            <BilingualField
              label={tx('Headline Slide', 'Slide Headline')}
              fieldId={`hero.${slidePrefix}.headline`}
              value={activeSlide.headline}
              localeMode={localeMode}
              helperText={tx(
                'Gunakan **teks** untuk menyorot frasa dengan warna emas.',
                'Wrap phrases in **text** to highlight them in gold.',
              )}
              error={issueLookup.getFieldError('hero', `${slidePrefix}.headline`)}
              onChange={(next) =>
                updateSlideAt(
                  safeSlideIndex,
                  (slide) => ({ ...slide, headline: next }),
                  `hero.${slidePrefix}.headline`,
                )
              }
            />

            <BilingualField
              label={tx('Deskripsi Slide', 'Slide Description')}
              fieldId={`hero.${slidePrefix}.description`}
              value={activeSlide.description}
              multiline
              localeMode={localeMode}
              error={issueLookup.getFieldError('hero', `${slidePrefix}.description`)}
              onChange={(next) =>
                updateSlideAt(
                  safeSlideIndex,
                  (slide) => ({ ...slide, description: next }),
                  `hero.${slidePrefix}.description`,
                )
              }
            />

            <div className="space-y-4">
              {((activeSlide.layout ?? 'practice') === 'practice' ||
                activeSlide.layout === 'pet-garden') && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-900/40">
                  <HeroSlideIconPicker
                    label={
                      activeSlide.layout === 'pet-garden'
                        ? tx(
                            `Ikon Catatan Slide ${safeSlideIndex + 1}`,
                            `Slide ${safeSlideIndex + 1} Note Icon`,
                          )
                        : tx(
                            `Ikon Lokasi Slide ${safeSlideIndex + 1}`,
                            `Slide ${safeSlideIndex + 1} Location Icon`,
                          )
                    }
                    ariaLabel={
                      activeSlide.layout === 'pet-garden'
                        ? tx(
                            `Ikon catatan slide ${safeSlideIndex + 1}`,
                            `Slide ${safeSlideIndex + 1} note icon`,
                          )
                        : tx(
                            `Ikon lokasi slide ${safeSlideIndex + 1}`,
                            `Slide ${safeSlideIndex + 1} location icon`,
                          )
                    }
                    value={
                      activeSlide.detailIcon ??
                      getDefaultDetailIcon(activeSlide.layout ?? 'practice')
                    }
                    onChange={(icon) =>
                      updateSlideAt(safeSlideIndex, (slide) => ({
                        ...slide,
                        detailIcon: icon,
                      }))
                    }
                  />
                </div>
              )}

              {(activeSlide.layout === 'big10' ||
                activeSlide.layout === 'scientific-brief' ||
                activeSlide.layout === 'wisdom-ella') && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-900/40">
                  <HeroSlideIconPicker
                    label={tx(
                      `Ikon Pil / Badge Visual Slide ${safeSlideIndex + 1}`,
                      `Slide ${safeSlideIndex + 1} Pill / Badge Icon`,
                    )}
                    ariaLabel={tx(
                      `Ikon pil visual slide ${safeSlideIndex + 1}`,
                      `Slide ${safeSlideIndex + 1} pill icon`,
                    )}
                    value={activeSlide.pillIcon ?? getDefaultPillIcon()}
                    onChange={(icon) =>
                      updateSlideAt(safeSlideIndex, (slide) => ({
                        ...slide,
                        pillIcon: icon,
                      }))
                    }
                  />
                </div>
              )}

              <div className="grid gap-4 @[34rem]/editor:grid-cols-2">
                <BilingualField
                  label={tx('Info Lokasi (Opsional)', 'Location Info')}
                  fieldId={`hero.${slidePrefix}.location`}
                  value={activeSlide.location ?? { id: '', en: '' }}
                  optional
                  localeMode={localeMode}
                  error={issueLookup.getFieldError('hero', `${slidePrefix}.location`)}
                  onChange={(next) =>
                    updateSlideAt(
                      safeSlideIndex,
                      (slide) => ({ ...slide, location: next }),
                      `hero.${slidePrefix}.location`,
                    )
                  }
                />
                <BilingualField
                  label={tx('Catatan Tambahan (Opsional)', 'Additional Note')}
                  fieldId={`hero.${slidePrefix}.note`}
                  value={activeSlide.note ?? { id: '', en: '' }}
                  optional
                  localeMode={localeMode}
                  error={issueLookup.getFieldError('hero', `${slidePrefix}.note`)}
                  onChange={(next) =>
                    updateSlideAt(
                      safeSlideIndex,
                      (slide) => ({ ...slide, note: next }),
                      `hero.${slidePrefix}.note`,
                    )
                  }
                />
              </div>
            </div>

            <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/40">
              <BilingualField
                label={tx('Teks Tombol Utama Slide', 'Slide Primary CTA')}
                fieldId={`hero.${slidePrefix}.primaryCta`}
                value={activeSlide.primaryCta}
                localeMode={localeMode}
                error={issueLookup.getFieldError('hero', `${slidePrefix}.primaryCta`)}
                onChange={(next) =>
                  updateSlideAt(
                    safeSlideIndex,
                    (slide) => ({ ...slide, primaryCta: next }),
                    `hero.${slidePrefix}.primaryCta`,
                  )
                }
              />
              <CmsUrlField
                label={tx('URL Tombol Utama Slide', 'Slide Primary CTA URL')}
                fieldId={`hero.${slidePrefix}.primaryCtaUrl`}
                value={activeSlide.primaryCtaUrl ?? ''}
                optional
                error={asFieldError(
                  issueLookup.getFieldError('hero', `${slidePrefix}.primaryCtaUrl`),
                )}
                onChange={(nextVal) =>
                  updateSlideAt(
                    safeSlideIndex,
                    (slide) => ({ ...slide, primaryCtaUrl: nextVal }),
                    `hero.${slidePrefix}.primaryCtaUrl`,
                  )
                }
              />
              <BilingualField
                label={tx('Teks Tombol Sekunder Slide', 'Slide Secondary CTA')}
                fieldId={`hero.${slidePrefix}.secondaryCta`}
                value={activeSlide.secondaryCta}
                localeMode={localeMode}
                error={issueLookup.getFieldError('hero', `${slidePrefix}.secondaryCta`)}
                onChange={(next) =>
                  updateSlideAt(
                    safeSlideIndex,
                    (slide) => ({ ...slide, secondaryCta: next }),
                    `hero.${slidePrefix}.secondaryCta`,
                  )
                }
              />
              <CmsUrlField
                label={tx('URL Tombol Sekunder Slide', 'Slide Secondary CTA URL')}
                fieldId={`hero.${slidePrefix}.secondaryCtaUrl`}
                value={activeSlide.secondaryCtaUrl ?? ''}
                optional
                error={asFieldError(
                  issueLookup.getFieldError('hero', `${slidePrefix}.secondaryCtaUrl`),
                )}
                onChange={(nextVal) =>
                  updateSlideAt(
                    safeSlideIndex,
                    (slide) => ({ ...slide, secondaryCtaUrl: nextVal }),
                    `hero.${slidePrefix}.secondaryCtaUrl`,
                  )
                }
              />
            </div>

            <MediaPickerField
              label={tx('Foto / Video Utama Slide (ID / Default)', 'Slide Primary Photo / Video (ID / Default)')}
              fieldId={`hero.${slidePrefix}.media`}
              value={activeSlide.media}
              localeMode={localeMode}
              allowVideo
              aspectHint="16:11"
              error={asFieldError(issueLookup.getFieldError('hero', `${slidePrefix}.media`))}
              onUpload={(file) =>
                onUploadMedia(file, {
                  slug: `hero-slide-${safeSlideIndex + 1}`,
                  allowVideo: true,
                  altId: activeSlide.media?.alt?.id,
                  altEn: activeSlide.media?.alt?.en,
                })
              }
              onChange={(nextMedia) =>
                updateSlideAt(safeSlideIndex, (slide) => {
                  const updated = { ...slide }
                  if (nextMedia) updated.media = nextMedia
                  else delete updated.media
                  return updated
                })
              }
            />

            {/* Bilingual Steps (0..5) */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {tx('Kartu Langkah (Steps)', 'Step Cards')}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tx('Maksimal 5 langkah interaktif untuk slide Big 10 / panduan.', 'Up to 5 interactive steps.')}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={stepList.length >= 5}
                  onClick={() =>
                    updateSlideAt(safeSlideIndex, (slide) => ({
                      ...slide,
                      steps: [...(slide.steps ?? []), { id: '', en: '' }],
                    }))
                  }
                >
                  <Plus className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Tambah Langkah</span>
                </Button>
              </div>

              {stepList.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900">
                  Belum ada kartu langkah. Klik &quot;Tambah Langkah&quot; bila ingin menampilkan langkah pada slide ini.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {stepList.map((step, stepIdx) => {
                    const num = String(stepIdx + 1).padStart(2, '0')
                    return (
                      <div
                        key={`step-${stepIdx}`}
                        className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span className="tabular-nums text-xs font-bold text-slate-500">
                            #{num}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                            aria-label={`Hapus langkah ${stepIdx + 1}`}
                            onClick={() =>
                              updateSlideAt(safeSlideIndex, (slide) => ({
                                ...slide,
                                steps: (slide.steps ?? []).filter((_, idx) => idx !== stepIdx),
                              }))
                            }
                          >
                            <Trash2 className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span>{tx('Hapus', 'Remove')}</span>
                          </Button>
                        </div>
                        <div className="grid gap-2.5 @[30rem]/editor:grid-cols-2">
                          <div>
                            <Label
                              htmlFor={`hero-step-${safeSlideIndex}-${stepIdx}-id`}
                              className="text-xs font-semibold text-slate-600"
                            >
                              Teks Langkah {num} (ID)
                            </Label>
                            <Input
                              id={`hero-step-${safeSlideIndex}-${stepIdx}-id`}
                              aria-label={`Teks Langkah ${num} (ID)`}
                              data-cms-field={`hero.${slidePrefix}.steps.${stepIdx}.id`}
                              value={step.id}
                              onChange={(e) => {
                                const val = e.target.value
                                updateSlideAt(
                                  safeSlideIndex,
                                  (slide) => ({
                                    ...slide,
                                    steps: (slide.steps ?? []).map((item, idx) =>
                                      idx === stepIdx ? { ...item, id: val } : item,
                                    ),
                                  }),
                                  `hero.${slidePrefix}.steps.${stepIdx}.id`,
                                )
                              }}
                              className="mt-1"
                            />
                          </div>
                          <div>
                            <Label
                              htmlFor={`hero-step-${safeSlideIndex}-${stepIdx}-en`}
                              className="text-xs font-semibold text-slate-600"
                            >
                              Step {num} Label (EN)
                            </Label>
                            <Input
                              id={`hero-step-${safeSlideIndex}-${stepIdx}-en`}
                              aria-label={`Step ${num} Label (EN)`}
                              data-cms-field={`hero.${slidePrefix}.steps.${stepIdx}.en`}
                              value={step.en}
                              onChange={(e) => {
                                const val = e.target.value
                                updateSlideAt(
                                  safeSlideIndex,
                                  (slide) => ({
                                    ...slide,
                                    steps: (slide.steps ?? []).map((item, idx) =>
                                      idx === stepIdx ? { ...item, en: val } : item,
                                    ),
                                  }),
                                  `hero.${slidePrefix}.steps.${stepIdx}.en`,
                                )
                              }}
                              className="mt-1"
                            />
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Chips (0..6) */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {tx('Chip Topik / Edisi (Chips)', 'Topic / Edition Chips')}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tx('Maksimal 6 label singkat (mis. edisi Scientific Brief).', 'Up to 6 short labels.')}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={chipList.length >= 6}
                  onClick={() =>
                    updateSlideAt(safeSlideIndex, (slide) => ({
                      ...slide,
                      chips: [...(slide.chips ?? []), ''],
                    }))
                  }
                >
                  <Plus className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{tx('Tambah Chip', 'Add Chip')}</span>
                </Button>
              </div>
              {chipList.length > 0 && (
                <div className="space-y-2">
                  {chipList.map((chip, chipIdx) => (
                    <div key={`chip-${chipIdx}`} className="flex items-center gap-2">
                      <Input
                        aria-label={`Chip ${chipIdx + 1}`}
                        data-cms-field={`hero.${slidePrefix}.chips.${chipIdx}`}
                        maxLength={80}
                        value={chip}
                        onChange={(e) => {
                          const val = e.target.value
                          updateSlideAt(
                            safeSlideIndex,
                            (slide) => ({
                              ...slide,
                              chips: (slide.chips ?? []).map((item, idx) =>
                                idx === chipIdx ? val : item,
                              ),
                            }),
                            `hero.${slidePrefix}.chips.${chipIdx}`,
                          )
                        }}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8 shrink-0 text-rose-600 hover:bg-rose-50"
                        aria-label={tx(`Hapus chip ${chipIdx + 1}`, `Remove chip ${chipIdx + 1}`)}
                        onClick={() =>
                          updateSlideAt(safeSlideIndex, (slide) => ({
                            ...slide,
                            chips: (slide.chips ?? []).filter((_, idx) => idx !== chipIdx),
                          }))
                        }
                      >
                        <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <HeroSlideElementsEditor
              key={activeSlide.id || safeSlideIndex}
              slide={activeSlide}
              localeMode={localeMode}
              onChange={(updater) => updateSlideAt(safeSlideIndex, updater)}
              onCoalescedChange={(nextSlide, coalesceKey) =>
                updateSlideAt(safeSlideIndex, () => nextSlide, coalesceKey)
              }
              upload={(file, name) =>
                onUploadMedia(file, {
                  slug: `hero-slide-${safeSlideIndex + 1}-${name.toLowerCase()}`,
                  allowVideo: true,
                  altId: `Media slide ${safeSlideIndex + 1}`,
                  altEn: `Hero slide ${safeSlideIndex + 1} media`,
                })
              }
            />
          </div>
        </div>
      )}

      {activeSubTab === 'campaigns' && (
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
          <div
            role="note"
            className="flex items-start gap-3 rounded-xl border border-navy-200 bg-navy-50/70 p-4 text-xs text-navy-900 dark:border-navy-800 dark:bg-navy-950/40 dark:text-slate-200"
          >
            <Info className="mt-0.5 size-4 shrink-0 text-navy-700 dark:text-gold-400" strokeWidth={1.75} aria-hidden="true" />
            <div className="space-y-1.5 leading-relaxed">
              <p className="font-semibold">
                {tx(
                  'Kartu program aktif di beranda dikelola melalui Produk Featured, dan visibilitas floating dock dikelola melalui Pengaturan Situs.',
                  'Live campaign cards on the homepage are governed by Featured Products, and floating dock visibility is governed by Site Settings.',
                )}
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                {tx(
                  'Daftar kartu di bawah ini berfungsi sebagai konfigurasi cadangan (fallback) apabila produk featured aktif belum tersedia. Eyebrow, deskripsi, dan sakelar tampil strip tetap diatur dari sini.',
                  'Card entries below serve as fallback configuration when active featured products are unavailable. Strip eyebrow, description, and strip visibility toggle remain controlled here.',
                )}
              </p>
              <div className="flex flex-wrap gap-3 pt-0.5 font-semibold">
                <Link
                  to="/dashboard/featured-products"
                  className="inline-flex items-center gap-1 rounded-xs text-navy-700 underline underline-offset-2 hover:text-navy-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:text-gold-400"
                >
                  {tx('Kelola Produk Featured →', 'Manage Featured Products →')}
                </Link>
                <Link
                  to="/dashboard/site-settings"
                  className="inline-flex items-center gap-1 rounded-xs text-navy-700 underline underline-offset-2 hover:text-navy-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:text-gold-400"
                >
                  {tx('Kelola Pengaturan Situs →', 'Manage Site Settings →')}
                </Link>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={campaigns.visible !== false}
              onClick={() =>
                updateCampaigns((prev) => ({
                  ...prev,
                  visible: prev.visible === false,
                }))
              }
              className={cn(
                'inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500',
                campaigns.visible !== false
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-slate-100 text-slate-600',
              )}
            >
              {campaigns.visible !== false ? (
                <Eye className="size-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <EyeOff className="size-4" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{tx('Tampilkan Strip Program', 'Show Campaign Strip')}</span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={campaigns.showFloatingDock !== false}
              onClick={() =>
                updateCampaigns((prev) => ({
                  ...prev,
                  showFloatingDock: prev.showFloatingDock === false,
                }))
              }
              className={cn(
                'inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500',
                campaigns.showFloatingDock !== false
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-slate-100 text-slate-600',
              )}
            >
              {campaigns.showFloatingDock !== false ? (
                <Eye className="size-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <EyeOff className="size-4" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{tx('Tampilkan Floating Dock', 'Show Floating Dock')}</span>
            </button>
          </div>

          <BilingualField
            label={tx('Eyebrow Strip Program', 'Campaign Strip Eyebrow')}
            fieldId="hero.campaigns.eyebrow"
            value={campaigns.eyebrow}
            localeMode={localeMode}
            error={issueLookup.getFieldError('hero', 'campaigns.eyebrow')}
            onChange={(next) =>
              updateCampaigns((prev) => ({ ...prev, eyebrow: next }), 'hero.campaigns.eyebrow')
            }
          />
          <BilingualField
            label={tx('Deskripsi Strip Program', 'Campaign Strip Description')}
            fieldId="hero.campaigns.description"
            value={campaigns.description}
            multiline
            localeMode={localeMode}
            error={issueLookup.getFieldError('hero', 'campaigns.description')}
            onChange={(next) =>
              updateCampaigns(
                (prev) => ({ ...prev, description: next }),
                'hero.campaigns.description',
              )
            }
          />

          <RepeaterList
            title={tx('Kartu Program Unggulan', 'Featured Campaign Cards')}
            description={tx('Maksimal 6 kartu akses cepat di bawah Hero.', 'Up to 6 quick-access cards below the Hero.')}
            items={campaigns.cards}
            minItems={0}
            maxItems={6}
            fieldIdPrefix="hero.campaigns.cards"
            addLabel={tx('Tambah Kartu Program', 'Add Campaign Card')}
            getItemSummary={(card) => card.title[isEn ? 'en' : 'id'] || card.id}
            onAdd={() =>
              updateCampaigns((prev) => ({
                ...prev,
                cards: [
                  ...prev.cards,
                  {
                    id: generateSafeCmsId('campaign-card'),
                    visible: true,
                    theme: 'gold',
                    icon: 'sparkles',
                    badge: { id: 'Program Baru', en: 'New Program' },
                    title: { id: 'Judul Program', en: 'Program Title' },
                    description: { id: 'Deskripsi singkat program.', en: 'Short program summary.' },
                    cta: { id: 'Pelajari Lebih Lanjut', en: 'Learn More' },
                    url: '/services',
                  },
                ],
              }))
            }
            onDuplicate={(idx) =>
              updateCampaigns((prev) => {
                const source = prev.cards[idx]
                if (!source || prev.cards.length >= 6) return prev
                const cloned = {
                  ...structuredClone(source),
                  id: generateSafeCmsId('campaign-card'),
                }
                const nextCards = [...prev.cards]
                nextCards.splice(idx + 1, 0, cloned)
                return { ...prev, cards: reindexPositions(nextCards) }
              })
            }
            onReorder={(nextCards) =>
              updateCampaigns((prev) => ({ ...prev, cards: nextCards }))
            }
            onRemove={(_card, idx) =>
              updateCampaigns((prev) => ({
                ...prev,
                cards: prev.cards.filter((_, i) => i !== idx),
              }))
            }
            renderItem={(card, idx) => (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={card.visible !== false}
                    onClick={() =>
                      updateCampaigns((prev) => ({
                        ...prev,
                        cards: prev.cards.map((c, i) =>
                          i === idx ? { ...c, visible: c.visible === false } : c,
                        ),
                      }))
                    }
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500',
                      card.visible !== false
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-slate-100 text-slate-600',
                    )}
                  >
                    <span>{tx('Tampil', 'Visible')}</span>
                  </button>

                  <select
                    aria-label={tx(`Tema kartu ${idx + 1}`, `Card ${idx + 1} theme`)}
                    value={card.theme ?? 'gold'}
                    onChange={(e) =>
                      updateCampaigns((prev) => ({
                        ...prev,
                        cards: prev.cards.map((c, i) =>
                          i === idx ? { ...c, theme: e.target.value as HeroCampaignTheme } : c,
                        ),
                      }))
                    }
                    className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800"
                  >
                    <option value="gold">Gold</option>
                    <option value="navy">Navy</option>
                    <option value="blue">Blue</option>
                    <option value="emerald">Emerald</option>
                  </select>

                  <select
                    aria-label={tx(`Ikon kartu ${idx + 1}`, `Card ${idx + 1} icon`)}
                    value={card.icon ?? 'gift'}
                    onChange={(e) =>
                      updateCampaigns((prev) => ({
                        ...prev,
                        cards: prev.cards.map((c, i) =>
                          i === idx ? { ...c, icon: e.target.value as HeroCampaignIcon } : c,
                        ),
                      }))
                    }
                    className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800"
                  >
                    <option value="gift">Gift</option>
                    <option value="calendar">Calendar</option>
                    <option value="clipboard">Clipboard</option>
                    <option value="sparkles">Sparkles</option>
                    <option value="shield">Shield</option>
                    <option value="message">Message</option>
                  </select>
                </div>

                <BilingualField
                  label={tx('Badge Kartu', 'Card Badge')}
                  fieldId={`hero.campaigns.cards.${idx}.badge`}
                  value={card.badge}
                  localeMode={localeMode}
                  error={issueLookup.getFieldError('hero', `campaigns.cards.${idx}.badge`)}
                  onChange={(next) =>
                    updateCampaigns(
                      (prev) => ({
                        ...prev,
                        cards: prev.cards.map((c, i) => (i === idx ? { ...c, badge: next } : c)),
                      }),
                      `hero.campaigns.cards.${idx}.badge`,
                    )
                  }
                />
                <BilingualField
                  label={tx('Judul Kartu', 'Card Title')}
                  fieldId={`hero.campaigns.cards.${idx}.title`}
                  value={card.title}
                  localeMode={localeMode}
                  error={issueLookup.getFieldError('hero', `campaigns.cards.${idx}.title`)}
                  onChange={(next) =>
                    updateCampaigns(
                      (prev) => ({
                        ...prev,
                        cards: prev.cards.map((c, i) => (i === idx ? { ...c, title: next } : c)),
                      }),
                      `hero.campaigns.cards.${idx}.title`,
                    )
                  }
                />
                <BilingualField
                  label={tx('Deskripsi Kartu', 'Card Description')}
                  fieldId={`hero.campaigns.cards.${idx}.description`}
                  value={card.description}
                  multiline
                  localeMode={localeMode}
                  error={issueLookup.getFieldError('hero', `campaigns.cards.${idx}.description`)}
                  onChange={(next) =>
                    updateCampaigns(
                      (prev) => ({
                        ...prev,
                        cards: prev.cards.map((c, i) =>
                          i === idx ? { ...c, description: next } : c,
                        ),
                      }),
                      `hero.campaigns.cards.${idx}.description`,
                    )
                  }
                />
                <BilingualField
                  label={tx('Teks Tombol CTA', 'CTA Label')}
                  fieldId={`hero.campaigns.cards.${idx}.cta`}
                  value={card.cta}
                  localeMode={localeMode}
                  error={issueLookup.getFieldError('hero', `campaigns.cards.${idx}.cta`)}
                  onChange={(next) =>
                    updateCampaigns(
                      (prev) => ({
                        ...prev,
                        cards: prev.cards.map((c, i) => (i === idx ? { ...c, cta: next } : c)),
                      }),
                      `hero.campaigns.cards.${idx}.cta`,
                    )
                  }
                />
                <CmsUrlField
                  label={tx('URL Tujuan Kartu', 'Card Target URL')}
                  fieldId={`hero.campaigns.cards.${idx}.url`}
                  value={card.url ?? ''}
                  optional
                  error={asFieldError(
                    issueLookup.getFieldError('hero', `campaigns.cards.${idx}.url`),
                  )}
                  onChange={(nextUrl) =>
                    updateCampaigns(
                      (prev) => ({
                        ...prev,
                        cards: prev.cards.map((c, i) =>
                          i === idx ? { ...c, url: nextUrl } : c,
                        ),
                      }),
                      `hero.campaigns.cards.${idx}.url`,
                    )
                  }
                />
              </div>
            )}
          />
        </div>
      )}

      {activeSubTab === 'metrics' && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/40">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  {tx('Sinkronisasi & Preset Cepat Metrik', 'Metrics Sync & Quick Presets')}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {tx(
                    'Sinkronkan jumlah psikolog aktif dari database atau terapkan preset angka sesi resmi.',
                    'Sync active psychologist count from the database or apply official session milestone presets.',
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 border-gold-300 bg-white text-xs font-semibold text-navy-800 hover:bg-gold-50 dark:bg-slate-900 dark:text-gold-300"
                  disabled={isSyncingPsychologists}
                  onClick={() => void handleSyncPsychologistCount()}
                >
                  {isSyncingPsychologists ? (
                    <Loader2 className="size-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <RefreshCw className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{tx('Sync DB Psikolog', 'Sync DB Psikolog')}</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 border-amber-300 bg-white text-xs font-semibold text-amber-800 hover:bg-amber-50 dark:bg-slate-900 dark:text-amber-300"
                  onClick={() => setResetMetricsConfirmOpen(true)}
                >
                  <RotateCcw className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{tx('Reset Metrik Resmi', 'Reset Metrik Resmi')}</span>
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {tx('Preset Cepat Sesi:', 'Quick Session Presets:')}
              </span>
              {SESSION_MILESTONE_PRESETS.map((milestone) => (
                <Button
                  key={milestone}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2.5 text-xs tabular-nums"
                  onClick={() => applySessionMilestonePreset(milestone)}
                >
                  {milestone}
                </Button>
              ))}
            </div>

            {metricsFeedback && (
              <p
                role={metricsFeedback.tone === 'error' ? 'alert' : 'status'}
                className={cn(
                  'flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium',
                  metricsFeedback.tone === 'error'
                    ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300',
                )}
              >
                {metricsFeedback.tone === 'error' ? (
                  <AlertCircle className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>{metricsFeedback.text}</span>
              </p>
            )}
          </div>

          <RepeaterList
            title={tx('Metrik Kepercayaan (Trust Metrics)', 'Trust Metrics')}
            description={tx('3–4 statistik singkat di bawah Hero (mis. jumlah sesi, rating Google).', '3–4 concise trust stats below the Hero.')}
            items={section.items}
            minItems={LANDING_REPEATER_BOUNDS.hero.min}
            maxItems={LANDING_REPEATER_BOUNDS.hero.max}
            fieldIdPrefix="hero.items"
            addLabel={tx('Tambah Metrik', 'Add Metric')}
            getItemSummary={(item) =>
              `${item.description[isEn ? 'en' : 'id']} — ${item.title[isEn ? 'en' : 'id']}`
            }
            onAdd={() =>
              onCommitChange((prev) => ({
                ...prev,
                items: [
                  ...prev.items,
                  {
                    id: generateSafeCmsId('metric'),
                    position: prev.items.length,
                    title: { id: 'Metrik Baru', en: 'New Metric' },
                    description: { id: '100+', en: '100+' },
                  },
                ],
              }))
            }
            onDuplicate={(idx) =>
              onCommitChange((prev) => {
                const source = prev.items[idx]
                if (!source || prev.items.length >= LANDING_REPEATER_BOUNDS.hero.max) return prev
                const cloned = {
                  ...structuredClone(source),
                  id: generateSafeCmsId('metric'),
                }
                const nextItems = [...prev.items]
                nextItems.splice(idx + 1, 0, cloned)
                return { ...prev, items: reindexPositions(nextItems) }
              })
            }
            onReorder={(nextItems) =>
              onCommitChange((prev) => ({ ...prev, items: nextItems }))
            }
            onRemove={(_item, idx) =>
              onCommitChange((prev) => ({
                ...prev,
                items: prev.items
                  .filter((_, i) => i !== idx)
                  .map((item, position) => ({ ...item, position })),
              }))
            }
            renderItem={(item, idx) => (
              <div className="space-y-4">
                <BilingualField
                  label={tx('Label Metrik', 'Metric Label')}
                  fieldId={`hero.items.${idx}.title`}
                  value={item.title}
                  localeMode={localeMode}
                  error={issueLookup.getFieldError('hero', `items.${idx}.title`)}
                  onChange={(next) =>
                    onFieldChange(
                      (prev) => ({
                        ...prev,
                        items: prev.items.map((entry, i) =>
                          i === idx ? { ...entry, title: next } : entry,
                        ),
                      }),
                      `hero.items.${idx}.title`,
                    )
                  }
                />
                <BilingualField
                  label={tx('Nilai / Angka Metrik', 'Metric Value')}
                  fieldId={`hero.items.${idx}.description`}
                  value={item.description}
                  localeMode={localeMode}
                  error={issueLookup.getFieldError('hero', `items.${idx}.description`)}
                  onChange={(next) =>
                    onFieldChange(
                      (prev) => ({
                        ...prev,
                        items: prev.items.map((entry, i) =>
                          i === idx ? { ...entry, description: next } : entry,
                        ),
                      }),
                      `hero.items.${idx}.description`,
                    )
                  }
                />
              </div>
            )}
          />
        </div>
      )}

      <CmsConfirmDialog
        open={pendingDeleteSlideIndex !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteSlideIndex(null)
        }}
        title={tx(
          `Hapus Slide ${pendingDeleteSlideIndex !== null ? pendingDeleteSlideIndex + 1 : ''}?`,
          `Delete Slide ${pendingDeleteSlideIndex !== null ? pendingDeleteSlideIndex + 1 : ''}?`,
        )}
        description={tx(
          'Slide tambahan ini akan dihapus dari daftar slide Hero. Anda masih dapat menekan Undo selama sesi belum ditutup.',
          'This custom slide will be removed from the Hero list. You can still Undo during this editing session.',
        )}
        confirmLabel={tx('Hapus Slide', 'Delete Slide')}
        cancelLabel={tx('Batal', 'Cancel')}
        tone="danger"
        onConfirm={handleConfirmDeleteSlide}
      />

      <CmsConfirmDialog
        open={resetMetricsConfirmOpen}
        onOpenChange={setResetMetricsConfirmOpen}
        title={tx('Pulihkan 4 Metrik Kepercayaan Resmi?', 'Restore Official 4 Trust Metrics?')}
        description={tx(
          'Daftar metrik kepercayaan akan dikembalikan ke 4 angka resmi (3.000+ sesi, 18 psikolog, rating 5,0, 53 ulasan).',
          'Trust metrics will be reset to the 4 official figures (3,000+ sessions, 18 psychologists, 5.0 rating, 53 reviews).',
        )}
        confirmLabel={tx('Reset Metrik Resmi', 'Reset Metrik Resmi')}
        cancelLabel={tx('Batal', 'Cancel')}
        tone="warning"
        onConfirm={handleConfirmResetMetrics}
      />
    </div>
  )
}
