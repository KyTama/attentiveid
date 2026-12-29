import { useState } from 'react'
import { isVideoMediaReference, type HeroSlideItem, type LandingMedia } from '@attentiveid/shared'
import type { CmsLocaleMode } from '@/components/cms'
import { HERO_ELEMENTS, type HeroElement } from '@/features/content/hero-elements'
import {
  getHighlightVideoSoftWarning,
  HIGHLIGHT_MEDIA_ACCEPT,
  toCleanLandingMedia,
  validateHighlightMediaFile,
} from '@/features/content/highlight-media-upload'
import { normalizeMediaReference } from '@/features/content/hero-slides'

type Override = NonNullable<HeroSlideItem['elements']>[number]
type Language = 'id' | 'en'

const LANGUAGE_NAMES: Record<Language, string> = { id: 'Indonesia', en: 'English' }
const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-gold-500'

/** Replace one part's override; an override with nothing left in it is dropped, so the part is built-in again. */
export function withElement(slide: HeroSlideItem, key: string, change: Partial<Override>): HeroSlideItem {
  const current = slide.elements?.find((element) => element.key === key)
  const next: Override = { ...current, ...change, key }
  if (!next.hidden) delete next.hidden
  if (next.text === undefined) delete next.text
  if (next.media === undefined) delete next.media
  const others = (slide.elements ?? []).filter((element) => element.key !== key)
  const elements = next.hidden || next.text || next.media ? [...others, next] : others
  return { ...slide, elements }
}

interface Props {
  slide: HeroSlideItem
  localeMode?: CmsLocaleMode
  /** Apply a change to the slide as it is now (uploads finish later, after other typing). */
  onChange: (update: (slide: HeroSlideItem) => HeroSlideItem) => void
  onCoalescedChange?: (nextSlide: HeroSlideItem, coalesceKey: string) => void
  upload: (file: File, name: string) => Promise<LandingMedia>
}

/** The slide's English photo, and a switch / wording / picture for every part of the slide. */
export function HeroSlideElementsEditor({
  slide,
  localeMode = 'dual',
  onChange,
  onCoalescedChange,
  upload,
}: Props) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [revealedLocales, setRevealedLocales] = useState<Record<string, Language | null>>({})
  const overrides = new Map((slide.elements ?? []).map((element) => [element.key, element]))

  const send = async (name: string, file: File, apply: (media: LandingMedia) => void) => {
    setError(null)
    setNotice(null)
    const validated = validateHighlightMediaFile(file)
    if ('error' in validated) return setError(validated.error)
    setBusy(name)
    try {
      apply(toCleanLandingMedia(await upload(file, name)))
      if (validated.kind === 'video') {
        setNotice(getHighlightVideoSoftWarning(file.size))
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Gagal mengunggah media.')
    } finally {
      setBusy(null)
    }
  }

  const picture = (name: string, label: string, current: string | undefined, apply: (media: LandingMedia) => void, reset: (() => void) | null) => (
    <div className="flex flex-wrap items-center gap-3">
      {current && (
        isVideoMediaReference(current) ? (
          <video
            aria-hidden="true"
            className="h-10 w-14 rounded border border-slate-200 object-cover"
            height={100}
            loop
            muted
            playsInline
            preload="metadata"
            src={current}
            width={140}
          />
        ) : (
          <img alt="" className="h-10 w-14 rounded border border-slate-200 object-cover" height={100} src={current} width={140} />
        )
      )}
      <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus-within:ring-2 focus-within:ring-gold-500">
        {busy === name ? 'Mengunggah...' : label}
        <input
          accept={HIGHLIGHT_MEDIA_ACCEPT}
          aria-label={label}
          className="sr-only"
          disabled={busy !== null}
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void send(name, file, apply)
          }}
          type="file"
        />
      </label>
      {reset && (
        <button className="cursor-pointer text-xs font-semibold text-slate-500 underline" onClick={reset} type="button">
          Kembali ke bawaan
        </button>
      )}
    </div>
  )

  const wording = (element: HeroElement) => {
    const own = overrides.get(element.key)?.text
    const long = element.key === 'focusList' || element.key === 'quoteText' || (element.text?.id.length ?? 0) > 30 || element.text?.id.includes('\n')
    const revealedOther = revealedLocales[element.key] ?? null
    const showId = localeMode === 'dual' || localeMode === 'id' || revealedOther === 'id'
    const showEn = localeMode === 'dual' || localeMode === 'en' || revealedOther === 'en'
    const otherLocale: Language | null =
      localeMode === 'id' ? 'en' : localeMode === 'en' ? 'id' : null
    const hasOtherOverride = Boolean(
      otherLocale && own && own[otherLocale].trim().length > 0,
    )
    const activeLocales = (['id', 'en'] as const).filter((lang) =>
      lang === 'id' ? showId : showEn,
    )

    return (
      <div className="space-y-1.5">
        {otherLocale && hasOtherOverride && (
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() =>
                setRevealedLocales((prev) => ({
                  ...prev,
                  [element.key]: prev[element.key] === otherLocale ? null : otherLocale,
                }))
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500"
            >
              {revealedOther === otherLocale
                ? `Sembunyikan ${otherLocale.toUpperCase()}`
                : `${otherLocale.toUpperCase()} kustom`}
            </button>
          </div>
        )}
        <div
          className={
            activeLocales.length > 1
              ? 'grid gap-2 @[30rem]/elements:grid-cols-2'
              : 'grid grid-cols-1 gap-2'
          }
        >
          {activeLocales.map((language) => {
            const props = {
              'aria-label': `${element.label} (${LANGUAGE_NAMES[language]})`,
              className: inputClass,
              // The built-in wording is shown as the value, so staff edit the real text instead of retyping it.
              value: own?.[language] ?? element.text?.[language] ?? '',
              onChange: (event: { target: { value: string } }) => {
                const base = own ?? element.text ?? { id: '', en: '' }
                const text = { ...base, [language]: event.target.value }
                const nextText = text.id || text.en ? text : undefined
                if (onCoalescedChange) {
                  const nextSlide = withElement(slide, element.key, { text: nextText })
                  onCoalescedChange(
                    nextSlide,
                    `hero.slide.${slide.id}.el.${element.key}.${language}`,
                  )
                } else {
                  onChange((current) => withElement(current, element.key, { text: nextText }))
                }
              },
            }
            return long ? <textarea key={language} rows={3} {...props} /> : <input key={language} type="text" {...props} />
          })}
        </div>
        {own && element.text && (
          <button
            className="cursor-pointer justify-self-start text-xs font-semibold text-slate-500 underline"
            onClick={() => onChange((current) => withElement(current, element.key, { text: undefined }))}
            type="button"
          >
            Kembali ke teks bawaan
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="@container/elements w-full space-y-4 rounded-xl border border-slate-200 bg-white p-4">
      <div className="space-y-2">
        <p className="text-xs font-bold text-slate-800">Foto / video utama versi English (opsional)</p>
        <p className="text-[11px] text-slate-500">Visual di atas dipakai situs bahasa Indonesia. Kalau di sini kosong, situs English memakai foto/video yang sama.</p>
        {picture(
          'photo-en',
          'Unggah foto / video English',
          normalizeMediaReference(slide.mediaEn?.reference) ?? undefined,
          (media) => onChange((current) => ({ ...current, mediaEn: media })),
          slide.mediaEn ? () => onChange(({ mediaEn: _removed, ...rest }) => rest) : null,
        )}
      </div>

      <div>
        <p className="text-xs font-bold text-slate-800">Semua elemen slide</p>
        <p className="text-[11px] text-slate-500">Hilangkan centang untuk menyembunyikan. Tata letak tidak berubah.</p>
        {(slide.layout ?? 'practice') === 'big10' && Boolean(slide.media) && (
          <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900" role="note">
            Visual utama kustom sedang aktif pada desain Big 10, sehingga kolase kartu laporan bawaan otomatis digantikan oleh foto/video yang diunggah.
          </p>
        )}
        {notice && <p className="mt-2 text-[11px] font-medium text-amber-800" role="status">{notice}</p>}
        {error && <p className="mt-2 text-xs font-semibold text-rose-700" role="alert">{error}</p>}
        <ul className="mt-2 divide-y divide-slate-100">
          {HERO_ELEMENTS[slide.layout ?? 'practice'].map((element) => (
            <li className="space-y-2 py-2.5" key={element.key}>
              {element.kind === 'block' ? (
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    checked={!overrides.get(element.key)?.hidden}
                    className="size-4"
                    onChange={(event) => {
                      const hidden = !event.target.checked
                      onChange((current) => withElement(current, element.key, { hidden }))
                    }}
                    type="checkbox"
                  />
                  Tampilkan: {element.label}
                </label>
              ) : (
                <p className="text-[11px] font-semibold text-slate-500">{element.label}</p>
              )}
              {element.kind === 'text' && wording(element)}
              {element.kind === 'image' &&
                picture(
                  element.key,
                  element.label,
                  normalizeMediaReference(overrides.get(element.key)?.media?.reference) ?? element.src,
                  (media) => onChange((current) => withElement(current, element.key, { media })),
                  overrides.get(element.key)?.media ? () => onChange((current) => withElement(current, element.key, { media: undefined })) : null,
                )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
